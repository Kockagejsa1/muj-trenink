/* BOOT ERROR HANDLER */
(function(){
  function showBootError(label, err){
    try{
      var a=document.getElementById('app');
      if(a){a.innerHTML='<div style=\"padding:28px;font-family:Arial;color:#111;background:#fff\"><h2 style=\"color:#1976d2\">MŮJ TRÉNINK</h2><p><b>'+label+'</b></p><pre style=\"white-space:pre-wrap;font-size:13px\">'+String(err&&err.stack||err).replace(/[&<>]/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;'}[m]})+'</pre></div>';}
    }catch(_){}
  }
  window.addEventListener('error',function(e){showBootError('CHYBA JAVASCRIPTU',e.error||e.message);});
  window.addEventListener('unhandledrejection',function(e){showBootError('CHYBA JAVASCRIPTU',e.reason);});
})();

const DAYS=['PONDĚLÍ','ÚTERÝ','STŘEDA','ČTVRTEK','PÁTEK','SOBOTA','NEDĚLE'];
const KEY='mujTreninkPWA_v1';
const defaults=[
 [{name:'Leg Press',sets:3,pauseValue:2,pauseUnit:'min'},{name:'Chest Press',sets:4,pauseValue:2,pauseUnit:'min'},{name:'Stahování kladky',sets:4,pauseValue:2,pauseUnit:'min'}],
 [],
 [{name:'Veslování',sets:4,pauseValue:2,pauseUnit:'min'},{name:'Pec Deck',sets:3,pauseValue:2,pauseUnit:'min'},{name:'Zakopávání',sets:3,pauseValue:2,pauseUnit:'min'}],
 [],
 [{name:'Leg Press',sets:3,pauseValue:2,pauseUnit:'min'},{name:'Chest Press',sets:3,pauseValue:2,pauseUnit:'min'},{name:'Biceps',sets:3,pauseValue:1,pauseUnit:'min'}],[],[]
];
let state=load();
function load(){try{const x=JSON.parse(localStorage.getItem(KEY)); if(x&&Array.isArray(x.plans)){x.plans=clone(x.plans);while(x.plans.length<7)x.plans.push([]);x.plans=x.plans.slice(0,7);for(let i=0;i<7;i++)if(!Array.isArray(x.plans[i]))x.plans[i]=[];x.history=(x.history&&typeof x.history==='object')?x.history:{};x.datePlans=(x.datePlans&&typeof x.datePlans==='object')?x.datePlans:{};x.dark=!!x.dark;x.soundVolume=Math.max(20,Math.min(100,Number(x.soundVolume)||80));x.timerEnabled=x.timerEnabled!==false;x.selectedDate=(typeof x.selectedDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x.selectedDate))?x.selectedDate:todayISO();x.copiedPlan=Array.isArray(x.copiedPlan)?x.copiedPlan:null;x.copiedDay=typeof x.copiedDay==='string'?x.copiedDay:'';return x}}catch(e){} return {plans:clone(defaults),history:{},datePlans:{},dark:false,soundVolume:80,timerEnabled:true,selectedDate:todayISO(),copiedPlan:null,copiedDay:''}}
function save(){localStorage.setItem(KEY,JSON.stringify(state));try{window.TrainingCloud?.notifyLocalSave?.()}catch{}}
function todayISO(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function dayIndex(date){let d=new Date(date+'T12:00:00').getDay();return (d+6)%7}
function esc(s){return String(s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]))}
function clone(x){return JSON.parse(JSON.stringify(x))}
function fmtPause(x){return x.pauseValue+' '+(x.pauseUnit==='sec'?'s':'min')}
// Weekly plans are versioned by their effective local date. Existing
// per-date snapshots/overrides and the original localStorage key are retained.
function basePlanForDate(date){
  const di=dayIndex(date);
  const versions=state.planVersions?.[di];
  let effective=null;
  if(Array.isArray(versions)) for(const version of versions){
    if(version && typeof version.from==='string' && version.from<=date &&
       Array.isArray(version.plan) && (!effective || version.from>effective.from)) effective=version;
  }
  return effective ? effective.plan : (Array.isArray(state.plans?.[di])?state.plans[di]:[]);
}
function getPlanForDate(date){
  const override=state.datePlans?.[date];
  return Array.isArray(override)?override:basePlanForDate(date);
}
function effectiveFrom(date,di,today=todayISO()){
  const start=date<today?today:date;
  const d=new Date(start+'T12:00:00');
  d.setDate(d.getDate()+(di-dayIndex(start)+7)%7);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
// Stored sets are indexed by exercise and set. Only permit an edit to a
// recorded day if the old exercise remains at that index and every saved
// set still exists. In particular, adding a fourth set is always safe.
function compatibleWithHistory(date,working){
  const di=dayIndex(date),rec=state.history?.[date]?.[di]||{},old=getPlanForDate(date);
  return Object.keys(rec).every(i=>{
    const sets=rec[i];
    if(!Array.isArray(sets)||!sets.some(Boolean)) return true;
    return !!old[i]&&!!working[i]&&old[i].name===working[i].name&&
      sets.every((set,k)=>!set||k<Number(working[i].sets));
  });
}
function applyRecurringPlan(di,date,working,today=todayISO()){
  const from=effectiveFrom(date,di,today);
  const selectedIsAffected=date>=from;
  state.datePlans??={};
  // Keep the plans of other already-recorded dates, even if a future
  // date was logged early. Never change any historical date override.
  for(const d of Object.keys(state.history||{})){
    if(dayIndex(d)!==di||d<from||(selectedIsAffected&&d===date)) continue;
    if(!Array.isArray(state.datePlans[d]))state.datePlans[d]=clone(getPlanForDate(d));
  }
  let preservedSelected=false;
  if(selectedIsAffected){
    if(compatibleWithHistory(date,working)){
      // An existing dated snapshot used to hide edits to the weekly plan.
      // Update the explicitly selected day if the recorded sets are safe.
      if(Array.isArray(state.datePlans[date])||isStarted(date,di))state.datePlans[date]=clone(working);
    }else{
      state.datePlans[date]=clone(getPlanForDate(date));
      preservedSelected=true;
    }
  }
  if(!state.planVersions||typeof state.planVersions!=='object') state.planVersions={};
  const old=state.planVersions[di];
  const versions=Array.isArray(old)&&old.some(v=>v?.from==='0000-01-01'&&Array.isArray(v.plan))
    ?old.filter(v=>v&&typeof v.from==='string'&&Array.isArray(v.plan))
    :[{from:'0000-01-01',plan:clone(state.plans[di]||[])}];
  state.planVersions[di]=[...versions.filter(v=>v.from<from),{from,plan:clone(working)}];
  state.plans[di]=clone(working);
  return {from,preservedSelected};
}
function isExerciseComplete(date,di,i){const rec=state.history[date]?.[di]?.[i];const plan=getPlanForDate(date);return !!plan[i]&&Array.isArray(rec)&&Array.from({length:plan[i].sets},(_,k)=>!!rec[k]).every(Boolean)}
function isComplete(date,di){const rec=state.history[date]?.[di];const plan=getPlanForDate(date);if(state.completedHistoricalDates?.[date]===true&&Object.values(rec||{}).some(sets=>Array.isArray(sets)&&sets.some(Boolean)))return true;return plan.length>0&&plan.every((e,i)=>Array.from({length:e.sets},(_,k)=>!!rec?.[i]?.[k]).every(Boolean))}
// One-time repair of historical recorded workouts affected by retroactive plan edits.
function repairHistoricalCompletion(){if(state.historicalCompletionRepairV1)return;state.completedHistoricalDates??={};for(const date of Object.keys(state.history||{})){if(date>=todayISO())continue;const di=dayIndex(date),rec=state.history[date]?.[di];if(Object.values(rec||{}).some(sets=>Array.isArray(sets)&&sets.some(Boolean))&&!isComplete(date,di))state.completedHistoricalDates[date]=true;}state.historicalCompletionRepairV1=true;save();}
repairHistoricalCompletion();
function isStarted(date,di){const rec=state.history[date]?.[di];return !!(rec&&Object.keys(rec).length)}

function prepareLifeOSPlanUpdate(original,row,today=todayISO()){
 const isDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(new Date(d+'T12:00:00').getTime());
 if(!row||typeof row.plan_id!=='string'||row.plan_id.length>100||!isDate(row.effective_from)||!row.payload||!Array.isArray(row.payload.days))throw Error('Připravený plán není platný.');
 if(Array.isArray(original.appliedLifeOSPlans)&&original.appliedLifeOSPlans.includes(row.plan_id))return {changed:false,already:true,state:original,dates:[]};
 const days=row.payload.days;
 if(!days.length||days.length>7||new Set(days.map(d=>d.di)).size!==days.length)throw Error('Plán má neplatné dny.');
 const next=clone(original);next.datePlans??={};next.planVersions??={};next.appliedLifeOSPlans=Array.isArray(next.appliedLifeOSPlans)?next.appliedLifeOSPlans.slice():[];
 const dates=[];
 const oldPlan=(s,date)=>{
  const di=dayIndex(date),override=s.datePlans?.[date];if(Array.isArray(override))return override;let effective=null;
  for(const v of (Array.isArray(s.planVersions?.[di])?s.planVersions[di]:[]))if(v&&typeof v.from==='string'&&v.from<=date&&Array.isArray(v.plan)&&(!effective||v.from>effective.from))effective=v;
  return effective?.plan||s.plans[di]||[];
 };
 for(const d of days){
  if(!Number.isInteger(d.di)||d.di<0||d.di>6||!isDate(d.from)||d.from<row.effective_from||dayIndex(d.from)!==d.di||!Array.isArray(d.exercises)||d.exercises.length>25||!d.exercises.length)throw Error('Neplatná část tréninkového plánu.');
  const from=effectiveFrom(d.from,d.di,today);
  const targetText=x=>typeof x==='string'&&x.length<=40&&/^[\d\s,\.\-–]+$/.test(x);
  const exercises=d.exercises.map(e=>{
   if(!e||typeof e.name!=='string'||!e.name.trim()||e.name.length>150||!Number.isInteger(e.sets)||e.sets<1||e.sets>10||!Number.isInteger(e.pauseValue)||e.pauseValue<0||e.pauseValue>600||!['sec','min'].includes(e.pauseUnit)||!targetText(e.targetWeight)||!targetText(e.targetReps))throw Error('Plán obsahuje neplatný cvik.');
   return {name:e.name,sets:e.sets,pauseValue:e.pauseValue,pauseUnit:e.pauseUnit,targetWeight:e.targetWeight,targetReps:e.targetReps};
  });
  const old=Array.isArray(original.planVersions?.[d.di])?original.planVersions[d.di]:[];
  // Only an explicitly superseded, already applied Dot plan at this same
  // future date may be replaced. User edits and later versions still win.
  const replaces=v=>typeof row.payload.supersedes==='string'&&
   next.appliedLifeOSPlans.includes(row.payload.supersedes)&&v?.from===from&&v.sourcePatch===row.payload.supersedes;
  if(old.some(v=>v?.from>=from&&!replaces(v)))throw Error('Máš vlastní budoucí úpravu pro '+DAYS[d.di]+'. Nový plán jsem nepřepsal. Porovnej je prosím.');
  const kept=old.filter(v=>!replaces(v));
  // A dated plan for recorded sessions always wins; snapshot even early
  // logged future sessions so indices can never acquire another exercise.
  for(const date of Object.keys(original.history||{})){
   if(date>=from&&dayIndex(date)===d.di&&!Array.isArray(next.datePlans[date]))next.datePlans[date]=clone(oldPlan(original,date));
  }
  const base=kept.some(v=>v?.from==='0000-01-01'&&Array.isArray(v.plan))?clone(kept):[{from:'0000-01-01',plan:clone(original.plans[d.di]||[])},...clone(kept.filter(v=>v?.from!=='0000-01-01'))];
  next.planVersions[d.di]=[...base,{from,plan:exercises,sourcePatch:row.plan_id}];
  next.plans[d.di]=clone(exercises);
  dates.push(from);
 }
 next.appliedLifeOSPlans=[...new Set([...next.appliedLifeOSPlans,row.plan_id])];
 if(JSON.stringify(next.history)!==JSON.stringify(original.history))throw Error('Historie se nesmí změnit.');
 return {changed:true,state:next,dates,applied:row.plan_id};
}
function isLifeOSPlanApplied(id){return Array.isArray(state.appliedLifeOSPlans)&&state.appliedLifeOSPlans.includes(id);}
function applyLifeOSPlanUpdate(row){
 const result=prepareLifeOSPlanUpdate(state,row);
 if(!result.changed)return result;
 const previous=state;state=result.state;
 try{save();}catch(e){state=previous;throw e;}
 try{render();}catch(e){console.error(e)}
 return result;
}

// Optional post-workout walk. Stored separately by date; never counted as a strength set.
const WALK_DEFAULTS=Object.freeze({minutes:15,speedKmh:5.3,inclinePct:7.5});
function parseWalk(minutes,speed,incline){
  const parse=v=>{const t=String(v??'').trim();return /^\d+(?:[.,]\d+)?$/.test(t)?Number(t.replace(',','.')):NaN;};
  const m=parse(minutes),k=parse(speed),p=parse(incline);
  if(!Number.isFinite(m)||m<1||m>300||!Number.isFinite(k)||k<0.1||k>25||!Number.isFinite(p)||p<0||p>40)throw Error('Zadej čas 1–300 min, rychlost 0,1–25 km/h a sklon 0–40 %.');
  return {minutes:m,speedKmh:k,inclinePct:p};
}
function walkFor(date){const v=state.treadmillHistory?.[date];if(!v||v.removed===true)return null;try{return parseWalk(v.minutes,v.speedKmh,v.inclinePct)}catch{return null}}
function walkDates(){return Object.keys(state.treadmillHistory||{}).filter(d=>walkFor(d));}
function walkNum(n){return Number(n).toLocaleString('cs-CZ',{maximumFractionDigits:2});}
function walkSummary(w){return walkNum(w.minutes)+' min · '+walkNum(w.speedKmh)+' km/h · sklon '+walkNum(w.inclinePct)+' %';}
function walkCard(date,id){const w=walkFor(date),future=date>todayISO();return `<section class="walkCard" aria-label="Volitelná chůze na pásu"><div class="walkTop"><span class="walkIcon" aria-hidden="true">↗</span><div><h3>CHŮZE NA PÁSU</h3><span class="walkTag">KARDIO · VOLITELNÉ</span></div>${w?'<span class="walkDone">✓ ZAPSÁNO</span>':''}</div><p>${w?esc(walkSummary(w))+' · '+walkNum(w.speedKmh*w.minutes/60)+' km':'Po silovém tréninku. Nepočítá se do počtu cviků.'}</p><button id="${id}" type="button" class="${w?'ghost':'blue'} wide" ${future?'disabled':''}>${future?'ZÁZNAM AŽ V DEN TRÉNINKU':w?'UPRAVIT CHŮZI':'ZAPSAT CHŮZI NA PÁSU'}</button></section>`;}
function persistWalk(date,walk){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>todayISO())throw Error('Záznam lze uložit až v den tréninku.');
  const old=state.treadmillHistory,all=old&&typeof old==='object'&&!Array.isArray(old)?old:{};
  state.treadmillHistory={...all,[date]:walk===null?{removed:true,updatedAt:new Date().toISOString()}:{...parseWalk(walk.minutes,walk.speedKmh,walk.inclinePct),updatedAt:new Date().toISOString()}};
  try{save()}catch(e){if(old===undefined)delete state.treadmillHistory;else state.treadmillHistory=old;throw Error('Záznam se nepodařilo uložit. Zkus to znovu.');}
}
function showWalkEditor(date,fromOverview=false){
  if(date>todayISO())return;
  const existing=walkFor(date),v=existing||WALK_DEFAULTS,root=document.getElementById('modalRoot');
  root.innerHTML=`<div class="modalBack"><section class="modal walkModal" role="dialog" aria-modal="true" aria-labelledby="walkTitle"><div class="modalHead" id="walkTitle">CHŮZE NA PÁSU</div><div class="dialog"><p class="muted">${esc(formatDateCz(date))} · volitelně po silovém tréninku</p><form id="walkForm"><div class="walkFields"><label for="walkMinutes">ČAS (min)<input id="walkMinutes" inputmode="decimal" value="${esc(v.minutes)}" required></label><label for="walkSpeed">RYCHLOST (km/h)<input id="walkSpeed" inputmode="decimal" value="${esc(v.speedKmh)}" required></label><label for="walkIncline">SKLON (%)<input id="walkIncline" inputmode="decimal" value="${esc(v.inclinePct)}" required></label></div><p class="walkDistance" id="walkDistance" aria-live="polite"></p><p class="smallNote">Ulož až hodnoty skutečně absolvované chůze. Silový trénink zůstane beze změny.</p><p id="walkError" role="alert" class="walkError"></p><button type="submit" class="blue wide">ULOŽIT CHŮZI</button></form></div><div class="editorBottom walkFooter"><button type="button" class="ghost" id="walkCancel">ZRUŠIT</button>${existing?'<button type="button" class="ghost" id="walkRemove">ODEBRAT ZÁZNAM</button>':''}</div></section></div>`;
  function read(){return parseWalk(document.getElementById('walkMinutes').value,document.getElementById('walkSpeed').value,document.getElementById('walkIncline').value);}
  function distance(){try{const x=read();document.getElementById('walkDistance').textContent='Odhad vzdálenosti: '+walkNum(x.minutes*x.speedKmh/60)+' km';}catch{document.getElementById('walkDistance').textContent='Zadej platné hodnoty.';}}
  function close(){root.innerHTML='';render();if(fromOverview)showWorkoutOverview(date);}
  for(const id of ['walkMinutes','walkSpeed','walkIncline'])document.getElementById(id).oninput=distance;distance();
  document.getElementById('walkCancel').onclick=close;
  document.getElementById('walkForm').onsubmit=e=>{e.preventDefault();try{persistWalk(date,read());close()}catch(err){document.getElementById('walkError').textContent=err.message;}};
  const remove=document.getElementById('walkRemove');if(remove)remove.onclick=()=>{if(confirm('Odebrat pouze záznam chůze na pásu pro tento den? Silové série zůstanou.')){try{persistWalk(date,null);close()}catch(err){document.getElementById('walkError').textContent=err.message;}}};
}
function walkStats(){const records=walkDates().map(walkFor);if(!records.length)return '';const time=records.reduce((sum,w)=>sum+w.minutes,0),km=records.reduce((sum,w)=>sum+w.minutes*w.speedKmh/60,0);return '<div class="statCard"><b>Chůze na pásu (kardio)</b><div>Tréninky: '+records.length+'</div><div>Celkový čas: '+walkNum(time)+' min</div><div>Celková vzdálenost: '+walkNum(km)+' km</div></div>';}

function render(){document.body.classList.toggle('dark',state.dark);const di=dayIndex(state.selectedDate);const plan=getPlanForDate(state.selectedDate);let cur=Number((()=>{try{return sessionStorage.getItem('currentEx')||0}catch(e){return 0}})());if(cur>=plan.length)cur=0;try{sessionStorage.setItem('currentEx',cur)}catch(e){}const ex=plan[cur];
let h=`<img class="appLogo" src="logo.svg?v=2" alt="Logo aplikace"><div class="title">MŮJ TRÉNINK</div><div class="subtitle">VÁHA • x • VÝVOJ</div>`;
h+=`<div class="row"><div class="label">TRÉNINK</div><button class="valueBtn grow">${DAYS[di]}</button></div>`;
h+=`<div class="row"><div class="label">DATUM</div><button id="date" class="dateBtn grow" type="button">📅 ${formatDateCz(state.selectedDate)}</button></div>`;
const finished=plan.filter((_,i)=>isExerciseComplete(state.selectedDate,di,i)).length;
h+=`<section class="dailyProgress ${isComplete(state.selectedDate,di)?'dailyDone':''}" style="padding:16px;margin:12px 0;border:1px solid var(--border);border-radius:16px;background:var(--panel)" aria-live="polite"><div style="font-weight:800;font-size:17px;color:${isComplete(state.selectedDate,di)?'var(--ok)':'var(--text)'}">${isComplete(state.selectedDate,di)?'✓ TRÉNINK DOKONČEN':plan.length?'PRŮBĚH TRÉNINKU':'VOLNÝ DEN'}</div><div style="margin-top:6px;color:var(--muted)">${state.completedHistoricalDates?.[state.selectedDate]&&isComplete(state.selectedDate,di)?'Historický trénink označen jako dokončený':finished+' / '+plan.length+' cviků dokončeno'}</div>${plan.length?'<div class="bar" role="progressbar" aria-label="Dokončené cviky" aria-valuemin="0" aria-valuemax="'+plan.length+'" aria-valuenow="'+finished+'"><i style="width:'+(finished/plan.length*100)+'%;background:'+(finished===plan.length?'var(--ok)':'var(--blue)')+'"></i></div>':''}</section>`;
h+=`<button type="button" class="ghost full lifeos-indicator" id="trainingCloudIndicator" aria-label="Life OS – stav cloudové zálohy">☁ LIFE OS</button>`;
h+=`<button type="button" class="blue full" id="trainingPlanNotice" hidden style="margin:8px 0">NOVÝ PLÁN OD DOTA</button>`;
h+=`<button type="button" class="blue full" id="start">📅 ${isComplete(state.selectedDate,di)?(state.selectedDate===todayISO()?'ZOBRAZIT DNEŠNÍ TRÉNINK':'ZOBRAZIT TRÉNINK'):plan.length?(isStarted(state.selectedDate,di)?'POKRAČOVAT V TRÉNINKU':'ZAHÁJIT TRÉNINK'):'ZOBRAZIT PLÁN DNE'}</button><div class="sectionGap"></div>`;
h+=`<div class="row"><div class="label">CVIK</div><div class="grow exerciseDropdown" id="exerciseDropdown"><button type="button" class="valueBtn full" id="exerciseDropBtn">${ex?esc(ex.name):'Žádný cvik'} ▾</button><div class="exerciseMenu hidden" id="exerciseMenu">${plan.map((e,i)=>`<button type="button" class="exerciseOption" data-ex-index="${i}"><span>${esc(e.name)}</span>${isExerciseComplete(state.selectedDate,di,i)?'<b class="greenCheck">✓</b>':''}</button>`).join('')||'<div class="exerciseEmpty">Žádný cvik</div>'}</div></div></div>`;
h+=`<div class="exercisePos">${ex?`CVIK ${cur+1} / ${plan.length}`:''}</div><div class="exerciseName">${ex?esc(ex.name):'Žádný cvik'}</div><div class="exerciseInfo">${ex?`${ex.sets} sérií • pauza ${fmtPause(ex)}`:''}</div>${ex?.targetReps&&ex?.targetWeight?`<div class="previousSet" style="padding:8px 12px;border:1px solid var(--border);border-radius:11px;margin:6px 0;color:var(--text);font-size:14px"><b>Doporučený cíl:</b> ${esc(ex.targetWeight)} kg × ${esc(ex.targetReps)} opak. • rezerva 1–2</div>`:''}`;
if(ex){const rec=state.history[state.selectedDate]?.[di]?.[cur]||[];const done=Array.from({length:ex.sets},(_,i)=>!!rec[i]).every(Boolean);let prevRec=[];Object.keys(state.history||{}).sort().reverse().some(d=>{if(d>=state.selectedDate)return false;const oldPlan=getPlanForDate(d);const oldIndex=oldPlan[cur]?.name===ex.name?cur:oldPlan.findIndex(e=>e.name===ex.name);const r=oldIndex>=0?state.history[d]?.[dayIndex(d)]?.[oldIndex]:null;if(r&&Array.isArray(r)&&r.length){prevRec=r;return true}return false});h+=`<div class="status ${done?'ok':'bad'}">${done?'✓ SPLNĚNO':'• NEDOKONČENO'}</div>`;h+=`<div id="sets">${Array.from({length:ex.sets},(_,i)=>{const v=rec[i]||{};const pv=prevRec[i]||{};const prevNote=(pv.weight||pv.reps)?`<div class="previousSet">Minulá: ${pv.weight?esc(pv.weight)+' kg':''}${pv.weight&&pv.reps?' × ':''}${pv.reps?esc(pv.reps)+' opak.':''}</div>`:'';return `<div class="setBox"><div class="setTitle">SÉRIE ${i+1}</div>${prevNote}<div class="setRow"><label>VÁHA (kg)<input inputmode="decimal" data-set="${i}" data-field="weight" value="${esc(v.weight??'')}"></label><label>OPAKOVÁNÍ<input inputmode="numeric" data-set="${i}" data-field="reps" value="${esc(v.reps??'')}"></label></div><button class="blue wide" data-save-set="${i}">ULOŽIT SÉRII</button></div>`}).join('')}</div>`}
h+=`<div id="timer" class="timer"><div id="timerText" class="time">00:00</div><button class="ghost" id="skip">PŘESKOČIT</button></div><div class="note"></div>`;
h+=`<div class="actions"><button class="blue" id="prev">‹ PŘEDCHOZÍ CVIK</button><button class="blue" id="next">${plan.length&&cur===plan.length-1?'CHŮZE NA PÁSU ›':'DALŠÍ CVIK ›'}</button></div>`;
if((plan.length&&(cur===plan.length-1||isComplete(state.selectedDate,di)))||walkFor(state.selectedDate))h+=walkCard(state.selectedDate,'openWalk');
h+=`<div class="actions"><button class="blue" id="edit">✎ UPRAVIT PLÁN</button><button class="blue" id="history">HISTORIE / STATISTIKY</button></div>`;
h+=`<div class="actions"><button class="blue" id="backup">ZÁLOHA</button><button class="blue" id="theme">SVĚTLÝ / TMAVÝ</button></div>`;
h+=`<button class="blue wide" id="timerSetting">ČASOVAČ: ${state.timerEnabled?'ZAPNUTO':'VYPNUTO'}</button>`;
h+=`<button class="blue wide" id="soundSetting">🔊 HLASITOST UPOZORNĚNÍ: ${Number(state.soundVolume??80)} %</button>`;
document.getElementById('app').innerHTML=h;bindMain(di,cur);window.TrainingCloud?.renderIndicator?.();}
function bindMain(di,cur){document.getElementById('date').onclick=showDatePicker;document.getElementById('start').onclick=openSelectedWorkout;const dropBtn=document.getElementById('exerciseDropBtn'),menu=document.getElementById('exerciseMenu');if(dropBtn&&menu){dropBtn.onclick=()=>menu.classList.toggle('hidden');menu.querySelectorAll('[data-ex-index]').forEach(b=>b.onclick=()=>{try{sessionStorage.setItem('currentEx',b.dataset.exIndex)}catch(e){}menu.classList.add('hidden');render()});document.addEventListener('click',function closeDrop(e){const wrap=document.getElementById('exerciseDropdown');if(wrap&&!wrap.contains(e.target)){menu.classList.add('hidden');document.removeEventListener('click',closeDrop)} });}document.getElementById('prev').onclick=()=>{if(cur>0){sessionStorage.setItem('currentEx',cur-1);render()}};document.getElementById('next').onclick=()=>{const length=getPlanForDate(state.selectedDate).length;if(cur<length-1){sessionStorage.setItem('currentEx',cur+1);render()}else if(length&&state.selectedDate<=todayISO()){showWalkEditor(state.selectedDate)}};const walkBtn=document.getElementById('openWalk');if(walkBtn)walkBtn.onclick=()=>showWalkEditor(state.selectedDate);document.getElementById('edit').onclick=showEditor;document.getElementById('history').onclick=showHistory;document.getElementById('backup').onclick=backupMenu;document.getElementById('theme').onclick=()=>{state.dark=!state.dark;save();render()};document.getElementById('timerSetting').onclick=()=>{state.timerEnabled=!state.timerEnabled;save();if(!state.timerEnabled)stopTimer();render()};document.getElementById('soundSetting').onclick=showSoundSettings;document.querySelectorAll('[data-save-set]').forEach(b=>b.onclick=()=>saveSet(di,cur,Number(b.dataset.saveSet)));}

function openSelectedWorkout(){
  const date=state.selectedDate,di=dayIndex(date),plan=getPlanForDate(date);
  if(isComplete(date,di)||!plan.length){showWorkoutOverview(date);return;}
  const index=plan.findIndex((_,i)=>!isExerciseComplete(date,di,i));
  focusWorkoutExercise(Math.max(0,index));
}
function focusWorkoutExercise(index){
  try{sessionStorage.setItem('currentEx',String(index))}catch(e){}
  document.getElementById('modalRoot').innerHTML='';
  render();
  document.querySelector('.exerciseName')?.scrollIntoView?.({block:'start',behavior:'smooth'});
}
function showWorkoutOverview(date){
  const di=dayIndex(date),plan=getPlanForDate(date),rec=state.history[date]?.[di]||{};
  const root=document.getElementById('modalRoot');
  const indices=[...new Set([...plan.map((_,i)=>i),...Object.keys(rec).filter(k=>/^\d+$/.test(k)).map(Number)])].sort((a,b)=>a-b);
  const completed=plan.filter((_,i)=>isExerciseComplete(date,di,i)).length;
  const summary=indices.map(i=>{
    const e=plan[i],sets=Array.isArray(rec[i])?rec[i]:[];
    const rows=Array.from({length:Math.max(Number(e?.sets)||0,sets.length)},(_,k)=>{
      const s=sets[k];
      return '<div style="display:flex;justify-content:space-between;gap:12px;padding:5px 0"><span>Série '+(k+1)+'</span><b>'+ (s?esc(s.weight??'')+' kg × '+esc(s.reps??'')+' opak.':'Nezapsáno')+'</b></div>';
    }).join('');
    return '<article class="historyDay"><h3 style="margin:0 0 6px;font-size:17px">'+(i+1)+'. '+esc(e?.name||'Cvik bez uloženého názvu')+' '+(isExerciseComplete(date,di,i)?'<span style="color:var(--ok)">✓</span>':'')+'</h3>'+rows+(e?'<button type="button" class="ghost wide" data-open-workout-ex="'+i+'">OTEVŘÍT CVIK</button>':'')+'</article>';
  }).join('')||'<p>Na tento den není naplánovaný žádný trénink.</p>';
  const title=date===todayISO()?'DNEŠNÍ TRÉNINK':'PŘEHLED TRÉNINKU';
  root.innerHTML='<div class="modalBack planEditorBack"><section class="modal planEditor" role="dialog" aria-modal="true" aria-labelledby="dailyWorkoutTitle"><header class="planEditorHeader"><h2 id="dailyWorkoutTitle">'+title+'</h2><p>'+DAYS[di]+' • '+esc(formatDateCz(date))+' • '+completed+' / '+plan.length+' cviků</p></header><div class="planEditorScroll">'+summary+((plan.length||walkFor(date))?walkCard(date,'overviewWalk'):'')+'</div><footer class="planEditorFooter" style="grid-template-columns:1fr"><button type="button" class="blue" id="closeWorkoutOverview">ZAVŘÍT</button></footer></section></div>';
  document.getElementById('closeWorkoutOverview').onclick=()=>{root.innerHTML=''};
  const overviewWalk=document.getElementById('overviewWalk');if(overviewWalk)overviewWalk.onclick=()=>showWalkEditor(date,true);
  root.querySelectorAll('[data-open-workout-ex]').forEach(b=>b.onclick=()=>focusWorkoutExercise(Number(b.dataset.openWorkoutEx)));
}

function saveSet(di,cur,i){const box=document.querySelector(`.setBox:nth-child(${i+1})`);const w=box.querySelector('[data-field="weight"]').value.trim();const r=box.querySelector('[data-field="reps"]').value.trim();if(!w||!r||!Number.isFinite(Number(w.replace(',','.')))||Number(w.replace(',','.'))<0||!/^\d+$/.test(r)||Number(r)<1){alert('Zadej platnou nezápornou váhu a kladný počet opakování.');return}state.datePlans??={};if(!Array.isArray(state.datePlans[state.selectedDate]))state.datePlans[state.selectedDate]=clone(getPlanForDate(state.selectedDate));state.history[state.selectedDate]??={};state.history[state.selectedDate][di]??={};state.history[state.selectedDate][di][cur]??=[];state.history[state.selectedDate][di][cur][i]={weight:w,reps:r};save();render();if(state.timerEnabled&&i<getPlanForDate(state.selectedDate)[cur].sets-1)startTimer(getPlanForDate(state.selectedDate)[cur].pauseValue,getPlanForDate(state.selectedDate)[cur].pauseUnit)}
let timerId=null;
let timerEndAt=0;
let timerTotalSec=0;
let timerLastSec=null;
let audioCtx=null;
function getAudio(){try{if(!audioCtx){audioCtx=new (window.AudioContext||window.webkitAudioContext)();}if(audioCtx.state==='suspended')audioCtx.resume();return audioCtx}catch(e){return null}}
function beep(freq=900,duration=0.16,volume=0.22){try{const c=getAudio();if(!c)return;const o=c.createOscillator(),g=c.createGain();o.type='square';o.frequency.value=freq;const scaled=Math.min(0.99,volume*(Number(state.soundVolume??80)/30)*1.3);g.gain.setValueAtTime(scaled,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+duration);o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+duration)}catch(e){}}
function timerTick(){
  if(!timerEndAt){return}
  const sec=Math.max(0,Math.ceil((timerEndAt-Date.now())/1000));
  const out=document.getElementById('timerText');
  const timer=document.getElementById('timer');
  if(!out||!timer){stopTimer();return}
  timer.style.display='flex';
  out.textContent=String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');
  if(sec!==timerLastSec){
    if(sec>=1&&sec<=5){beep(sec===1?1250:950,sec===1?0.28:0.14,sec===1?0.30:0.23);timerLastSec=sec;}
    else if(sec===0){beep(1300,0.28,0.34);setTimeout(()=>beep(1600,0.32,0.34),180);setTimeout(()=>beep(1300,0.38,0.34),390);timerLastSec=0;}
  }
  if(sec<=0){timerId=null;timerEndAt=0;setTimeout(()=>{const t=document.getElementById('timer');if(t)t.style.display='none'},700);return}
  clearTimeout(timerId);timerId=setTimeout(timerTick,250);
}
function startTimer(v,u){
  stopTimer();
  let sec=Math.max(0,Number(v||0)*(u==='sec'?1:60));
  if(sec<=0)return;
  getAudio();
  timerTotalSec=sec;timerLastSec=null;timerEndAt=Date.now()+sec*1000;
  timerTick();
}
function stopTimer(){if(timerId)clearTimeout(timerId);timerId=null;timerEndAt=0;timerTotalSec=0;timerLastSec=null;const t=document.getElementById('timer');if(t)t.style.display='none'}
document.addEventListener('click',e=>{if(e.target.id==='skip')stopTimer();else if(e.target.closest('button'))getAudio()});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&timerEndAt)timerTick()});

function showSoundSettings(){const root=document.getElementById('modalRoot');const current=Number(state.soundVolume??80);root.innerHTML=`<div class="modalBack"><div class="modal"><div class="modalHead">HLASITOST UPOZORNĚNÍ</div><div class="dialog"><p>Nastav hlasitost zvuku časovače. Vyšší hodnota zesílí pípání v aplikaci.</p><div class="soundVolumeRow"><span>🔈</span><input id="soundVolumeRange" type="range" min="20" max="100" step="5" value="${current}"><span>🔊</span></div><div id="soundVolumeValue" class="soundVolumeValue">${current} %</div><button type="button" class="blue wide" id="testSound">▶ VYZKOUŠET ZVUK</button><p class="smallNote">Skutečná hlasitost závisí také na hlasitosti médií v telefonu a na tom, zda systém dovolí přehrávání na pozadí.</p></div><div class="editorBottom"><button class="blue" id="closeSound">HOTOVO</button></div></div></div>`;const slider=document.getElementById('soundVolumeRange');slider.oninput=()=>{state.soundVolume=Number(slider.value);save();document.getElementById('soundVolumeValue').textContent=slider.value+' %';const b=document.getElementById('soundSetting');if(b)b.textContent='🔊 HLASITOST UPOZORNĚNÍ: '+slider.value+' %'};document.getElementById('testSound').onclick=()=>{getAudio();beep(1300,0.3,0.34);setTimeout(()=>beep(1600,0.34,0.34),180);setTimeout(()=>beep(1300,0.4,0.34),390)};document.getElementById('closeSound').onclick=()=>{root.innerHTML='';render()};}
function showEditor(){
  const di=dayIndex(state.selectedDate);
  const date=state.selectedDate;
  const day=DAYS[di];
  const root=document.getElementById('modalRoot');
  root.innerHTML=`<div class="modalBack" id="editChoice"><div class="modal lightEditor"><div class="modalHead">UPRAVIT PLÁN</div><div class="dialog"><p><b>${day}</b> – ${formatDateCz(date)}</p><p>Vyber, co chceš upravit:</p></div><div class="modalButtons" style="flex-direction:column"><button class="blue wide" id="editBase">UPRAVIT CELÝ PLÁN – ${day} ODTEĎ</button><button class="blue wide" id="editDate">UPRAVIT POUZE ${formatDateCz(date)}</button><button class="ghost wide" id="cancelEditChoice">ZRUŠIT</button></div></div></div>`;
  document.getElementById('cancelEditChoice').onclick=()=>root.innerHTML='';
  document.getElementById('editBase').onclick=()=>openEditor(di,clone(basePlanForDate(effectiveFrom(date,di))),date,'base');
  document.getElementById('editDate').onclick=()=>openEditor(di,clone(getPlanForDate(date)),date,'date');
}
function openEditor(di,working,date,mode){
  const root=document.getElementById('modalRoot');
  const hasOverride=Array.isArray(state.datePlans&&state.datePlans[date]);
  const title=mode==='base'?`UPRAVIT ZÁKLADNÍ PLÁN – ${DAYS[di]}`:`UPRAVIT POUZE ${formatDateCz(date)}`;
  const description=mode==='base'
    ?`Od ${formatDateCz(effectiveFrom(date,di))} • minulé dny beze změny. Vlastní úpravy jiných dat zůstávají.`
    :`Pouze ${formatDateCz(date)}.`;
  root.innerHTML=`<div class="modalBack planEditorBack"><section class="modal lightEditor planEditor" role="dialog" aria-modal="true" aria-labelledby="planEditorTitle"><header class="planEditorHeader"><h2 id="planEditorTitle">${esc(title)}</h2><p>${esc(description)}</p></header><div class="planEditorScroll" id="planEditorScroll"><div class="planListHeading"><h3>CVIKY</h3><span id="planExerciseCount" aria-live="polite"></span></div><div id="editorList" class="planExerciseList"></div><div class="planEditTools"><button class="blue" id="pickExercises">+ Z knihovny</button><button class="ghost" id="addExercise">+ Vlastní cvik</button><button class="ghost" id="copyPlan">Kopírovat plán</button><button class="ghost" id="pastePlan">Vložit plán</button></div>${mode==='date'&&hasOverride?'<button class="ghost planReset" id="resetDatePlan">↩ Použít základní plán pro tento den</button>':''}</div><footer class="planEditorFooter"><button class="ghost" id="backEdit">ZPĚT</button><button class="blue" id="saveEdit">ULOŽIT ZMĚNY</button></footer></section></div>`;
  const list=document.getElementById('editorList');
  function library(){const all=[...(state.exerciseLibrary||[]),...state.plans.flat(),...Object.values(state.datePlans||{}).flat(),...(state.copiedPlan||[]),...working];const map=new Map();for(const e of all){if(e&&typeof e.name==='string'&&e.name.trim()&&e.name!=='Nový cvik')map.set(e.name.trim().toLocaleLowerCase('cs'),e)}return [...map.values()].sort((a,b)=>a.name.localeCompare(b.name,'cs'))}
  function remember(){state.exerciseLibrary=clone(library())}
  function choose(i){syncEditor();const choices=library();const overlay=document.createElement('div');overlay.className='modalBack planLibraryBack';overlay.innerHTML='<div class="modal planLibraryModal"><div class="modalHead">Vyber cviky</div><div class="dialog"><input type="search" placeholder="Hledat cvik…" aria-label="Hledat cvik"><p class="smallNote">'+(i===null?'Vyber libovolný počet cviků.':'Vyber náhradu za stávající cvik.')+'</p></div><div class="modalScroll choices"></div><div class="editorBottom"><button class="ghost cancel">Zrušit</button><button class="blue apply">'+(i===null?'Přidat vybrané':'Vyměnit cvik')+'</button></div></div>';root.append(overlay);const selected=new Set();const results=overlay.querySelector('.choices');const search=overlay.querySelector('input');function draw(){results.innerHTML=choices.map((e,k)=>({e,k})).filter(({e})=>e.name.toLocaleLowerCase('cs').includes(search.value.toLocaleLowerCase('cs'))).map(({e,k})=>'<label style="display:flex;align-items:center;gap:12px;padding:12px;border-bottom:1px solid var(--border);min-height:48px"><input style="width:22px;height:22px;accent-color:var(--blue)" type="'+(i===null?'checkbox':'radio')+'" name="exerciseChoice" value="'+k+'" '+(selected.has(k)?'checked':'')+'><span>'+esc(e.name)+'</span></label>').join('')||'<p>Žádný odpovídající cvik.</p>';results.querySelectorAll('input').forEach(el=>el.onchange=()=>{const k=Number(el.value);if(i!==null)selected.clear();if(el.checked)selected.add(k);else selected.delete(k)})}search.oninput=draw;draw();overlay.querySelector('.cancel').onclick=()=>overlay.remove();overlay.querySelector('.apply').onclick=()=>{if(!selected.size)return;const picked=[...selected].map(k=>clone(choices[k]));if(i===null)working.push(...picked);else {working[i]={...working[i],name:picked[0].name};delete working[i].targetWeight;delete working[i].targetReps;}overlay.remove();rebuild()}}
  function rebuild(){
    document.getElementById('planExerciseCount').textContent=working.length+' cviků';
    list.innerHTML=working.map((e,i)=>`<article class="editorCard compactExercise" data-i="${i}"><div class="compactExerciseHead"><span class="exerciseNumber">${i+1}</span><input class="editorInput name" aria-label="Název cviku ${i+1}" value="${esc(e.name)}"><button type="button" class="ghost swap" aria-label="Vyměnit cvik ${i+1}" title="Vyměnit cvik">⇄</button></div><div class="compactExerciseDetails"><label class="compactField">Série<input class="editorInput sets" aria-label="Počet sérií cviku ${i+1}" inputmode="numeric" value="${e.sets}"></label><label class="compactField">Pauza<input class="editorInput pause" aria-label="Délka pauzy cviku ${i+1}" inputmode="numeric" value="${e.pauseValue}"></label><label class="compactField compactUnit">Jednotka<select class="unitSelect" aria-label="Jednotka pauzy cviku ${i+1}"><option value="min" ${e.pauseUnit==='min'?'selected':''}>min</option><option value="sec" ${e.pauseUnit==='sec'?'selected':''}>s</option></select></label><div class="compactExerciseActions"><button type="button" class="ghost up" title="Posunout nahoru" aria-label="Posunout cvik ${i+1} nahoru" ${i===0?'disabled':''}>↑</button><button type="button" class="ghost down" title="Posunout dolů" aria-label="Posunout cvik ${i+1} dolů" ${i===working.length-1?'disabled':''}>↓</button><button type="button" class="ghost del" title="Smazat cvik" aria-label="Smazat cvik ${i+1}">×</button></div></div></article>`).join('')||'<p class="planEmpty">Zatím žádné cviky. Přidej je z knihovny nebo vytvoř vlastní.</p>';
    list.querySelectorAll('.editorCard').forEach(card=>{const i=+card.dataset.i;card.querySelector('.swap').onclick=()=>choose(i);card.querySelector('.up').onclick=()=>{syncEditor();if(i>0){[working[i-1],working[i]]=[working[i],working[i-1]];rebuild()}};card.querySelector('.down').onclick=()=>{syncEditor();if(i<working.length-1){[working[i+1],working[i]]=[working[i],working[i+1]];rebuild()}};card.querySelector('.del').onclick=()=>{syncEditor();working.splice(i,1);rebuild()}});
  }
  rebuild();
  function syncEditor(){document.querySelectorAll('.editorCard').forEach(card=>{const i=+card.dataset.i;const newName=clean(card.querySelector('.name').value)||'Nový cvik';if(newName!==working[i].name){delete working[i].targetWeight;delete working[i].targetReps;}working[i].name=newName;working[i].sets=Math.max(1,Math.min(10,parseInt(card.querySelector('.sets').value)||1));working[i].pauseValue=Math.max(0,parseInt(card.querySelector('.pause').value)||0);working[i].pauseUnit=card.querySelector('.unitSelect').value})}
  function close(){root.innerHTML=''}
  document.getElementById('backEdit').onclick=close;
  document.getElementById('saveEdit').onclick=()=>{
    syncEditor();
    if(mode==='base'){
      remember();
      const result=applyRecurringPlan(di,date,working);
      save();close();render();
      if(result.preservedSelected)alert('Plán pro další termíny je uložený. Vybraný den obsahuje série, které by změna poškodila, takže jeho plán zůstal původní.');
    }else{
      if(isStarted(date,di)&&((date<todayISO()&&JSON.stringify(working)!==JSON.stringify(getPlanForDate(date)))||!compatibleWithHistory(date,working))){
        alert('Změna by poškodila záznamy tohoto tréninku. U dnešního tréninku můžeš přidat série, které zachovají všechny dosud uložené hodnoty. Minulé zaznamenané tréninky zůstávají nedotčené.');
        return;
      }
      remember();state.datePlans??={};state.datePlans[date]=clone(working);
      save();close();render();
    }
  };
  if(document.getElementById('resetDatePlan'))document.getElementById('resetDatePlan').onclick=()=>{if(isStarted(date,di)&&(date<todayISO()||!compatibleWithHistory(date,basePlanForDate(date)))){alert('Tento trénink obsahuje záznamy, které by obnovení mohlo poškodit. Plán zůstává beze změny.');return}if(confirm('Zrušit úpravu pouze pro '+formatDateCz(date)+' a použít základní plán?')){delete state.datePlans[date];save();close();render()}};
  document.getElementById('copyPlan').onclick=()=>{syncEditor();state.copiedPlan=clone(working);state.copiedDay=mode==='base'?DAYS[di]:formatDateCz(date);save();alert('Plán zkopírován.')};
  document.getElementById('pastePlan').onclick=()=>{if(!state.copiedPlan){alert('Nejdříve zkopíruj některý plán.');return}if(confirm('Nahradit tento plán zkopírovaným plánem?')){working=clone(state.copiedPlan);rebuild()}};
  document.getElementById('pickExercises').onclick=()=>choose(null);
  document.getElementById('addExercise').onclick=()=>{syncEditor();working.push({name:'Nový cvik',sets:3,pauseValue:90,pauseUnit:'sec'});rebuild();const last=list.querySelector('.editorCard:last-child .name');last?.focus();last?.select();last?.scrollIntoView({block:'nearest'})}
}
function clean(s){return String(s).replace(/[;|\n]/g,' ').trim()}
function addExerciseDialog(working,rebuild){const r=document.getElementById('modalRoot');r.insertAdjacentHTML('beforeend',`<div class="modalBack" id="addModal"><div class="modal" style="max-width:520px"><div class="modalHead">PŘIDAT CVIK</div><div class="dialog"><label>NÁZEV CVIKU</label><input id="newName" autocomplete="off" inputmode="text" lang="cs"><label>SÉRIE</label><input id="newSets" inputmode="numeric" value="3"><label>PAUZA</label><div class="pauseGrid"><div></div><input id="newPause" inputmode="numeric" value="2"><select id="newUnit"><option value="min">minuty</option><option value="sec">sekundy</option></select></div></div><div class="modalButtons"><button class="ghost" id="cancelAdd">ZRUŠIT</button><button class="blue" id="confirmAdd">PŘIDAT</button></div></div></div>`);document.getElementById('cancelAdd').onclick=()=>document.getElementById('addModal').remove();document.getElementById('confirmAdd').onclick=()=>{const name=clean(document.getElementById('newName').value);if(!name){alert('Zadej název cviku.');return}working.push({name,sets:Math.max(1,Math.min(10,parseInt(document.getElementById('newSets').value)||3)),pauseValue:Math.max(0,parseInt(document.getElementById('newPause').value)||0),pauseUnit:document.getElementById('newUnit').value});document.getElementById('addModal').remove();rebuild()};document.getElementById('newName').focus()}

function formatDateCz(iso){const p=iso.split('-').map(Number);return p.length===3?`${p[2]}. ${p[1]}. ${p[0]}`:iso}
let pickerMonth=null;
function datePickerHtml(monthOverride){
  const base=state.selectedDate;
  let ym=monthOverride||pickerMonth||base.slice(0,7);
  if(!/^\d{4}-\d{2}$/.test(ym))ym=base.slice(0,7);
  pickerMonth=ym;
  const [y,mn]=ym.split('-').map(Number),m=mn-1;
  const first=new Date(y,m,1).getDay(),offset=(first+6)%7;
  const monthNames=['Leden','Únor','Březen','Duben','Květen','Červen','Červenec','Srpen','Září','Říjen','Listopad','Prosinec'];
  let out=`<div class="modalBack" id="datePickerModal"><div class="modal datePicker"><div class="modalHead">VYBERTE DATUM</div><div class="pickerSelected">${formatDateCz(base)}</div><div class="pickerNav"><button type="button" class="ghost" id="pickPrev">‹</button><div>${monthNames[m]} ${y}</div><button type="button" class="ghost" id="pickNext">›</button></div>`;
  out+='<div class="calendar pickerCalendar">'+['Po','Út','St','Čt','Pá','So','Ne'].map(x=>`<div class="calHead">${x}</div>`).join('');
  for(let i=0;i<offset;i++)out+='<div></div>';
  const days=new Date(y,m+1,0).getDate();
  for(let n=1;n<=days;n++){
    const iso=`${y}-${String(m+1).padStart(2,'0')}-${String(n).padStart(2,'0')}`;
    const di=dayIndex(iso);let c='calDay';
    if(iso===todayISO())c+=' today';
    if(iso===base)c+=' selectedDate';
    if(isComplete(iso,di))c+=' done';else if(isStarted(iso,di))c+=' started';
    out+=`<button type="button" class="${c}" data-pick-date="${iso}">${n}${isComplete(iso,di)?' ✓':isStarted(iso,di)?' •':''}</button>`;
  }
  out+='</div><div class="editorBottom"><button type="button" class="ghost" id="cancelDate">ZRUŠIT</button><button type="button" class="blue" id="todayDate">DNES</button></div></div></div>';
  return out;
}
function showDatePicker(monthOverride){
  const r=document.getElementById('modalRoot');
  if(monthOverride) pickerMonth=monthOverride;
  else if(!pickerMonth) pickerMonth=state.selectedDate.slice(0,7);
  r.innerHTML=datePickerHtml(pickerMonth);
  const modal=document.getElementById('datePickerModal');
  document.getElementById('cancelDate').onclick=()=>{pickerMonth=null;r.innerHTML=''};
  document.getElementById('todayDate').onclick=()=>{state.selectedDate=todayISO();pickerMonth=null;save();r.innerHTML='';render()};
  document.getElementById('pickPrev').onclick=()=>{
    let [y,m]=pickerMonth.split('-').map(Number); m--; if(m<1){m=12;y--}
    pickerMonth=`${y}-${String(m).padStart(2,'0')}`;
    showDatePicker(pickerMonth);
  };
  document.getElementById('pickNext').onclick=()=>{
    let [y,m]=pickerMonth.split('-').map(Number); m++; if(m>12){m=1;y++}
    pickerMonth=`${y}-${String(m).padStart(2,'0')}`;
    showDatePicker(pickerMonth);
  };
  modal.querySelectorAll('[data-pick-date]').forEach(b=>b.onclick=()=>{state.selectedDate=b.dataset.pickDate;pickerMonth=null;save();r.innerHTML='';render()});
}
function showHistory(){try{const cm=sessionStorage.getItem('calendarMonth');if(!/^\d{4}-\d{2}$/.test(cm||''))sessionStorage.setItem('calendarMonth',state.selectedDate.slice(0,7))}catch(e){}const r=document.getElementById('modalRoot');let dates=[...new Set([...Object.keys(state.history),...walkDates()])].sort().reverse();let html=`<div class="modalBack"><div class="modal"><div class="modalHead">HISTORIE / STATISTIKY</div><div class="modalScroll">${dates.length?dates.map(d=>{const out=[];for(let di=0;di<7;di++){const rec=state.history[d]?.[di];if(!rec)continue;const plan=getPlanForDate(d);Object.keys(rec).forEach(i=>{const e=plan[i];if(e)out.push(`<div class="historyItem"><b>${DAYS[di]} – ${esc(e.name)}</b><br>${(Array.isArray(rec[i])?rec[i]:[]).map((s,k)=>s?`Série ${k+1}: ${esc(s.weight??'')} kg × ${esc(s.reps??'')}`:'').filter(Boolean).join(' • ')||'Bez zadaných hodnot'}</div>`)});}const w=walkFor(d);if(w)out.push(`<div class="historyItem"><b>Chůze na pásu (kardio)</b><br>${esc(walkSummary(w))}</div>`);return `<div class="historyDay"><div class="historyTitle">${d}</div>${out.join('')||'Bez záznamu'}</div>`}).join(''):'<p>Historie je zatím prázdná.</p>'}<hr><h3>KALENDÁŘ</h3>${calendarHtml()}<h3>STATISTIKY</h3>${walkStats()}${statsHtml()}</div><div class="editorBottom"><button class="blue" id="closeHistory">ZAVŘÍT</button><button class="blue" id="deleteHistory">SMAZAT HISTORII</button></div></div></div>`;r.innerHTML=html;document.getElementById('closeHistory').onclick=()=>r.innerHTML='';document.getElementById('deleteHistory').onclick=()=>{if(confirm('Smazat celou historii?')){window.TrainingCloud?.pauseForLocalRestore?.();state.history={};state.completedHistoricalDates={};state.treadmillHistory={};save();showHistory()}};r.querySelectorAll('[data-date]').forEach(b=>b.onclick=()=>{state.selectedDate=b.dataset.date;try{sessionStorage.setItem('calendarMonth',b.dataset.date.slice(0,7))}catch(e){}save();r.innerHTML='';render()});r.querySelector('[data-cal-prev]')?.addEventListener('click',()=>{let ym=sessionStorage.getItem('calendarMonth')||state.selectedDate.slice(0,7);let [y,m]=ym.split('-').map(Number);m--;if(m<1){m=12;y--}sessionStorage.setItem('calendarMonth',`${y}-${String(m).padStart(2,'0')}`);showHistory()});r.querySelector('[data-cal-next]')?.addEventListener('click',()=>{let ym=sessionStorage.getItem('calendarMonth')||state.selectedDate.slice(0,7);let [y,m]=ym.split('-').map(Number);m++;if(m>12){m=1;y++}sessionStorage.setItem('calendarMonth',`${y}-${String(m).padStart(2,'0')}`);showHistory()});}
function calendarHtml(){
  let ym='';
  try{ym=sessionStorage.getItem('calendarMonth')||''}catch(e){}
  if(!/^\d{4}-\d{2}$/.test(ym))ym=state.selectedDate.slice(0,7);
  let parts=ym.split('-'),y=Number(parts[0]),m=Number(parts[1])-1;
  const first=new Date(y,m,1).getDay(),offset=(first+6)%7;
  const monthNames=['Leden','Únor','Březen','Duben','Květen','Červen','Červenec','Srpen','Září','Říjen','Listopad','Prosinec'];
  let out='<div style="display:grid;grid-template-columns:1fr 2fr 1fr;gap:6px;align-items:center;margin:8px 0"><button class="ghost" data-cal-prev>‹</button><div style="text-align:center;font-weight:800">'+monthNames[m]+' '+y+'</div><button class="ghost" data-cal-next>›</button></div>';
  out+='<div class="calendar">'+['Po','Út','St','Čt','Pá','So','Ne'].map(x=>`<div class="calHead">${x}</div>`).join('');
  const days=new Date(y,m+1,0).getDate();
  for(let i=0;i<offset;i++)out+='<div></div>';
  for(let n=1;n<=days;n++){
    const iso=`${y}-${String(m+1).padStart(2,'0')}-${String(n).padStart(2,'0')}`;
    const di=dayIndex(iso);
    let c='calDay';
    if(iso===todayISO())c+=' today';
    if(isComplete(iso,di))c+=' done';else if(isStarted(iso,di))c+=' started';
    out+=`<button class="${c}" data-date="${iso}">${n}${isComplete(iso,di)?' ✓':isStarted(iso,di)?' •':''}</button>`;
  }
  return out+'</div>';
}
function statsHtml(){var totals={};Object.keys(state.history||{}).forEach(function(d){for(var di=0;di<7;di++){var rec=state.history[d]&&state.history[d][di];var plan=getPlanForDate(d);if(!rec)continue;Object.keys(rec).forEach(function(i){var e=plan[i];if(!e)return;var key=e.name;var x=totals[key];if(!x){x={sessions:0,maxW:0,maxR:0};totals[key]=x;}x.sessions++;(Array.isArray(rec[i])?rec[i]:[]).forEach(function(s){if(!s)return;var w=parseFloat(String(s.weight??'').replace(',','.'))||0;var r=parseInt(s.reps,10)||0;if(w>x.maxW)x.maxW=w;if(r>x.maxR)x.maxR=r;});});}});return Object.keys(totals).map(function(n){var x=totals[n];return '<div class="statCard"><b>'+esc(n)+'</b><div>Tréninky: '+x.sessions+'</div><div>Max. váha: '+x.maxW+' kg</div><div>Max. opakování: '+x.maxR+'</div></div>';}).join('')||'<p>Zatím nejsou statistická data.</p>'; }
function backupMenu(){const r=document.getElementById('modalRoot');r.innerHTML=`<div class="modalBack"><div class="modal"><div class="modalHead">ZÁLOHA</div><div class="dialog"><p>Export vytvoří soubor JSON, který můžeš později importovat. Soukromou cloudovou zálohu najdeš v části Life OS.</p></div><div class="modalButtons"><button class="blue" id="export">EXPORT</button><button class="blue" id="import">IMPORT</button></div><div class="editorBottom"><button class="blue" id="closeB">ZAVŘÍT</button></div></div></div>`;document.getElementById('closeB').onclick=()=>r.innerHTML='';document.getElementById('export').onclick=()=>{const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='muj-trenink-zaloha.json';a.click();URL.revokeObjectURL(a.href)};document.getElementById('import').onclick=()=>{const inp=document.createElement('input');inp.type='file';inp.accept='.json,application/json';inp.onchange=async()=>{try{const x=JSON.parse(await inp.files[0].text());if(!x.plans||!x.history)throw Error();window.TrainingCloud?.pauseForLocalRestore?.();state=x;save();r.innerHTML='';render();alert('Záloha obnovena.')}catch(e){alert('Neplatná záloha.')}};inp.click()}}
window.addEventListener('error',e=>{const a=document.getElementById('app');if(a&&!a.innerHTML.trim())a.innerHTML='<div style="padding:28px;font-family:Arial;color:#111"><h2>MŮJ TRÉNINK</h2><p>Aplikaci se nepodařilo spustit.</p><p style="font-size:13px">Zkus stránku obnovit.</p></div>'});try{render()}catch(e){const a=document.getElementById('app');a.innerHTML='<div style="padding:28px;font-family:Arial;color:#111"><h2>MŮJ TRÉNINK</h2><p>Chyba při spuštění aplikace.</p><p style="font-size:13px">'+String(e).replace(/[&<>]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[m]))+'</p></div>';console.error(e)}if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
