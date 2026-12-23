const test=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const createCloud=require('../life-os-sync.js');
const clone=x=>JSON.parse(JSON.stringify(x));
const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};};
const STATE='mujTreninkPWA_v1',META='mujTrenink_lifeos_backup_v2',AUTH='mujTrenink_lifeos_auth_v2';
const UID='12345678-0000-4000-8000-000000000001',OTHER='12345678-0000-4000-8000-000000000002',date='2026-12-23';
const plan=[{name:'Triceps',sets:4,pauseValue:1,pauseUnit:'min'}];
const initial={plans:[[],[],plan,[],[],[],[]],datePlans:{[date]:plan},history:{[date]:{2:{0:[{weight:'25',reps:'10'}]}}},selectedDate:date,planVersions:{2:[{from:'0000-01-01',plan}]}};
const res=(body,status=200)=>({ok:status<300,status,json:async()=>clone(body)});
function fixture(seed=initial,cloud=initial){
 const local=storage(),sessionStore=storage(),calls=[],timers=new Map();
 local.setItem(STATE,JSON.stringify(seed));let row=cloud?{payload:clone(cloud),revision:7,updated_at:'2026-12-23T19:00:00Z'}:null;
 let now=Date.parse('2026-12-23T19:00:00Z'),online=true,uid=UID,seq=0,nextTimer=0,conflictOnWrite=false;
 const fetch=async(url,opt)=>{
  const u=new URL(url),body=opt.body?JSON.parse(opt.body):null;calls.push({path:u.pathname,method:opt.method,search:u.search,body:u.pathname.includes('training_state')?body:null});assert.match(opt.headers.apikey,/^sb_publishable_/);
  if(u.pathname==='/auth/v1/token'){
   const grant=u.searchParams.get('grant_type');if(grant==='refresh_token')assert.match(body.refresh_token,/^refresh-/);else{assert.equal(grant,'password');assert.equal(body.password,'example-password');assert.equal(opt.headers.Authorization,undefined);}
   return res({access_token:'access-'+(++seq),refresh_token:'refresh-'+seq,expires_in:3600,user:{id:uid,email:'example@example.test'}});
  }
  assert.match(opt.headers.Authorization,/^Bearer access-/);
  if(u.pathname==='/auth/v1/logout'){assert.equal(u.searchParams.get('scope'),'local');return res(null,204);}
  if(u.pathname==='/rest/v1/training_plan_updates'){assert.equal(opt.method,'GET');assert.equal(u.searchParams.get('user_id'),'eq.'+uid);return res([{plan_id:'test-plan',effective_from:'2026-12-28',payload:{days:[{di:0,from:'2026-12-28',exercises:[{name:'Test',sets:2,pauseValue:90,pauseUnit:'sec',targetWeight:'20',targetReps:'8–12'}]}]}}]);}
  assert.equal(u.pathname,'/rest/v1/training_state');
  if(opt.method==='GET'){assert.equal(u.searchParams.get('user_id'),'eq.'+uid);return res(row?[row]:[]);}
  if(opt.method==='POST'){assert.equal(body.user_id,uid);assert.equal(row,null);row={payload:clone(body.payload),revision:1,updated_at:new Date(now++).toISOString()};return res([row],201);}
  if(opt.method==='PATCH'){assert.equal(u.searchParams.get('user_id'),'eq.'+uid);assert.equal(u.searchParams.get('revision'),'eq.'+row.revision);
   if(conflictOnWrite){row.revision++;return res([]);}assert.equal(body.revision,row.revision+1);row={payload:clone(body.payload),revision:body.revision,updated_at:body.updated_at};return res([row]);
  }
  throw Error('unexpected');
 };
 const deps={fetch,local,sessionStore,confirm:()=>true,digest:async s=>createHash('sha256').update(s).digest('hex'),now:()=>now,online:()=>online,lock:work=>work(),later:(f)=>{const n=++nextTimer;timers.set(n,f);return n;},cancel:n=>timers.delete(n)};
 let client=createCloud(deps);const sign=()=>client.login('example@example.test','example-password');
 const localEdit=f=>{const x=JSON.parse(local.getItem(STATE));f(x);local.setItem(STATE,JSON.stringify(x));};
 const flush=async()=>{const tasks=[...timers.values()];timers.clear();for(const t of tasks)await t();};
 return {get client(){return client},restart(){client=createCloud(deps);return client},local,sessionStore,calls,sign,localEdit,flush,get row(){return row},set row(r){row=r},get writes(){return calls.filter(c=>c.method==='POST'&&c.path.includes('training_state')||c.method==='PATCH').length},set online(v){online=v},set uid(v){uid=v},advance(ms){now+=ms},conflict(){conflictOnWrite=true},get timers(){return timers.size}};
}
async function enable(f){await f.sign();assert.equal(await f.client.enable(()=>true),true);}
test('manual login never persists password or token until phone enables; equality baseline means no write',async()=>{
 const f=fixture();await f.sign();assert.equal(f.local.getItem(AUTH),null);assert.ok(f.sessionStore.getItem(AUTH));assert.equal(await f.client.enable(()=>false),false);assert.equal(f.local.getItem(AUTH),null);
 assert.equal(await f.client.enable(()=>true),true);assert.equal(f.writes,0);assert.equal(JSON.parse(f.local.getItem(META)).revision,7);assert.equal(f.sessionStore.getItem(AUTH),null);
 const persisted=f.local.getItem(AUTH);assert.ok(persisted.includes('refresh-'));assert.ok(!persisted.includes('example-password'));assert.ok(!persisted.includes('example@example.test'));
});
test('automatic save debounces, preserves local records, uses revision CAS; no writes for selectedDate only',async()=>{
 const f=fixture();await enable(f);f.localEdit(x=>{x.selectedDate='2026-12-24'});f.client.notifyLocalSave();await f.flush();assert.equal(f.writes,0);
 f.localEdit(x=>x.history[date][2][0].push({weight:'25',reps:'10'}));f.client.notifyLocalSave();f.localEdit(x=>x.history[date][2][0].push({weight:'27',reps:'9'}));f.client.notifyLocalSave();assert.equal(f.timers,1);
 await f.flush();assert.equal(f.writes,1);assert.equal(f.row.revision,8);assert.equal(f.row.payload.history[date][2][0].length,3);assert.equal(JSON.parse(f.local.getItem(STATE)).history[date][2][0].length,3);assert.ok(f.client.stateSummary().active);
});
test('no opt-in, empty or older histories, remote divergence and concurrent revisions fail closed',async()=>{
 const f=fixture();await f.sign();f.client.notifyLocalSave();assert.equal(f.timers,0);assert.equal(f.writes,0);
 f.localEdit(x=>x.history[date][2][0].push({weight:'25',reps:'10'}));await assert.rejects(f.client.enable(()=>true),/liší/);assert.equal(f.writes,0);await f.client.manualUpload(()=>true);assert.equal(f.writes,1);assert.equal(await f.client.enable(()=>true),true);
 f.localEdit(x=>x.history[date][2][0].pop());await assert.equal(await f.client.autoOnce(),false);assert.equal(f.writes,1);assert.ok(f.client.stateSummary().paused);
 await assert.rejects(f.client.manualUpload(()=>true),/neobsahuje všechny/);
 const g=fixture();await enable(g);g.row.revision++;g.localEdit(x=>x.history[date][2][0].push({weight:'25',reps:'11'}));assert.equal(await g.client.autoOnce(),false);assert.equal(g.writes,0);assert.ok(g.client.stateSummary().paused);
 const h=fixture();await enable(h);h.localEdit(x=>{x.history={}});assert.equal(await h.client.autoOnce(),false);assert.equal(h.writes,0);assert.ok(h.client.stateSummary().paused);
 const j=fixture();await enable(j);j.localEdit(x=>x.history[date][2][0].push({weight:'25',reps:'12'}));j.conflict();assert.equal(await j.client.autoOnce(),false);assert.equal(j.writes,1);assert.equal(j.row.payload.history[date][2][0].length,1);assert.ok(j.client.stateSummary().paused);
});
test('offline changes retained, online sync and authenticated restart/refresh resume automatically',async()=>{
 const f=fixture();await enable(f);f.online=false;f.localEdit(x=>x.history[date][2][0].push({weight:'25',reps:'11'}));f.client.notifyLocalSave();assert.equal(f.writes,0);assert.equal(f.timers,0);
 f.online=true;f.client.schedule(0);await f.flush();assert.equal(f.writes,1);
 f.advance(3700000);f.restart();f.localEdit(x=>x.history[date][2][0].push({weight:'25',reps:'12'}));assert.equal(await f.client.autoOnce(),true);assert.equal(f.writes,2);
 assert.ok(f.calls.some(c=>c.search.includes('grant_type=refresh_token')));assert.equal(f.row.payload.history[date][2][0].length,3);
 await f.client.logout();assert.equal(f.local.getItem(AUTH),null);assert.equal(f.sessionStore.getItem(AUTH),null);assert.equal(JSON.parse(f.local.getItem(META)).enabled,false);assert.equal(f.row.payload.history[date][2][0].length,3);
});
test('new device account does not auto-overwrite; import pauses, manual JSON export read only',async()=>{
 const f=fixture();await enable(f);f.client.pauseForLocalRestore();assert.ok(f.client.stateSummary().paused);f.client.notifyLocalSave();assert.equal(f.timers,0);
 const exported=await f.client.cloudBackup();exported.history[date][2][0][0].weight='999';assert.equal(f.row.payload.history[date][2][0][0].weight,'25');
 f.uid=OTHER;await f.sign();assert.equal(JSON.parse(f.local.getItem(META)).userId,OTHER);assert.equal(JSON.parse(f.local.getItem(META)).enabled,false);assert.equal(f.local.getItem(AUTH),null);f.client.notifyLocalSave();assert.equal(f.timers,0);
});
test('first cloud creation requires non-empty history and explicit opt-in',async()=>{
 const f=fixture(initial,null);await f.sign();assert.equal(await f.client.enable(()=>false),false);assert.equal(f.writes,0);assert.equal(await f.client.enable(()=>true),true);assert.equal(f.row.revision,1);assert.equal(f.writes,1);
 const g=fixture({...initial,history:{}},null);await g.sign();await assert.rejects(g.client.enable(()=>true),/prázdná/);assert.equal(g.writes,0);
});

test('approved training plan delivery is authenticated and read-only; does not replace workout data',async()=>{const f=fixture();await f.sign();const before=f.local.getItem(STATE),pending=await f.client.checkPlanUpdate(true);assert.equal(pending.plan_id,'test-plan');assert.equal(pending.effective_from,'2026-12-28');assert.equal(f.local.getItem(STATE),before);assert.equal(f.writes,0);assert.ok(f.calls.some(c=>c.path.endsWith('training_plan_updates')&&c.method==='GET'));});
