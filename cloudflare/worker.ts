import express from 'express';
import {createServer} from 'node:http';
import {timingSafeEqual,randomUUID,randomBytes} from 'node:crypto';
import {handleAsNodeRequest} from 'cloudflare:node';
import type {DurableObjectState} from '@cloudflare/workers-types';
import {z} from 'zod';
// Generated from the same API source used by the standalone Node server.
import {createApp,errorHandler} from '../dist/cloudflare/server/app';
import {hashPassword,rateLimit} from '../dist/cloudflare/server/auth';
import {configureStripe} from '../dist/cloudflare/server/finance';
import {cleanupSeriesMedia} from '../dist/cloudflare/server/series-lifecycle';
import {cleanupExpiredEpisodeUploads} from '../dist/cloudflare/server/episode-upload-sessions';
import {retireBuiltInCatalogue} from '../dist/cloudflare/server/catalog-retirement';
import {AppError,assert} from '../server/errors';
import {bindRuntime,getRuntime,type Env} from './runtime';
import {configure,config} from './config';
import {initializeDatabase,one,run,transaction} from './db';
import {DEMO_CATALOG} from '../shared/catalog';
import {DEMO_PREVIEW_BYTES} from './preview-meta';
import {canonicalApiRedirect,canonicalPageRedirect} from './routing';
import {responseSecurityHeaders} from '../shared/security-headers';
import {displayCurrencyResponse} from './display-currency';
import {searchDiscoveryResponse} from './search-discovery';
import {runDriveImportTick} from './drive-import-runtime';
import {scheduleMediaCleanup} from './background';
import {blocksPublicDriveTick,isInternalDriveTick,dispatchDriveTick} from './drive-import-dispatch';
import {DRIVE_IMPORT_DAILY_CRON} from '../shared/drive-import-types';

let listening=false;
export class AIDramioApp {
  constructor(private ctx:DurableObjectState,private env:Env){
    bindRuntime(ctx.storage,env,p=>ctx.waitUntil(p));configure(env);configureStripe();initializeDatabase(ctx.storage);
    const retirement=retireBuiltInCatalogue({environment:env.ENVIRONMENT,appUrl:env.APP_URL});
    if(retirement.status!=='not_applicable')console.log(JSON.stringify({event:'catalog_retirement',...retirement}));
    // Production never re-creates examples, even if a stale Dashboard variable
    // still enables development catalogue seeding on an otherwise empty DB.
    if(!config.production&&config.seed&&!one('SELECT id FROM series LIMIT 1'))this.seedCatalogue();
    if(!listening){
      const app=express();
      app.use((req,_res,next)=>{const address=req.headers['cf-connecting-ip'];if(typeof address==='string')Object.defineProperty(req,'ip',{value:address,configurable:true});next();});
      app.post('/api/admin/bootstrap',rateLimit('admin-bootstrap',5,15*60_000),express.json({limit:'16kb'}),async(req,res,next)=>{
        try{
          for(const[name,value]of Object.entries(responseSecurityHeaders('/api/admin/bootstrap')))res.setHeader(name,value);
          res.setHeader('Cache-Control','private, no-store');
          const expected=Buffer.from(getRuntime().env.BOOTSTRAP_TOKEN||'','utf8'),supplied=Buffer.from(String(req.headers['x-bootstrap-token']||''),'utf8');
          assert(expected.length>=32&&supplied.length===expected.length&&timingSafeEqual(expected,supplied),403,'FORBIDDEN','Bootstrap access is not configured or authorized.');
          assert(!one("SELECT id FROM users WHERE role='admin' LIMIT 1"),409,'ALREADY_CONFIGURED','An administrator already exists.');
          const b=z.object({email:z.email().max(254),name:z.string().trim().min(2).max(60),password:z.string().min(16).max(128)}).parse(req.body);
          const password=await hashPassword(b.password);
          transaction(()=>{assert(!one("SELECT id FROM users WHERE role='admin' LIMIT 1"),409,'ALREADY_CONFIGURED','An administrator already exists.');assert(!one('SELECT id FROM users WHERE email=?',b.email.toLowerCase()),409,'EMAIL_EXISTS','This email already has an account.');run("INSERT INTO users (id,email,name,password_hash,role) VALUES (?,?,?,?, 'admin')",randomUUID(),b.email.toLowerCase(),b.name,password);});
          res.status(201).json({ok:true});
        }catch(error){next(error);}
      });
      app.use(createApp());app.use(errorHandler);createServer(app).listen(8080);listening=true;
    }
  }
  async alarm(){
    bindRuntime(this.ctx.storage,this.env,p=>this.ctx.waitUntil(p));
    // A failed private-object deletion remains durable and continues retrying
    // even when the creator closes the browser or this object is evicted.
    try{await cleanupSeriesMedia(undefined,20);await cleanupExpiredEpisodeUploads(8);}
    finally{const tick=await runDriveImportTick({scanRoot:false});if(tick.wakeInMs!==undefined)await scheduleMediaCleanup(tick.wakeInMs);}
  }
  private seedCatalogue(){transaction(()=>{
    const creator='catalog-publisher';run("INSERT INTO users (id,email,name,password_hash,role) VALUES (?,?,?,?, 'publisher')",creator,'catalog@aidramio.invalid','Studio Afterglow',randomBytes(64).toString('hex'));
    DEMO_CATALOG.forEach((item,index)=>{
      const[sid,title,description,language,genres,image,type,featured]=item;
      run('INSERT INTO series (id,creator_id,title,description,language,genres,creation_type,price_cents,free_episodes,cover_key,status,featured,demo,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',sid,creator,title,description,language,JSON.stringify(genres),type,config.sandbox?10:30,config.sandbox&&index===0?1:8,`public:/images/${image}.jpg`,'published',featured,1,new Date(Date.now()-index*25*60*60*1000).toISOString());
      for(let n=1;n<=8;n++)run('INSERT INTO episodes (id,series_id,title,number,duration,bytes,storage_key) VALUES (?,?,?,?,?,?,?)',`${sid}-${n}`,sid,`Sample preview ${n}`,n,12,DEMO_PREVIEW_BYTES,'demo/preview.mp4');
    });
  });}
  async fetch(request:Request){
    bindRuntime(this.ctx.storage,this.env,p=>this.ctx.waitUntil(p));
    if(isInternalDriveTick(request)){
      const tick=await runDriveImportTick({scanRoot:true});
      if(tick.wakeInMs!==undefined)await scheduleMediaCleanup(tick.wakeInMs);
      return Response.json({ok:true});
    }
    if(!this.env.APP_URL&&config.appUrl==='https://aidramio.example')config.appUrl=new URL(request.url).origin;
    return handleAsNodeRequest(8080,request);
  }
}
export default {
  async scheduled(event:{cron:string},env:Env,ctx:{waitUntil:(promise:Promise<unknown>)=>void}){
    if(event.cron!==DRIVE_IMPORT_DAILY_CRON)return;
    const stub=env.APP.get(env.APP.idFromName('platform'));
    ctx.waitUntil(dispatchDriveTick({fetch:request=>stub.fetch(request as any)}));
  },
  async fetch(request:Request,env:Env){
    if(blocksPublicDriveTick(request))return new Response('Not found.',{status:404,headers:{'Cache-Control':'no-store'}});
    const url=new URL(request.url);
    if(env.ENVIRONMENT==='sandbox'&&url.origin!==env.APP_URL)return new Response('This payment sandbox is available only on its isolated origin.',{status:403});
    const canonical=canonicalApiRedirect(request,env)||canonicalPageRedirect(request,env);if(canonical)return canonical;
    if(url.pathname==='/api/display-currency')return displayCurrencyResponse(request);
    if(url.pathname.startsWith('/api/'))return env.APP.get(env.APP.idFromName('platform')).fetch(request as any) as unknown as Promise<Response>;
    const discovery=await searchDiscoveryResponse(request,env);if(discovery)return discovery;
    const response=await env.ASSETS.fetch(request as any) as unknown as Response;
    // A removed build chunk or nonexistent file extension must not masquerade
    // as successful indexable SPA HTML.
    if(url.pathname.startsWith('/assets/')&&(response.status===404||response.headers.get('Content-Type')?.includes('text/html')))
      return new Response('Asset not found.',{status:404,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow',...responseSecurityHeaders(url.pathname)}});
    if(url.pathname!=='/'&&url.pathname!=='/index.html'&&url.pathname!=='/offline.html'&&response.headers.get('Content-Type')?.includes('text/html'))
      return new Response('Not found.',{status:404,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow',...responseSecurityHeaders(url.pathname)}});
    const headers=new Headers(response.headers);for(const[name,value]of Object.entries(responseSecurityHeaders(url.pathname)))headers.set(name,value);
    if(env.ENVIRONMENT==='production'&&url.protocol==='https:')headers.set('Strict-Transport-Security','max-age=31536000; includeSubDomains');
    if(response.headers.get('Content-Type')?.includes('text/html'))headers.set('Cache-Control','no-store');
    if(url.pathname==='/auth'||url.pathname.startsWith('/auth/'))headers.set('Cache-Control','no-store');
    return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
  },
};
