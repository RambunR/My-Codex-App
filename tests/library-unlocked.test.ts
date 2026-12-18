import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import type {Server} from 'node:http';

const directory=await mkdtemp(path.join(tmpdir(),'lingying-library-unlocked-'));
process.env.DATA_DIR=directory;process.env.NODE_ENV='test';process.env.SEED_DEMO='false';process.env.PAYMENTS_MODE='disabled';process.env.STRIPE_TEST_MODE='false';process.env.PLATFORM_OWNER_USER_ID='';process.env.PLATFORM_ADMIN_EMAIL_SHA256='';
const {createApp,errorHandler}=await import('../server/app');
const {run,db}=await import('../server/db');
let server:Server,base:string;
interface Actor{id:string;cookie:string}
let owner:Actor,viewer:Actor,otherViewer:Actor;

function account(role:string):Actor{
  const id=randomUUID(),token=randomBytes(32).toString('hex');
  run('INSERT INTO users (id,email,name,password_hash,role,publisher_active,wallet_micros,earnings_micros,used_bytes) VALUES (?,?,?,?,?,?,?,?,?)',id,id+'@library.test','Library '+role,'unused-local-hash',role,role==='publisher'?1:0,25_000_000,0,0);
  run('INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)',createHash('sha256').update(token).digest('hex'),id,Date.now()+3_600_000);
  return{id,cookie:'drama_session='+token};
}
function createSeries(title:string,freeEpisodes=1){
  const id=randomUUID(),ep1=randomUUID(),ep2=randomUUID(),ep3=randomUUID();
  run('INSERT INTO series (id,creator_id,title,description,language,genres,creation_type,price_cents,free_episodes,cover_key,status,featured,views) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',id,owner.id,title,'Short drama for unlocked library test.','en',JSON.stringify(['drama']),'human',25,freeEpisodes,'public:/images/midnight.jpg','published',0,10);
  run('INSERT INTO episodes (id,series_id,title,number,duration,bytes,storage_key) VALUES (?,?,?,?,?,?,?)',ep1,id,'Episode 1',1,60,1000,'episodes/'+ep1+'.mp4');
  run('INSERT INTO episodes (id,series_id,title,number,duration,bytes,storage_key) VALUES (?,?,?,?,?,?,?)',ep2,id,'Episode 2',2,60,1000,'episodes/'+ep2+'.mp4');
  run('INSERT INTO episodes (id,series_id,title,number,duration,bytes,storage_key) VALUES (?,?,?,?,?,?,?)',ep3,id,'Episode 3',3,60,1000,'episodes/'+ep3+'.mp4');
  return{id,ep1,ep2,ep3};
}
async function request(route:string,actor?:Actor,body?:unknown,method=body===undefined?'GET':'POST'){
  const response=await fetch(base+route,{method,headers:{...(actor?{Cookie:actor.cookie}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)});
  return{status:response.status,data:await response.json()};
}

before(async()=>{
  owner=account('publisher');viewer=account('viewer');otherViewer=account('viewer');
  const app=createApp();app.use(errorHandler);server=app.listen(0,'127.0.0.1');
  await new Promise<void>(resolve=>server.once('listening',resolve));
  base='http://127.0.0.1:'+(server.address() as {port:number}).port;
});
after(async()=>{await new Promise<void>(resolve=>server.close(()=>resolve()));db.close();await rm(directory,{recursive:true,force:true});});

test('GET /api/series?unlocked=true requires authentication',async()=>{
  const res=await request('/api/series?unlocked=true');
  assert.equal(res.status,401);
});

test('GET /api/series?unlocked=true returns only series with paid unlocked episodes for the user, ordered most recent first, without altering saved=true',async()=>{
  const paidFirst=createSeries('Unlocked First');
  const paidSecond=createSeries('Unlocked Second');
  const savedOnly=createSeries('Saved Only');
  const untouched=createSeries('Untouched Free');

  // Save savedOnly without unlocking any paid episodes
  assert.equal((await request(`/api/series/${savedOnly.id}/save`,viewer,{})).status,200);
  // Viewer unlocks 2 episodes in paidFirst and 1 episode in paidSecond
  assert.equal((await request(`/api/episodes/${paidFirst.ep2}/unlock`,viewer,{expected_price_cents:25})).status,200);
  assert.equal((await request(`/api/episodes/${paidFirst.ep3}/unlock`,viewer,{expected_price_cents:25})).status,200);
  // Set older timestamp on paidFirst purchases so ordering is deterministic
  run("UPDATE purchases SET created_at='2026-12-01 10:00:00' WHERE user_id=? AND episode_id IN (?,?)",viewer.id,paidFirst.ep2,paidFirst.ep3);
  assert.equal((await request(`/api/episodes/${paidSecond.ep2}/unlock`,viewer,{expected_price_cents:25})).status,200);
  // Another viewer unlocks untouched — must not leak to viewer
  assert.equal((await request(`/api/episodes/${untouched.ep2}/unlock`,otherViewer,{expected_price_cents:25})).status,200);

  const unlockedRes=await request('/api/series?unlocked=true',viewer);
  assert.equal(unlockedRes.status,200);
  assert.deepEqual(unlockedRes.data.series.map((s:any)=>s.id),[paidSecond.id,paidFirst.id]);
  assert.equal(unlockedRes.data.series[0].unlocked_episodes,1);
  assert.equal(unlockedRes.data.series[1].unlocked_episodes,2);

  // saved=true remains strictly saved series only
  const savedRes=await request('/api/series?saved=true',viewer);
  assert.equal(savedRes.status,200);
  assert.deepEqual(savedRes.data.series.map((s:any)=>s.id),[savedOnly.id]);
  assert.equal(savedRes.data.series[0].unlocked_episodes,0);
});

test('GET /api/series reports watch_status as unwatched, in_progress, or finished for signed-in viewers',async()=>{
  const unwatched=createSeries('Unwatched Drama',3);
  const inProgress=createSeries('In Progress Drama',3);
  const finished=createSeries('Finished Drama',3);

  // Watch part of episode 1 of inProgress (not finished series)
  assert.equal((await request(`/api/episodes/${inProgress.ep1}/progress`,viewer,{seconds:30})).status,200);
  // Finish final episode (ep3, duration=60s) of finished
  assert.equal((await request(`/api/episodes/${finished.ep3}/progress`,viewer,{seconds:60})).status,200);

  const listRes=await request('/api/series',viewer);
  assert.equal(listRes.status,200);
  const byId=new Map<string,any>(listRes.data.series.map((s:any)=>[s.id,s]));
  assert.equal(byId.get(unwatched.id)?.watch_status,'unwatched');
  assert.equal(byId.get(inProgress.id)?.watch_status,'in_progress');
  assert.equal(byId.get(finished.id)?.watch_status,'finished');
});
