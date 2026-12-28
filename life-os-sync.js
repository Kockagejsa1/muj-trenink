/* Life OS: opt-in, revision-checked private backup for Můj trénink.
   The publishable key is public; Supabase Auth and RLS enforce row ownership. */
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory;
 else root.TrainingCloud=factory({
  fetch:root.fetch.bind(root),local:root.localStorage,sessionStore:root.sessionStorage,
  confirm:root.confirm.bind(root),now:()=>Date.now(),online:()=>navigator.onLine!==false,
  digest:async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(x=>x.toString(16).padStart(2,'0')).join(''),
  lock:work=>navigator.locks?.request?navigator.locks.request('muj-trenink-lifeos-v2',work):work(),
  later:(f,ms)=>setTimeout(f,ms),cancel:id=>clearTimeout(id),
  changed:()=>{},browser:root
 });
})(typeof window==='undefined'?globalThis:window,function createTrainingCloud(deps){
 'use strict';
 const BASE='https://xdrjqnhenbxlgxwdrvdc.supabase.co',KEY='sb_publishable_3KSQMtjyM2wjb99NQFASwQ_5qbCA6Fd';
 const STATE='mujTreninkPWA_v1',META='mujTrenink_lifeos_backup_v2',AUTH='mujTrenink_lifeos_auth_v2';
 const D=deps.local,S=deps.sessionStore,root=deps.browser;
 const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const copy=x=>JSON.parse(JSON.stringify(x));
 const safeRead=(s,k)=>{try{return JSON.parse(s.getItem(k)||'null')}catch{return null}};
 const remove=(s,k)=>{try{s.removeItem(k)}catch{}};
 const getMeta=()=>safeRead(D,META);
 function putMeta(x){D.setItem(META,JSON.stringify(x));}
 function localPayload(){const x=safeRead(D,STATE);if(!valid(x))throw failure('Místní trénink není platný. Nejprve ověř data v aplikaci.');return x;}
 function validWalk(x){return obj(x)&&(x.removed===true||(Number.isFinite(x.minutes)&&x.minutes>=1&&x.minutes<=300&&Number.isFinite(x.speedKmh)&&x.speedKmh>=0.1&&x.speedKmh<=25&&Number.isFinite(x.inclinePct)&&x.inclinePct>=0&&x.inclinePct<=40));}
 function valid(p){return obj(p)&&Array.isArray(p.plans)&&p.plans.length===7&&p.plans.every(Array.isArray)&&obj(p.history)&&obj(p.datePlans)&&(!Object.hasOwn(p,'treadmillHistory')||(obj(p.treadmillHistory)&&Object.values(p.treadmillHistory).every(validWalk)));}
 function canonical(v){if(Array.isArray(v))return '['+v.map(x=>canonical(x??null)).join(',')+']';if(obj(v))return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';return JSON.stringify(v??null);}
 function meaningful(p){const x={...p};delete x.selectedDate;return canonical(x);}
 const fp=p=>deps.digest(meaningful(p));
 const fullfp=p=>deps.digest(canonical(p));
 function recorded(history){const result=[];for(const date of Object.keys(history||{})){
  const day=history[date];if(!obj(day))continue;
  for(const d of Object.keys(day)){const exercises=day[d];if(!obj(exercises))continue;
   for(const i of Object.keys(exercises)){const sets=exercises[i];if(!Array.isArray(sets))continue;
    for(let n=0;n<sets.length;n++){const s=sets[n];if(obj(s)&&s.weight!==undefined&&s.weight!==null&&s.weight!==''&&s.reps!==undefined&&s.reps!==null&&s.reps!=='')result.push({date,d,i,n});}
   }
  }
 }return result;}
 function historyMissing(local,remote){
  let count=0;for(const r of recorded(remote.history)){
   const hit=local.history?.[r.date]?.[r.d]?.[r.i]?.[r.n],oldName=remote.datePlans?.[r.date]?.[r.i]?.name;
   let plan=local.datePlans?.[r.date];
   if(!Array.isArray(plan)){let current=null;for(const version of local.planVersions?.[r.d]||[]){if(version?.from<=r.date&&Array.isArray(version.plan)&&(!current||version.from>current.from))current=version;}plan=current?.plan||local.plans?.[r.d]||[];}
   const newName=plan?.[r.i]?.name;
   if(!obj(hit)||hit.weight===undefined||hit.weight===null||hit.weight===''||hit.reps===undefined||hit.reps===null||hit.reps===''||(oldName&&oldName!==newName))count++;
  }
  // Cardio is separate from traditional sets. Missing saved walk records must not
  // be silently erased by uploading an older device snapshot. Explicit tombstones are edits.
  for(const [date,walk] of Object.entries(remote.treadmillHistory||{})){
   if(validWalk(walk)&&walk.removed!==true&&!validWalk(local.treadmillHistory?.[date]))count++;
  }
  return count;
 }
 const failure=(m,status)=>Object.assign(new Error(m),{status});
 function validSession(s){return obj(s)&&typeof s.access_token==='string'&&typeof s.refresh_token==='string'&&typeof s.user?.id==='string'&&Number.isFinite(s.expires_at);}
 let session=null,remote=null,checked=false,busy=false,dirty=false,timer=null,ui=null,pendingPlan=null,message='Nejprve se přihlas ke svému účtu Life OS.';
 // Persistent auth is created ONLY after the user's explicit device opt-in.
 // Session auth contains tokens only, never email/password or the full user object.
 function slim(s){let expires=Number(s.expires_at);if(!Number.isFinite(expires))expires=Math.floor(deps.now()/1000)+Number(s.expires_in||3600);
  const x={access_token:s.access_token,refresh_token:s.refresh_token,expires_at:expires,user:{id:s.user?.id}};if(!validSession(x))throw failure('Přihlášení nebylo potvrzeno.');return x;}
 function loadSession(){const m=getMeta(),persist=safeRead(D,AUTH),temp=safeRead(S,AUTH);
  if(m?.remember===true&&validSession(persist)&&persist.user.id===m.userId)return persist;
  if(validSession(temp))return temp;return null;}
 function persistSession(s){session=slim(s);const m=getMeta();
  if(m?.remember===true&&m.userId===session.user.id){D.setItem(AUTH,JSON.stringify(session));remove(S,AUTH);}
  else S.setItem(AUTH,JSON.stringify(session));
 }
 function clearSession(){const id=session?.user.id;session=null;remote=null;checked=false;pendingPlan=null;if(!id||safeRead(S,AUTH)?.user?.id===id)remove(S,AUTH);if(!id||safeRead(D,AUTH)?.user?.id===id)remove(D,AUTH);}
 function stopTimer(){if(timer!==null){deps.cancel(timer);timer=null;}}
 function stateSummary(){
  const m=getMeta(),active=!!session&&m?.userId===session.user.id&&m.enabled&&!m.paused;
  const last=remote?.updated_at||(session&&m?.userId===session.user.id?m.lastAt:null)||null;
  return {signedIn:!!session,active,paused:!!m?.paused,lastAt:last,busy,dirty,
   label:busy?'Zálohuji…':m?.paused?'Pozastaveno':active?(dirty?'Čeká na zálohu':'Automaticky'):(m?.enabled?'Přihlas se':'Vypnuto'),
   message,remoteCount:remote?recorded(remote.payload.history).length:null,remoteDate:remote?.updated_at||null,checked};
 }
 function changed(){deps.changed?.(stateSummary());if(ui)renderUi();}
 function setMessage(s){message=s;changed();}
 function pause(reason){const m=getMeta();if(m){putMeta({...m,enabled:false,paused:true,reason});}dirty=false;stopTimer();setMessage(reason);}
 function pauseForLocalRestore(){const m=getMeta();if(m?.enabled||m?.paused)pause('Zálohování pozastaveno: místní data byla obnovena nebo smazána. Před zapnutím je porovnej s cloudem.');}
 async function raw(path,method='GET',body,token,prefer){
  const headers={apikey:KEY,Accept:'application/json'};
  if(body!==undefined)headers['Content-Type']='application/json';
  if(token)headers.Authorization='Bearer '+token;if(prefer)headers.Prefer=prefer;
  const r=await deps.fetch(BASE+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',credentials:'omit'});
  if(!r.ok)throw failure('Požadavek na Life OS selhal ('+r.status+').',r.status);
  return r.status===204?null:r.json();
 }
 async function ensureSession(force=false){
  const stored=loadSession();
  if(session&&stored?.user.id===session.user.id&&stored.refresh_token!==session.refresh_token)session=stored;
  if(!session)session=stored;
  if(!session)throw failure('Nejdříve se přihlas ke svému účtu Life OS.',401);
  const m=getMeta();
  if(m?.userId&&m.userId!==session.user.id){clearSession();throw failure('Účet se změnil. Přihlas se znovu.',401);}
  // A logout or account switch in another tab must not revive an old session.
  if(m?.remember&&m.userId===session.user.id&&!stored){clearSession();throw failure('Přihlášení skončilo. Přihlas se znovu.',401);}
  if(force||session.expires_at<=Math.floor(deps.now()/1000)+60){
   try{const id=session.user.id;const next=slim(await raw('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:session.refresh_token}));
    if(next.user.id!==id){clearSession();throw failure('Přihlášení změnilo účet. Přihlas se znovu.',401);}
    persistSession(next);
   }catch(e){if(e.status===400||e.status===401||e.status===403){clearSession();throw failure('Přihlášení vypršelo. Přihlas se znovu.',401);}throw e;}
  }
  return session;
 }
 async function request(path,method='GET',body,prefer){const s=await ensureSession();try{return await raw(path,method,body,s.access_token,prefer);}
  catch(e){if(e.status!==401)throw e;const next=await ensureSession(true);return raw(path,method,body,next.access_token,prefer);}
 }
 const path=id=>'/rest/v1/training_state?user_id=eq.'+encodeURIComponent(id);
 async function read(){const s=await ensureSession();const rows=await request(path(s.user.id)+'&select=payload,revision,updated_at');
  if(!Array.isArray(rows)||rows.length>1)throw failure('Odpověď cloudu není platná.');
  const row=rows[0]||null;if(row&&(!valid(row.payload)||!Number.isSafeInteger(Number(row.revision))||Number(row.revision)<1))throw failure('Cloudová kopie není platná. Neodesílám žádná data.');
  remote=row;checked=true;return row;}
 async function baseline(row,remember,enabled){
  const existing=getMeta(),id=session.user.id;
  const meta={userId:id,remember:!!remember,enabled:!!enabled,paused:false,
   revision:row?Number(row.revision):null,fingerprint:row?await fullfp(row.payload):null,
   content:row?await fp(row.payload):null,lastAt:row?.updated_at||null};
  // Keep the correct account-bound credentials in the selected store.
  putMeta(meta);persistSession(session);return meta;
 }
 async function write(payload,row){
  const id=session.user.id;const rows=row
   ?await request(path(id)+'&revision=eq.'+encodeURIComponent(row.revision),'PATCH',{payload,revision:Number(row.revision)+1,updated_at:new Date(deps.now()).toISOString()},'return=representation')
   :await request('/rest/v1/training_state','POST',{user_id:id,payload},'return=representation');
  if(!Array.isArray(rows)||rows.length!==1)throw failure('Cloud se mezitím změnil. Nic nepřepisuji.',409);
  const expected=Number(rows[0].revision),verified=await read();
  if(!verified||Number(verified.revision)!==expected||await fullfp(verified.payload)!==await fullfp(payload))throw failure('Novou kopii nelze ověřit. Zálohování je zastavené.',409);
  return verified;
 }
 async function login(email,password){const result=slim(await raw('/auth/v1/token?grant_type=password','POST',{email:email.trim(),password}));
  const m=getMeta();if(m&&m.userId!==result.user.id){putMeta({userId:result.user.id,remember:false,enabled:false,paused:false});remove(D,AUTH);}
  session=result;persistSession(session);remote=null;checked=false;pendingPlan=null;const row=await read();
  setMessage(row?'Přihlášeno. Cloudová kopie načtena.':'Přihlášeno. V cloudu zatím není kopie.');
  return row;
 }
 async function logout(){const s=session||loadSession();stopTimer();dirty=false;
  // Remove persistent credentials before network I/O; scope local is this session only.
  const m=getMeta();if(m)putMeta({...m,remember:false,enabled:false,paused:false});
  clearSession();try{if(s)await raw('/auth/v1/logout?scope=local','POST',undefined,s.access_token);}catch{}
  setMessage('Odhlášeno. Automatické zálohy jsou vypnuté. Místní data zůstala zachována.');
 }
 function disable(){const m=getMeta();if(m)putMeta({...m,remember:false,enabled:false,paused:false});
  if(session)S.setItem(AUTH,JSON.stringify(session));remove(D,AUTH);stopTimer();dirty=false;
  setMessage('Automatické zálohování vypnuto. Tréninky zůstávají v telefonu.');
 }
 async function enable(approve=deps.confirm){
  await ensureSession();const payload=localPayload(),row=await read();
  if(!recorded(payload.history).length)throw failure('Historie tréninků je prázdná, automatickou zálohu nezapínám.');
  if(row&&await fp(row.payload)!==await fp(payload))throw failure('Telefon a cloud se liší. Nejdříve porovnej zálohy; pokud je telefon správný, použij Odeslat do cloudu. Potom znovu zapni automatické zálohování.');
  if(!approve('Zapnout automatickou zálohu po uložení tréninku a zapamatovat přihlášení v tomto telefonu? Pouze na vlastním zařízení. Heslo se neukládá. Cloud se nebude automaticky stahovat.'))return false;
  const current=getMeta();
  if(row){await baseline(row,true,true);}else{
   // User confirmed creation, so a first cloud copy is safe.
   await baseline(await write(payload,null),true,true);
  }
  dirty=false;setMessage('Automatické zálohování zapnuto. Po dalším uložení se kopie aktualizuje.');return true;
 }
 async function manualUpload(approve=deps.confirm){
  await ensureSession();const payload=localPayload(),row=await read(),m=getMeta();
  if(!recorded(payload.history).length)throw failure('Historie je prázdná. Prázdná kopie se neodesílá.');
  if(row&&historyMissing(payload,row.payload))throw failure('Telefon neobsahuje všechny uložené série z cloudu. Zápis zastaven, aby se nic neztratilo. Stáhni si cloudovou zálohu JSON a porovnej data.');
  const same=row&&await fp(row.payload)===await fp(payload);
  if(!same&&!approve(row?'Nahradit cloudovou kopii daty z tohoto telefonu? V cloudu je '+recorded(row.payload.history).length+' sérií, v telefonu '+recorded(payload.history).length+'. Místní data zůstanou beze změny.':'Vytvořit soukromou kopii '+recorded(payload.history).length+' sérií?'))return false;
  if(await fp(localPayload())!==await fp(payload))throw failure('Místní data se mezitím změnila. Zkus odeslat kopii znovu.');
  const verified=same?row:await write(payload,row);
  const keep=!!(m?.userId===session.user.id&&m.remember),running=!!(m?.userId===session.user.id&&m.enabled&&!m.paused);
  await baseline(verified,keep,running);dirty=false;setMessage('Cloudová kopie ověřena. '+(running?'Automatická záloha je zapnutá.':'Pro automatické zálohy použij tlačítko Zapnout.'));return verified;
 }
 async function autoOnce(){
  const m=getMeta();if(!m?.enabled||m.paused)return false;
  if(!deps.online()){dirty=true;setMessage('Bez internetu. Data jsou v telefonu, záloha čeká.');return false;}
  await ensureSession();if(session.user.id!==m.userId){pause('Jiný účet. Automatické zálohování pozastaveno.');return false;}
  const payload=localPayload(),content=await fp(payload);
  if(!recorded(payload.history).length){pause('Historie je prázdná. Cloud nebyl přepsán.');return false;}
  const row=await read();
  if(!row||Number(row.revision)!==m.revision||await fullfp(row.payload)!==m.fingerprint){
   pause('Cloud se mezitím změnil jinde. Automatické zálohování je pozastavené; nejprve porovnej kopie.');return false;
  }
  if(historyMissing(payload,row.payload)){pause('Telefonu chybí dříve uložené série. Cloud nebyl přepsán.');return false;}
  if(content===m.content){dirty=false;setMessage('Cloudová kopie je aktuální.');return true;}
  // Re-read local preference immediately before writing (logout/pause in another tab).
  const latest=getMeta();if(!latest?.enabled||latest.paused||latest.userId!==m.userId||latest.revision!==m.revision)return false;
  try{const verified=await write(payload,row),current=getMeta();
   // An explicit pause/logout during the network operation takes precedence.
   if(!current?.enabled||current.paused||current.userId!==m.userId||current.revision!==m.revision||session?.user.id!==m.userId){dirty=false;setMessage('Kopie byla odeslána před pozastavením záloh. Další zápisy jsou vypnuté.');return false;}
   await baseline(verified,true,true);dirty=false;setMessage('Automatická cloudová záloha ověřena.');return true;}
  catch(e){if(e.status===409){pause(e.message);return false;}throw e;}
 }
 async function run(work,fromAuto=false){if(busy)return false;busy=true;changed();
  try{return await (deps.lock||((f)=>f()))(work);}
  catch(e){if(fromAuto){dirty=true;if(e.status===409)pause(e.message);else setMessage(e.status===401?'Přihlášení vypršelo. Přihlas se a záloha bude pokračovat.':'Záloha čeká: '+e.message+' Data jsou v telefonu.');}
   else setMessage(e.message||'Operace se nepodařila.');return false;}
  finally{busy=false;changed();}
 }
 function schedule(ms=900){const m=getMeta();if(!m?.enabled||m.paused)return;dirty=true;changed();stopTimer();
  if(!deps.online()){setMessage('Bez internetu. Záloha čeká.');return;}
  timer=deps.later(async()=>{timer=null;if(busy){schedule(700);return;}
   const result=await run(autoOnce,true),after=getMeta();
   // Save during an in-flight request: compare fresh local state after successful sync.
   if(result&&after?.enabled&&!after.paused){try{if(await fp(localPayload())!==after.content)schedule(600);}catch{}}
  },ms);
 }
 function notifyLocalSave(){try{schedule();}catch(e){setMessage('Místní trénink uložen. Automatická záloha čeká: '+e.message);}}
 async function cloudBackup(){const row=await read();if(!row)throw failure('Cloudová kopie neexistuje.');return copy(row.payload);}
 async function restore(approve=deps.confirm){const row=await read();if(!row)throw failure('Cloudová kopie neexistuje.');
  if(!approve('Nahradit místní tréninky cloudovou kopií? Původní stav bude uložen do místní zálohy. Automatické zálohování se vypne.'))return false;
  const old=D.getItem(STATE);if(old)D.setItem('mujTreninkPWA_precloud_'+deps.now(),old);
  disable();D.setItem(STATE,JSON.stringify(row.payload));return true;
 }

 const planPath=id=>'/rest/v1/training_plan_updates?user_id=eq.'+encodeURIComponent(id)+'&select=plan_id,effective_from,payload,created_at&order=created_at.desc&limit=1';
 async function checkPlanUpdate(announce=false){
  const current=await ensureSession();const rows=await request(planPath(current.user.id));
  if(!Array.isArray(rows)||rows.length>1)throw failure('Odpověď s tréninkovým plánem není platná.');
  const row=rows[0]||null;
  if(row&&(!row.plan_id||!row.effective_from||!Array.isArray(row.payload?.days)))throw failure('Připravený plán není platný.');
  pendingPlan=row&&!(root?.isLifeOSPlanApplied?.(row.plan_id))?row:null;
  if(pendingPlan)setMessage('Dot připravil nový plán od '+fmtDate(pendingPlan.effective_from)+'. Klepni na Použít připravený plán. Historie zůstane beze změny.');
  else if(announce)setMessage('Žádný další plán od Dota nečeká.');
  else changed();
  return pendingPlan;
 }
 function fmtDate(date){const a=String(date||'').split('-');return a.length===3?Number(a[2])+'. '+Number(a[1])+'. '+a[0]:String(date||'');}
 async function applyPendingPlan(){
  if(!root?.applyLifeOSPlanUpdate)throw failure('Obnov aplikaci, aby se načetla podpora nových plánů.');
  const row=await checkPlanUpdate(false);
  if(!row){setMessage('Plán už je použitý, nebo žádný není připraven.');return false;}
  const result=root.applyLifeOSPlanUpdate(row);
  pendingPlan=null;
  if(!result.changed){setMessage('Tento plán už máš v telefonu.');return false;}
  const dates=result.dates.map(fmtDate).join(', ');
  setMessage('Nový plán uložen pro budoucí tréninky ('+dates+'). Historické série zůstaly zachované. '+(getMeta()?.enabled?'Automatická záloha jej odešle.':'Pro cloudovou kopii použij Odeslat do cloudu.'));
  return true;
 }
 function renderPlanNotice(){
  if(!root)return;
  const el=document.getElementById('trainingPlanNotice');
  if(el){const row=pendingPlan&&!root.isLifeOSPlanApplied?.(pendingPlan.plan_id)?pendingPlan:null;el.hidden=!row;el.style.display=row?'':'none';
   if(row){el.textContent='NOVÝ PLÁN OD DOTA • od '+fmtDate(row.effective_from)+' – POUŽÍT';el.disabled=busy;el.onclick=()=>run(applyPendingPlan).then(ok=>{if(ok&&getMeta()?.enabled)schedule(250)});}
  }
 }

 function fmtTime(v){if(!v)return 'zatím neověřeno';const d=new Date(v);return Number.isNaN(d.getTime())?'zatím neověřeno':new Intl.DateTimeFormat('cs-CZ',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Prague'}).format(d);}
 function downloadFile(payload){const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='muj-trenink-life-os-zaloha.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),500);}
 function renderIndicator(){if(!root)return;renderPlanNotice();const el=document.getElementById('trainingCloudIndicator');if(!el)return;const v=stateSummary();el.textContent='☁ LIFE OS • '+v.label+(v.lastAt?' • '+fmtTime(v.lastAt):'');
  el.dataset.state=v.paused?'paused':v.active?'active':'off';el.onclick=()=>{if(ui){ui.details.open=true;ui.panel.scrollIntoView({block:'start',behavior:'smooth'});}};}
 function renderUi(){if(!ui)return;const v=stateSummary(),q=s=>ui.panel.querySelector(s),m=getMeta();
  q('[data-cloud-status]').textContent=(v.label==='Automaticky'?'Automatické zálohy zapnuté':v.label)+(v.lastAt?' • poslední ověřená kopie '+fmtTime(v.lastAt):'');
  q('[data-cloud-message]').textContent=message;
  q('[data-cloud-remote]').textContent=v.checked?(v.remoteCount===null?'V cloudu zatím nejsou data.':v.remoteCount+' sérií v cloudu • '+fmtTime(v.remoteDate)):'Stav cloudu zatím neověřen.';
  q('[data-cloud-login]').hidden=v.signedIn;
  q('[data-cloud-commands]').hidden=!v.signedIn;
  q('[data-a="enable"]').hidden=v.active;
  q('[data-a="disable"]').hidden=!v.active&&!m?.enabled;
  q('[data-a="plan"]').textContent=pendingPlan?'Použít připravený plán':'Načíst plán od Dota';
  ui.panel.querySelectorAll('button').forEach(b=>b.disabled=busy);
  // The pane remains expanded and does not recreate credential inputs on every save.
  renderIndicator();
 }
 function mount(){const panel=document.createElement('section');panel.className='lifeos-panel';panel.innerHTML='<details><summary>☁ Life OS – cloudová záloha</summary><p class="lifeos-status" data-cloud-status></p><p data-cloud-remote></p><p>Tréninky zůstávají v telefonu. Automatická záloha funguje po přihlášení a zapnutí na vlastním zařízení. Cloud se nikdy automaticky nestahuje.</p><form data-cloud-login><label>E-mail účtu Life OS<input type="email" autocomplete="username" required></label><label>Heslo<input type="password" autocomplete="current-password" required></label><button class="blue full" type="submit">Přihlásit se</button></form><div data-cloud-commands hidden><button class="blue full" type="button" data-a="enable">Zapnout automatické zálohování</button><button class="ghost full" type="button" data-a="disable">Vypnout automatické zálohování</button><button class="blue full" type="button" data-a="upload">Odeslat do cloudu</button><button class="blue full" type="button" data-a="plan">Načíst plán od Dota</button><button class="ghost full" type="button" data-a="refresh">Obnovit stav cloudu</button><button class="ghost full" type="button" data-a="export">Stáhnout cloudovou zálohu (JSON)</button><button class="ghost full" type="button" data-a="restore">Obnovit telefon z cloudu</button><button class="ghost full" type="button" data-a="logout">Odhlásit se</button></div><p role="status" aria-live="polite" data-cloud-message></p><p class="lifeos-note">Při zapnutí se v zařízení zapamatuje přihlášení, nikoli heslo. Odhlášení ho odstraní. Bez internetu se data uloží místně, kopie se odešle po opětovném připojení.</p></details>';
  document.body.append(panel);ui={panel,details:panel.querySelector('details')};
  const form=panel.querySelector('form');
  form.onsubmit=e=>{e.preventDefault();const email=form.querySelector('[type=email]').value,password=form.querySelector('[type=password]').value;form.querySelector('[type=password]').value='';
   run(async()=>{await login(email,password);await checkPlanUpdate(false);}).then(()=>{if(getMeta()?.enabled&&session?.user.id===getMeta()?.userId)schedule(250);});};
  panel.onclick=e=>{const a=e.target.closest('[data-a]')?.dataset.a;if(!a||busy)return;
   if(a==='enable')run(()=>enable()).then(ok=>{if(ok)schedule(250)});
   if(a==='disable')run(async()=>disable());
   if(a==='upload')run(()=>manualUpload());
   if(a==='plan')run(()=>pendingPlan?applyPendingPlan():checkPlanUpdate(true)).then(ok=>{if(ok===true&&getMeta()?.enabled)schedule(250);});
   if(a==='refresh')run(async()=>{await read();setMessage('Stav cloudu ověřen.');await checkPlanUpdate(false);});
   if(a==='export')run(async()=>{downloadFile(await cloudBackup());setMessage('JSON uložen. Telefon se nezměnil.');});
   if(a==='restore')run(()=>restore()).then(ok=>{if(ok)location.reload()});
   if(a==='logout')run(()=>logout());
  };
  session=loadSession();renderUi();
  if(session)run(async()=>{await read();setMessage('Přihlášení obnoveno.');await checkPlanUpdate(false);}).then(()=>{if(session&&getMeta()?.enabled&&!getMeta()?.paused&&getMeta()?.userId===session.user.id)schedule(350);});
  root.addEventListener('online',()=>{if(getMeta()?.enabled)schedule(250);});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&getMeta()?.enabled)schedule(700);});
  root.addEventListener('storage',e=>{if(e.key===META||e.key===AUTH){const m=getMeta(),s=loadSession();if(!s||session?.user.id!==s.user.id)session=s;changed();}});
 }
 const api={checkPlanUpdate,applyPendingPlan,valid,canonical,meaningful,historyMissing,recorded,login,logout,enable,disable,manualUpload,autoOnce,cloudBackup,restore,read,notifyLocalSave,pauseForLocalRestore,renderIndicator,stateSummary,schedule,run};
 if(root)mount();return api;
});
