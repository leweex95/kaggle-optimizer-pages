import {createOperations} from './operations.js';
import {isLocalDashboard,createLocalConnection} from './connection.js';
import {decodeSnapshot} from './wire.js';
import {validateTelemetry,connectionState,defaultConfig,validateConfig} from './telemetry.js';
import {icon} from './icons.js';
import {esc,label,bindChart} from './ui.js';
import * as views from './views.js';
import {configuration,routeRow,readDraft,showErrors,providerAllowed} from './config-ui.js';
const $=s=>document.querySelector(s);
const local=isLocalDashboard(location), connectionClient=createLocalConnection(location), operations=createOperations();
let connection=local?'connecting':'public', reconnectTimer;
async function connectLocal(){
 if(!local||connection==='disconnected')return;
 try{
  await connectionClient.session();
  capabilities=await (await request('/api/capabilities')).json();
  const c=validateConfig(await (await request('/api/config')).json());
  persist(c);endpoint='/api';token='cookie';connection='connected';
  switchMode('runtime');operations.connect(true);
 }catch(e){
  token='';endpoint='';capabilities=null;operations.connect(false);
  connection=e.message==='Authorization required'?'authorization required':'reconnecting';
  error=connection==='reconnecting'?'Runtime stopped or unreachable. Reconnecting…':'Open the desktop shortcut to authorize this browser.';
  render();clearTimeout(reconnectTimer);
  if(connection==='reconnecting')reconnectTimer=setTimeout(connectLocal,5000);
 }
}
const names=['Overview','Intelligence','Live Operations','Agents','Experiments','Resources','Configuration','About'];
const resolve=()=>names.find(n=>n.toLowerCase()===decodeURIComponent(location.hash.slice(1)).replace(/-/g,' '))?.toLowerCase()??'overview';
let view=resolve(), mode='snapshot', data=null, error='', endpoint='',token='',capabilities=null;
let applied=defaultConfig(), draft=structuredClone(applied), dirty=false, generation=0, inFlight=false, timer, filter='all',sort='recent';
try{const saved=localStorage.getItem('ko-config-v1');if(saved)applied=validateConfig(JSON.parse(saved));}catch{}
draft=structuredClone(applied);
const freshness=()=>connectionState(data);
const state=()=>({mode,data,error,freshness:freshness(),draft,capabilities,local,connection});
const announce=(s,bad=false)=>{
 const n=$('#announcer');n.textContent=s;
 let f=$('#feedback');if(!f){f=document.createElement('div');f.id='feedback';f.setAttribute('role','status');$('#main').prepend(f);}
 f.className='notice '+(bad?'warning':'');f.textContent=s;
};
function renderStatus(){
 const fresh=freshness();
 let text=mode==='demo'?'Synthetic demo':error||fresh==='disconnected'?'Disconnected':mode==='runtime'?(fresh==='stale'?'Runtime · stale':'Live runtime'):data?(fresh==='stale'?'Stale snapshot':'Published snapshot'):'Disconnected';
 $('#status').className='status '+(mode==='demo'?'demo':error||!data||fresh==='disconnected'?'off':fresh==='stale'?'stale':mode==='runtime'?'live':'snapshot');
 if(local && connection!=='connected'){
  text=connection[0].toUpperCase()+connection.slice(1);$('#status').className='status off';
 } else if(local && mode==='runtime'){
  text='Connected';$('#status').className='status live';
 }
 $('#status').textContent=text;
}
function render(){
 $('#nav').innerHTML=names.slice(0,-1).map(n=>'<a href="#'+n.toLowerCase().replace(/ /g,'-')+'" '+(view===n.toLowerCase()?'aria-current="page"':'')+'>'+icon(n==='Live Operations'?'operations':n.toLowerCase())+'<span>'+n+'</span>'+(n==='Live Operations'?'<small id="op-nav-count"></small>':'')+'</a>').join('');
 $('#about-link').toggleAttribute('aria-current',view==='about');
 if(view==='about')$('#about-link').setAttribute('aria-current','page');
 $('#crumb').textContent=label(view);renderStatus();
 const s=state(), pages={overview:()=>views.overview(s),intelligence:()=>views.intelligence(s),agents:()=>views.agents(s),
 experiments:()=>views.experiments(s,filter,sort),resources:()=>views.resources(s),configuration:()=>configuration(s),about:()=>views.about()};
 if(view==='live operations'){if(!document.querySelector('#operations'))operations.mount();return;}
 operations.unmount();
 $('#main').innerHTML=pages[view]();
 if(view==='overview')bindChart(data?.leaderboard);
}
function schedule(){clearTimeout(timer);if(mode!=='demo' && (!local||connection==='connected'))timer=setTimeout(()=>refresh(),mode==='runtime'?60000:120000);}
async function request(url,opts={}){
 opts=await connectionClient.prepare(url,opts);
 const res=await fetch(url,{...opts,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
 if(!res.ok){
  if(res.status===409)throw Error('Pause and wait for workers to drain before applying settings.');
  if(res.status===401||res.status===403)throw Error('Authentication failed. Open the desktop shortcut to authorize this browser.');
  throw Error('Request failed (HTTP '+res.status+').');
 }
 return res;
}
async function refresh(){
 if(inFlight)return;
 const rev=generation, m=mode, base=endpoint, auth=token;
 inFlight=true;$('#refresh').disabled=true;
 try{
  const url=m==='demo'?'./data/fixture.json':m==='runtime'?base+'/telemetry':'./data/telemetry.json';
  const raw=await (await request(url,{})).json();
  const next=raw===null&&m==='snapshot'?null:raw?.schema_version?decodeSnapshot(raw):validateTelemetry(raw);
  if(m==='demo'&&next?.kind!=='fixture'||m!=='demo'&&next?.kind==='fixture')throw Error('Unexpected telemetry source.');
  if(rev===generation){data=next;error='';}
 }catch(e){if(rev===generation){
  if(m==='runtime' && local){
   connection='reconnecting';error='Runtime stopped or unreachable. Reconnecting…';
   clearTimeout(reconnectTimer);reconnectTimer=setTimeout(connectLocal,5000);
  } else error='Check the published telemetry and try again.';
 }}
 finally{
  inFlight=false;$('#refresh').disabled=false;
  if(rev!==generation){refresh();return;}
  if(view!=='configuration'&&view!=='experiments')render();
  else if(view==='experiments')render();
  else {
   renderStatus();const runtimeState=$('#runtime-state');
   if(runtimeState && mode==='runtime' && !error)runtimeState.textContent='Runtime state · '+(data?.runtime?.state??'Not reported');
  }
  schedule();
 }
}
function switchMode(m){
 generation++;mode=m;data=null;error='';
 if(m!=='runtime'){endpoint='';token='';capabilities=null;operations.connect(false);}
 render();refresh();
}
function persist(c){applied=validateConfig(c);draft=structuredClone(c);dirty=false;try{localStorage.setItem('ko-config-v1',JSON.stringify(c));}catch{}}
function remember(){
 const form=$('#config-form');if(!form)return;
 const {c}=readDraft(form);draft=c;
}
function headers(){return {};}
$('#refresh').innerHTML=icon('refresh');
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-action],#refresh');if(!b)return;
 const a=b.dataset.action??'refresh';
 try{
  if(a==='refresh'){await refresh();return;}
  if(a==='reconnect'){connection='connecting';await connectLocal();return;}
  if(['disconnect','revoke','autostart'].includes(a)){
   if(!local||mode!=='runtime')throw Error('Local connection required.');
   if(a==='revoke'&&!confirm('Revoke trust for this browser?'))return;
   await request('/api/'+a,{method:'POST',body:JSON.stringify(a==='autostart'?{enabled:!capabilities.autostart}:{})});
   if(a==='autostart'){capabilities=await (await request('/api/capabilities')).json();render();announce('Login startup updated.');}
   else{connection='disconnected';clearTimeout(timer);clearTimeout(reconnectTimer);switchMode('snapshot');}
   return;
  }
  if(a==='demo'){switchMode('demo');return;}
  if(a==='snapshot'){switchMode('snapshot');return;}
  if(a==='add-route'){
   remember();const role=['routine','research','audit'].find(r=>!draft.routes.some(x=>x.role===r));
   if(!role)throw Error('All roles are already configured.');
   draft.routes.push({role,provider:'codex_exec',model:'',effort:'medium'});dirty=true;render();return;
  }
  if(a==='remove-route'){
   if(document.querySelectorAll('.route-row').length<=1)throw Error('At least one route is required.');
   b.closest('.route-row').remove();remember();dirty=true;return;
  }
  if(a==='export'){
   const {c,errors}=readDraft($('#config-form'));showErrors(errors);if(errors.length)return;
   validateConfig(c);const url=URL.createObjectURL(new Blob([JSON.stringify(c,null,2)],{type:'application/json'}));
   const link=document.createElement('a');link.href=url;link.download='optimizer-config.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return;
  }
  if(a.startsWith('runtime-')){
   if(mode!=='runtime'||!token)throw Error('Connect a local runtime first.');
   await request(endpoint+'/'+a.slice(8),{method:'POST',headers:headers()});
   await operations.refresh();
   if(['runtime-start','runtime-resume'].includes(a)){location.hash='live-operations';}
   await refresh();remember();render();announce('Runtime action accepted.');return;
  }
 }catch(err){announce(err.message,true);}
});
document.addEventListener('submit',async e=>{
 e.preventDefault();
 try{
  if(e.target.id==='config-form'){
   const {c,errors}=readDraft(e.target);
   for(const r of c.routes)if(!providerAllowed(r.provider,capabilities))errors.push(['provider','Select an available provider.']);
   showErrors(errors);if(errors.length)return;
   validateConfig(c);
   if(mode==='runtime'&&!error){
    if(!['paused','complete','failed'].includes(data?.runtime?.state))throw Error('Pause and wait for workers to drain before applying settings.');
    await request(endpoint+'/config',{method:'PUT',headers:{...headers(),'Content-Type':'application/json'},body:JSON.stringify(c)});
    persist(c);render();announce('Configuration applied to runtime.');await refresh();
   }else{persist(c);render();announce('Draft saved in this browser.');}
  }
 }catch(err){announce(err.message,true);}
});
document.addEventListener('input',e=>{
 if(e.target.closest('#config-form')){dirty=true;const el=$('#draft-status');if(el)el.textContent='Unsaved changes';}
});
document.addEventListener('change',async e=>{
 if(e.target.id==='exp-filter'||e.target.id==='exp-sort'){
  filter=$('#exp-filter').value;sort=$('#exp-sort').value;const id=e.target.id;render();$('#'+id)?.focus();return;
 }
 if(e.target.id==='import'&&e.target.files[0]){
  try{
   const file=e.target.files[0];if(file.size>65536)throw Error('Configuration file too large.');
   const c=validateConfig(JSON.parse(await file.text()));draft=structuredClone(c);dirty=true;render();announce('Configuration imported into draft.');
  }catch(err){announce(err.message,true);}
 }
});
window.addEventListener('hashchange',()=>{remember();view=resolve();render();$('#main').focus({preventScroll:true});});
render();refresh();
if(local)connectLocal();

setInterval(()=>{const n=$('#op-nav-count');if(n)n.textContent=local&&connection==='connected'?String(operations.activeCount()):'';},1000);
