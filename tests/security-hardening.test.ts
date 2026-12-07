import {after,before,test,mock} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import type {Server} from 'node:http';
import {searchRoute} from '../shared/search-discovery';
import {responseSecurityHeaders} from '../shared/security-headers';

const directory=await mkdtemp(path.join(tmpdir(),'lingying-security-hardening-'));
process.env.DATA_DIR=directory;
process.env.NODE_ENV='test';
process.env.SEED_DEMO='false';
process.env.PAYMENTS_MODE='demo';
process.env.STRIPE_SITE_ORIGIN='https://api.example.test';

const {config}=await import('../server/config');
const {one,run,db}=await import('../server/db');
const {safeGoogleNext}=await import('../server/google');
const {recordPaymentLink,processRiskEvent,adminPaymentReviews,resolvePaymentReview,assertContentPaymentClear}=await import('../server/payment-risk');
const {createPromotion,updatePromotion,quotePromotion,storePromotionQuote}=await import('../server/promotions');
const {previewSeriesDeletion,deleteSeriesPermanently}=await import('../server/series-lifecycle');
const {writeEpisodeDuration}=await import('../server/episode-duration');
const {createCheckout,configureStripe}=await import('../server/finance');
const {createWechatFundingQuote,bindWechatQuote,storeCheckoutMethod}=await import('../server/wechat-pay');
const {storeFundingQuote}=await import('../server/funding-rewards');
const {bindRuntime}=await import('../cloudflare/runtime');
const {prepareVideo}=await import('../cloudflare/storage');
const {AppError}=await import('../server/errors');
const {apiUrl}=await import('../src/api');

const password='StrongPassword123!';
let server:Server,base:string;

function sessionCookie(response:Response){
  return response.headers.getSetCookie().find(x=>x.startsWith('drama_session='))?.split(';')[0]||'';
}
async function req(route:string,body?:unknown,cookie='',method?:string,extra:Record<string,string>={}){
  return fetch(base+route,{
    redirect:'manual',
    method:method||(body===undefined?'GET':'POST'),
    headers:{...(cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{'Content-Type':'application/json'}),...extra},
    body:body===undefined?undefined:JSON.stringify(body),
  });
}
async function json(route:string,body?:unknown,cookie='',expected=200,method?:string){
  const response=await req(route,body,cookie,method);
  const data=await response.json();
  assert.equal(response.status,expected,`${route}: ${JSON.stringify(data)}`);
  return{response,data,cookie:sessionCookie(response)};
}
async function register(email=randomUUID()+'@hardening.test'){
  const r=await json('/api/auth/register',{name:'Hardening User',email,password},'',201);
  return{id:r.data.user.id as string,email,cookie:r.cookie};
}

function box(type:string,payload:Buffer):Buffer{
  const header=Buffer.alloc(8);
  header.writeUInt32BE(8+payload.length,0);
  header.write(type,4,4,'ascii');
  return Buffer.concat([header,payload]);
}
function minimalMp4({mvhdSeconds=1,mdhdSeconds=1,sttsSamples=30,sttsDelta=1000,scale=30000,extraMoov=[] as Buffer[],trailing=[] as Buffer[],extraTop=[] as Buffer[]}:{mvhdSeconds?:number;mdhdSeconds?:number;sttsSamples?:number;sttsDelta?:number;scale?:number;extraMoov?:Buffer[];trailing?:Buffer[];extraTop?:Buffer[]}={}){
  const ftyp=box('ftyp',Buffer.from('isom\0\0\x02\0isomiso2avc1mp41','binary'));
  const mvhd=Buffer.alloc(24);
  mvhd.writeUInt32BE(1000,12);
  mvhd.writeUInt32BE(mvhdSeconds*1000,16);
  const mdhd=Buffer.alloc(24);
  mdhd.writeUInt32BE(scale,12);
  mdhd.writeUInt32BE(mdhdSeconds*scale,16);
  const hdlr=Buffer.alloc(16);
  hdlr.write('vide',8,4,'ascii');
  const stsd=Buffer.alloc(24);
  stsd.writeUInt32BE(1,4);
  stsd.writeUInt32BE(16,8);
  stsd.write('avc1',12,4,'ascii');
  const stts=Buffer.alloc(16);
  stts.writeUInt32BE(1,4);
  stts.writeUInt32BE(sttsSamples,8);
  stts.writeUInt32BE(sttsDelta,12);
  const stbl=box('stbl',Buffer.concat([box('stsd',stsd),box('stts',stts)]));
  const minf=box('minf',stbl);
  const mdia=box('mdia',Buffer.concat([box('mdhd',mdhd),box('hdlr',hdlr),minf]));
  const trak=box('trak',mdia);
  const moov=box('moov',Buffer.concat([box('mvhd',mvhd),trak,...extraMoov]));
  const mdat=box('mdat',Buffer.alloc(16));
  return Buffer.concat([ftyp,moov,...extraTop,mdat,...trailing]);
}
function bindMp4(bytes:Buffer){
  bindRuntime({} as any,{
    MEDIA:{
      head:async()=>({size:bytes.length}),
      get:async(_key:string,options:{range:{offset:number;length:number}})=>({
        arrayBuffer:async()=>Uint8Array.from(bytes.subarray(options.range.offset,options.range.offset+options.range.length)).buffer,
      }),
    },
  } as any);
}

before(async()=>{
  const {createApp,errorHandler}=await import('../server/app');
  const app=createApp();
  app.use(errorHandler);
  server=app.listen(0,'127.0.0.1');
  await new Promise<void>(resolve=>server.once('listening',resolve));
  base=`http://127.0.0.1:${(server.address() as any).port}`;
  config.appUrl=base;
});
after(async()=>{
  mock.restoreAll();
  if(server)await new Promise<void>(resolve=>server.close(()=>resolve()));
  db.close();
  await rm(directory,{recursive:true,force:true});
});

test('first email-proven password reset purges pre-linked unverified OAuth identities (blocking pre-account takeover)',async()=>{
  const victimEmail='pretakeover-'+randomUUID()+'@example.test';
  const squatted=await register(victimEmail);
  // Attacker links an unrelated Google identity before the account email was ever verified.
  run('INSERT INTO oauth_identities (provider,subject,user_id,email) VALUES (?,?,?,?)','google','attacker-sub-'+randomUUID(),squatted.id,'attacker@gmail.com');
  run('INSERT INTO apple_identities (subject,user_id,email) VALUES (?,?,?)','attacker-apple-'+randomUUID(),squatted.id,'attacker@privaterelay.appleid.com');
  // Victim initiates password recovery and completes reset-password with a valid inbox token.
  const token='a'.repeat(64);
  const tokenHash=createHash('sha256').update(token).digest('hex');
  const snapshot=one<{password_hash:string}>('SELECT password_hash FROM users WHERE id=?',squatted.id)!.password_hash;
  run("INSERT INTO account_email_tokens (token_hash,user_id,kind,email,password_hash_snapshot,expires_at,created_at_ms) VALUES (?,?,'reset',?,?,?,?)",tokenHash,squatted.id,victimEmail,snapshot,Date.now()+60_000,Date.now());
  await json('/api/auth/reset-password',{token,password:'VictimNewPassword123!'});
  assert.equal(one('SELECT 1 FROM oauth_identities WHERE user_id=?',squatted.id),undefined,'Unverified-era Google link must be purged on first email-proven reset');
  assert.equal(one('SELECT 1 FROM apple_identities WHERE user_id=?',squatted.id),undefined,'Unverified-era Apple link must be purged on first email-proven reset');
  assert.equal(one('SELECT 1 FROM sessions WHERE user_id=?',squatted.id),undefined,'All old sessions must be revoked');
});

test('registering a new account destroys any prior session cookie',async()=>{
  const first=await register();
  const second=await json('/api/auth/register',{name:'Second User',email:randomUUID()+'@hardening.test',password},first.cookie,201);
  assert.ok(second.cookie&&second.cookie!==first.cookie);
  assert.equal((await json('/api/auth/me',undefined,first.cookie)).data.user,null);
  assert.equal((await json('/api/auth/me',undefined,second.cookie)).data.user.id,second.data.user.id);
});

test('safeGoogleNext blocks uppercase /API and /auth/ paths, and security headers cover /auth/',()=>{
  for(const bad of ['/API/auth/google/start','/Api/wallet','/auth/','/auth/reset','/AUTH/callback']){
    assert.equal(safeGoogleNext(bad),'/');
  }
  assert.equal(responseSecurityHeaders('/auth/')['Referrer-Policy'],'no-referrer');
  assert.equal(responseSecurityHeaders('/auth/reset')['Referrer-Policy'],'no-referrer');
});

test('searchRoute safely encodes Link-header-unsafe characters and rejects DEL',()=>{
  const injected=searchRoute('/missing>; rel="preload"; as="script"');
  assert.equal(injected.kind,'missing');
  assert.doesNotMatch(injected.path,/[<>"';,\s\u007f]/);
  const del=searchRoute('/bad\u007fpath');
  assert.deepEqual(del,{kind:'missing',path:'/404'});
});

test('apiUrl rejects dot-segment paths escaping /api/',()=>{
  assert.throws(()=>apiUrl('/api/series/../../evil','https://lingyingdrama.com'),/Invalid API path/);
  assert.throws(()=>apiUrl('/api/../auth','https://lingyingdrama.com'),/Invalid API path/);
  assert.equal(apiUrl('/api/series/abc','http://localhost:3000'),'/api/series/abc');
});

test('live payment risk holds still block shared content mutations while STRIPE_TEST_MODE=true',()=>{
  const saved={mode:config.stripeTestMode,key:config.stripeKey};
  const caseId=randomUUID();
  try{
    const userId=randomUUID();
    run('INSERT INTO users (id,email,name,password_hash,role,publisher_active) VALUES (?,?,?,?,?,1)',userId,userId+'@hold.test','Held Creator','disabled','publisher');
    run("INSERT INTO payment_risk_cases (id,table_group,livemode,kind,provider_object_id,user_id,amount_cents,currency,provider_status,status) VALUES (?,'default',1,'dispute',?,?,500,'usd','needs_response','open')",caseId,'dp_live_'+randomUUID(),userId);
    config.stripeTestMode=true;
    config.stripeKey='rk_test_fixture_only';
    assert.throws(()=>assertContentPaymentClear(userId),(error:any)=>error instanceof AppError&&error.status===423&&error.code==='PAYMENT_REVIEW_REQUIRED');
  }finally{
    run('DELETE FROM payment_risk_cases WHERE id=?',caseId);
    config.stripeTestMode=saved.mode;
    config.stripeKey=saved.key;
  }
});

test('FX-shifted HKD dispute amount exceeding original charge does not crash adminPaymentReviews and remains resolvable',()=>{
  const saved={mode:config.stripeTestMode,key:config.stripeKey,payments:config.payments,wechat:config.wechatPayEnabled};
  try{
    config.payments='stripe';
    config.stripeTestMode=true;
    config.stripeKey='rk_test_dispute_fx';
    config.wechatPayEnabled=true;
    const userId=randomUUID(),adminId=randomUUID(),paymentId=randomUUID(),sessionId='cs_test_'+randomUUID(),pi='pi_'+randomUUID(),charge='ch_'+randomUUID();
    run('INSERT INTO users (id,email,name,password_hash,role) VALUES (?,?,?,?,?)',userId,userId+'@fx.test','FX Viewer','disabled','viewer');
    run('INSERT INTO users (id,email,name,password_hash,role) VALUES (?,?,?,?,?)',adminId,adminId+'@fx.test','FX Admin','disabled','admin');
    run('INSERT INTO test_accounts (user_id,wallet_micros) VALUES (?,?)',userId,10_000_000);
    // HK$78.00 = US$10.00 WeChat Pay funding payment
    const quote=createWechatFundingQuote(userId,1000);
    run("INSERT INTO test_payments (id,user_id,kind,amount_cents,currency,provider,provider_session,status) VALUES (?,?,'funding',?,'hkd','stripe',?,'paid')",paymentId,userId,quote.amountHkdCents,sessionId);
    storeFundingQuote(paymentId,userId,1000);
    storeCheckoutMethod(paymentId,'wechat_pay');
    bindWechatQuote(quote.id,paymentId);
    recordPaymentLink(paymentId,{id:sessionId,livemode:false,amount_total:quote.amountHkdCents,currency:'hkd',payment_intent:{id:pi,latest_charge:charge}});
    // Stripe dispute arrives with FX-shifted HK$79.50 > HK$78.00 original charge
    const res=processRiskEvent({id:'evt_'+randomUUID(),type:'charge.dispute.created',livemode:false,created:100,data:{object:{id:'dp_'+randomUUID(),charge,payment_intent:pi,amount:quote.amountHkdCents+150,currency:'hkd',status:'needs_response'}}});
    assert.equal(res.unmapped,false);
    const reviews=adminPaymentReviews();
    const item=reviews.find(r=>r.id===res.caseId)!;
    assert.equal(item.remaining_cents,1000);
    const resolved=resolvePaymentReview(res.caseId!,adminId,{decision:'reconciled',note:'Verified FX-shifted HKD dispute and recovered full US$10 principal.',wallet_debit_cents:1000});
    assert.equal(resolved.status,'resolved');
    assert.equal(resolved.remaining_cents,0);
  }finally{
    config.stripeTestMode=saved.mode;
    config.stripeKey=saved.key;
    config.payments=saved.payments;
    config.wechatPayEnabled=saved.wechat;
  }
});

test('active publisher retrying WeChat Pay wallet funding gets open checkout URL instead of false alreadyPaid',async()=>{
  const saved={payments:config.payments,testMode:config.stripeTestMode,key:config.stripeKey,webhook:config.stripeWebhook,wechat:config.wechatPayEnabled,auto:config.stripeAutoConfigureWebhook};
  try{
    config.payments='stripe';
    config.stripeTestMode=true;
    config.stripeKey='sk_test_wechat_retry_fixture';
    config.stripeWebhook='whsec_wechat_retry_fixture';
    config.wechatPayEnabled=true;
    config.stripeAutoConfigureWebhook=false;
    configureStripe();
    const {stripe:activeStripe}=await import('../server/finance');
    const pub=await register();
    run('INSERT INTO test_accounts (user_id,publisher_active) VALUES (?,1) ON CONFLICT(user_id) DO UPDATE SET publisher_active=1',pub.id);
    const quote=createWechatFundingQuote(pub.id,1000);
    const created=mock.method(activeStripe!.checkout.sessions,'create',async():Promise<any>=>({
      id:'cs_test_wechat_open_'+randomUUID(),livemode:false,status:'open',payment_status:'unpaid',
      amount_total:quote.amountHkdCents,currency:'hkd',url:'https://checkout.stripe.com/wechat-open-fixture',
    }));
    const retrieved=mock.method(activeStripe!.checkout.sessions,'retrieve',async(sid:string):Promise<any>=>({
      id:sid,livemode:false,status:'open',payment_status:'unpaid',
      amount_total:quote.amountHkdCents,currency:'hkd',url:'https://checkout.stripe.com/wechat-open-fixture',
    }));
    try{
      const first=await createCheckout(pub.id,'funding',1000,'en',undefined,undefined,undefined,{method:'wechat_pay',fundingQuoteId:quote.id});
      assert.equal('url' in first?first.url:undefined,'https://checkout.stripe.com/wechat-open-fixture');
      const retry=await createCheckout(pub.id,'funding',1000,'en',undefined,undefined,undefined,{method:'wechat_pay',fundingQuoteId:quote.id});
      assert.equal(retry.alreadyPaid,undefined);
      assert.equal('url' in retry?retry.url:undefined,'https://checkout.stripe.com/wechat-open-fixture');
    }finally{
      created.mock.restore();
      retrieved.mock.restore();
    }
  }finally{
    config.payments=saved.payments;
    config.stripeTestMode=saved.testMode;
    config.stripeKey=saved.key;
    config.stripeWebhook=saved.webhook;
    config.wechatPayEnabled=saved.wechat;
    config.stripeAutoConfigureWebhook=saved.auto;
    configureStripe();
  }
});

test('withdrawal approval fails pre-flight without stranding row in processing, leaving rejection working',async()=>{
  const saved={payments:config.payments,payouts:config.payoutsEnabled,testMode:config.stripeTestMode,key:config.stripeKey,webhook:config.stripeWebhook,auto:config.stripeAutoConfigureWebhook};
  try{
    config.payments='stripe';
    config.payoutsEnabled=true;
    config.stripeTestMode=false;
    config.stripeKey='sk_live_withdrawal_preflight_fixture';
    config.stripeWebhook='whsec_withdrawal_preflight_fixture';
    config.stripeAutoConfigureWebhook=false;
    configureStripe();
    const admin=await register();
    run("UPDATE users SET role='admin' WHERE id=?",admin.id);
    const creator=await register();
    const wid=randomUUID();
    run('INSERT INTO withdrawals (id,user_id,amount_micros,status,note) VALUES (?,?,?,\'pending\',\'\')',wid,creator.id,20_000_000);
    // Creator has no stripe_account_id -> must fail 400 CONNECT_REQUIRED and stay 'pending'
    await json(`/api/admin/withdrawals/${wid}`,{approve:true},admin.cookie,400);
    assert.equal(one('SELECT status FROM withdrawals WHERE id=?',wid)!.status,'pending');
    // Admin can still reject and return the reserved funds
    await json(`/api/admin/withdrawals/${wid}`,{approve:false},admin.cookie,200);
    assert.equal(one('SELECT status FROM withdrawals WHERE id=?',wid)!.status,'rejected');
    assert.equal(one('SELECT earnings_micros FROM users WHERE id=?',creator.id)!.earnings_micros,20_000_000);
  }finally{
    config.payments=saved.payments;
    config.payoutsEnabled=saved.payouts;
    config.stripeTestMode=saved.testMode;
    config.stripeKey=saved.key;
    config.stripeWebhook=saved.webhook;
    config.stripeAutoConfigureWebhook=saved.auto;
    configureStripe();
  }
});

test('updatePromotion enforces max_redemptions against live usage even when STRIPE_TEST_MODE=true',()=>{
  const saved={testMode:config.stripeTestMode};
  try{
    const adminId=randomUUID(),buyerId=randomUUID();
    run('INSERT INTO users (id,email,name,password_hash,role) VALUES (?,?,?,?,?)',adminId,adminId+'@promo.test','Promo Admin','disabled','admin');
    run('INSERT INTO users (id,email,name,password_hash,role) VALUES (?,?,?,?,?)',buyerId,buyerId+'@promo.test','Promo Buyer','disabled','viewer');
    config.stripeTestMode=false;
    const promo=createPromotion(adminId,{code:'CAPCHECK',enabled:true,discount_type:'amount',discount_value:2000,max_redemptions:5});
    const quote=quotePromotion(buyerId,'CAPCHECK');
    for(let i=0;i<2;i++){
      const pid=randomUUID();
      run("INSERT INTO payments (id,user_id,kind,amount_cents,currency,provider,status) VALUES (?,?,'activation',6800,'hkd','stripe','paid')",pid,buyerId);
      storePromotionQuote(pid,quote);
    }
    // Switch to test mode (0 test redemptions) and try lowering max_redemptions to 1 (< 2 live redemptions)
    config.stripeTestMode=true;
    assert.throws(()=>updatePromotion(adminId,promo.id,{max_redemptions:1}),(error:any)=>error instanceof AppError&&error.code==='PROMOTION_LIMIT_IN_USE');
  }finally{
    config.stripeTestMode=saved.testMode;
  }
});

test('deleteSeriesPermanently scrubs episode_durations_long on retained purchased tombstones',async()=>{
  const savedOwner=config.platformOwnerUserId;
  try{
    const creator=await register();
    run("UPDATE users SET role='admin' WHERE id=?",creator.id);
    config.platformOwnerUserId=creator.id;
    const buyer=await register();
    const seriesId=randomUUID(),episodeId=randomUUID();
    run("INSERT INTO series (id,creator_id,title,description,language,genres,status) VALUES (?,?,?,?,?,?,'published')",seriesId,creator.id,'Long Purchased Drama','A drama with a purchased long episode.','en','["drama"]');
    run('INSERT INTO episodes (id,series_id,title,number,duration,bytes,storage_key) VALUES (?,?,?,?,?,?,?)',episodeId,seriesId,'Long Finale',1,180,1024,'demo/preview.mp4');
    writeEpisodeDuration(episodeId,900);
    assert.equal(one('SELECT seconds FROM episode_durations_long WHERE episode_id=?',episodeId)!.seconds,900);
    run('INSERT INTO purchases (id,user_id,episode_id,price_micros,creator_micros,platform_micros) VALUES (?,?,?,?,?,?)',randomUUID(),buyer.id,episodeId,300_000,210_000,90_000);
    const preview=previewSeriesDeletion(creator.id,seriesId);
    await deleteSeriesPermanently(creator.id,seriesId,{confirmation_token:preview.confirmation_token,confirm_title:'Long Purchased Drama',acknowledge:true});
    assert.equal(one('SELECT seconds FROM episode_durations_long WHERE episode_id=?',episodeId),undefined);
  }finally{
    config.platformOwnerUserId=savedOwner;
  }
});

test('Cloudflare MP4 validator blocks fragmented MP4s, duplicate moov, excessive box DoS, and stts duration spoofing',async()=>{
  // Valid 1-second minimal MP4 passes
  const valid=minimalMp4({mvhdSeconds:1,mdhdSeconds:1,sttsSamples:30,sttsDelta:1000,scale:30000});
  bindMp4(valid);
  assert.equal((await prepareVideo('tmp/valid.mp4',300)).duration,1);

  // Fragmented MP4 via mvex inside moov
  bindMp4(minimalMp4({extraMoov:[box('mvex',Buffer.alloc(16))]}));
  await assert.rejects(prepareVideo('tmp/mvex.mp4',300),(error:any)=>error instanceof AppError&&error.code==='INVALID_VIDEO');

  // Fragmented MP4 via trailing moof box
  bindMp4(minimalMp4({trailing:[box('moof',Buffer.alloc(16))]}));
  await assert.rejects(prepareVideo('tmp/moof.mp4',300),(error:any)=>error instanceof AppError&&error.code==='INVALID_VIDEO');

  // Duplicate top-level moov
  bindMp4(minimalMp4({extraTop:[box('moov',Buffer.alloc(16))]}));
  await assert.rejects(prepareVideo('tmp/dup-moov.mp4',300),(error:any)=>error instanceof AppError&&error.code==='INVALID_VIDEO');

  // Excessive box count inside moov (>512 boxes DoS)
  const manyFree=Array.from({length:520},()=>box('free',Buffer.alloc(0)));
  bindMp4(minimalMp4({extraMoov:manyFree}));
  await assert.rejects(prepareVideo('tmp/many-boxes.mp4',300),(error:any)=>error instanceof AppError&&error.code==='INVALID_VIDEO');

  // stts duration spoofing (mvhd & mdhd claim 1s, stts has 400s of samples)
  bindMp4(minimalMp4({mvhdSeconds:1,mdhdSeconds:1,sttsSamples:12000,sttsDelta:1000,scale:30000}));
  await assert.rejects(prepareVideo('tmp/stts-spoof.mp4',300),(error:any)=>error instanceof AppError&&error.code==='VIDEO_TOO_LONG');
});
