(()=>{'use strict';
const base='https://xdrjqnhenbxlgxwdrvdc.supabase.co', key='sb_publishable_3KSQMtjyM2wjb99NQFASwQ_5qbCA6Fd';
let session=null, busy=false;
const panel=document.createElement('section'); panel.style.cssText='max-width:680px;margin:16px auto;padding:12px;border:1px solid #888;border-radius:12px';
panel.innerHTML='<details><summary>☁ Life OS – cloudová synchronizace</summary><p>Lokální data zůstávají v zařízení. Před stažením vytvoř export JSON.</p><label>E-mail <input type="email" autocomplete="username"></label><label>Heslo <input type="password" autocomplete="current-password"></label><div><button data-a="login">Přihlásit</button> <button data-a="logout">Odhlásit</button></div><div><button data-a="upload">Odeslat do cloudu</button> <button data-a="download">Stáhnout z cloudu</button></div><p role="status">Nepřihlášeno</p></details>';
document.body.append(panel);
const status=panel.querySelector('[role=status]'), email=panel.querySelector('[type=email]'), password=panel.querySelector('[type=password]');
async function request(path,method='GET',body,prefer){const headers={apikey:key,'Content-Type':'application/json'};if(session)headers.Authorization='Bearer '+session.access_token;if(prefer)headers.Prefer=prefer;const r=await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});if(!r.ok)throw Error('Požadavek selhal ('+r.status+'). Zkontroluj přihlášení a internet.');return r.status===204?null:r.json()}
const path=()=>'/rest/v1/training_state?user_id=eq.'+encodeURIComponent(session.user.id);
async function read(){return (await request(path()+'&select=payload,revision,updated_at'))[0]}
function valid(p){return p&&Array.isArray(p.plans)&&p.plans.length===7&&p.plans.every(Array.isArray)&&p.history&&typeof p.history==='object'&&!Array.isArray(p.history)&&p.datePlans&&typeof p.datePlans==='object'&&!Array.isArray(p.datePlans)}
panel.addEventListener('click',async e=>{const a=e.target.dataset.a;if(!a||busy)return;busy=true;try{
if(a==='login'){session=null;try{session=await request('/auth/v1/token?grant_type=password','POST',{email:email.value.trim(),password:password.value});}finally{password.value=''}status.textContent='Přihlášeno';return}
if(a==='logout'){if(session)await request('/auth/v1/logout','POST');session=null;status.textContent='Odhlášeno';return}
if(!session)throw Error('Nejdříve se přihlas.');
const remote=await read();
if(a==='upload'){const payload=JSON.parse(localStorage.getItem('mujTreninkPWA_v1')||'null');if(!valid(payload))throw Error('Nejdříve ulož trénink v aplikaci.');if(!confirm(remote?'Přepsat cloudovou kopii? Poslední verze: '+remote.updated_at:'Vytvořit první cloudovou kopii?'))return;
if(remote){const rows=await request(path()+'&revision=eq.'+remote.revision,'PATCH',{payload,revision:remote.revision+1,updated_at:new Date().toISOString()},'return=representation');if(!rows.length)throw Error('Cloud se mezitím změnil. Zkus znovu.')}else await request('/rest/v1/training_state','POST',{user_id:session.user.id,payload},'return=representation');status.textContent='Cloudová kopie uložena.'}
if(a==='download'){if(!remote||!valid(remote.payload))throw Error('Platná cloudová kopie neexistuje.');if(!confirm('Nahradit místní data cloudovou kopií? Původní stav bude uložen do místní zálohy.'))return;const old=localStorage.getItem('mujTreninkPWA_v1');if(old)localStorage.setItem('mujTreninkPWA_precloud_'+Date.now(),old);localStorage.setItem('mujTreninkPWA_v1',JSON.stringify(remote.payload));location.reload()}
}catch(err){status.textContent=err.message}finally{busy=false}});
})();