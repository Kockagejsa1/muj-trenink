const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const src=fs.readFileSync(__dirname+'/../app.js','utf8');
const els=new Map(),session=new Map(),stored=new Map();
function element(){
 return {innerHTML:'',style:{},classList:{toggle(){},add(){},remove(){}},
 querySelectorAll(sel){if(sel==='[data-open-workout-ex]')return [...this.innerHTML.matchAll(/data-open-workout-ex="(\d+)"/g)].map(m=>{const el=element();el.dataset={openWorkoutEx:m[1]};this.lastButtons??=[];this.lastButtons.push(el);return el});return []},
 scrollIntoView(){this.scrolled=true;}};
}
const document={body:element(),getElementById(id){if(!els.has(id))els.set(id,element());return els.get(id)},querySelector(sel){return this.getElementById(sel)},querySelectorAll(){return []},addEventListener(){}};
const storage=map=>({getItem(k){return map.get(k)||null},setItem(k,v){map.set(k,String(v))}});
const ctx=vm.createContext({window:{addEventListener(){}},navigator:{},document,localStorage:storage(stored),sessionStorage:storage(session),Date,console,assert,els,session,stored});
vm.runInContext(src,ctx);
vm.runInContext(`
const today=todayISO(), di=dayIndex(today);
const exercise=(name,sets)=>({name,sets,pauseValue:1,pauseUnit:'min'});
state.datePlans[today]=[exercise('Test triceps',2),exercise('Test biceps',1)];
state.selectedDate=today;
state.history[today]={[di]:{0:[{weight:'22.5',reps:'10'},{weight:'25',reps:'10'}],1:[{weight:'15',reps:'12'}]}};
const original=JSON.stringify(state.history);
render();
assert.match(document.getElementById('app').innerHTML,/ZOBRAZIT DNEŠNÍ TRÉNINK/);
document.getElementById('start').onclick();
const modal=document.getElementById('modalRoot');
assert.match(modal.innerHTML,/DNEŠNÍ TRÉNINK/);
assert.match(modal.innerHTML,/Test triceps/);
assert.match(modal.innerHTML,/25 kg × 10 opak/);
assert.match(modal.innerHTML,/Test biceps/);
assert.match(modal.innerHTML,/15 kg × 12 opak/);
assert.equal(JSON.stringify(state.history),original);
modal.lastButtons.at(-1).onclick();
assert.equal(modal.innerHTML,'');
assert.equal(session.get('currentEx'),'1');
assert.equal(document.querySelector('.exerciseName').scrolled,true);
// Completed historical workout stays on the date explicitly chosen.
const prior='2026-10-19',pdi=dayIndex(prior);
state.selectedDate=prior;state.datePlans[prior]=[exercise('Earlier exercise',1)];
state.history[prior]={[pdi]:{0:[{weight:'40',reps:'8'}]}};
render();document.getElementById('start').onclick();
assert.equal(state.selectedDate,prior);
assert.match(modal.innerHTML,/Earlier exercise/);
document.getElementById('closeWorkoutOverview').onclick();
assert.equal(modal.innerHTML,'');
// Incomplete workout opens first remaining exercise and scrolls, no rewriting.
state.selectedDate=today;delete state.history[today][di][1];
render();document.getElementById('start').onclick();
assert.equal(session.get('currentEx'),'1');
assert.equal(modal.innerHTML,'');
// Rest day is explicit.
state.datePlans[today]=[];state.history[today]={};render();document.getElementById('start').onclick();
assert.match(modal.innerHTML,/není naplánovaný žádný trénink/);
console.log('PASS: completed workout opens overview, actual weights and reps, exercise drilldown, date preserved, incomplete navigation, rest day.');
`,ctx);
