import {isLocalDashboard, createLocalConnection} from './connection.js';
import {decodeSnapshot} from './wire.js';
import {validateTelemetry, connectionState, defaultConfig, validateConfig} from './telemetry.js';
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const views = [['Overview','◫'],['Intelligence','⌁'],['Agents','♙'],['Experiments','▤'],['Resources','▥'],['Configuration','⚙']];
let data=null, source='snapshot', endpoint='', token='', error='', timer, busy=false;
let config=defaultConfig(), capabilities=null;
const localHost = isLocalDashboard(location);
const localConnection = createLocalConnection(location);
let connection=localHost?'connecting':'public', reconnectTimer;
const session=()=>localConnection.session();
async function connectLocal() {
 if(!localHost || connection==='disconnected') return;
 try {
  await session();
  endpoint='/api'; token='cookie';
  capabilities=await (await request('/api/capabilities')).json();
  const remoteConfig=validateConfig(await (await request('/api/config')).json());
  save(remoteConfig); connection='connected'; source='runtime'; error='';
  render(); await refresh();
 } catch(e) {
  token=''; endpoint=''; capabilities=null; clearTimeout(timer);
  connection=e.message==='Authorization required'?'authorization required':'reconnecting';
  error=connection==='reconnecting'?'Runtime stopped or unreachable. Reconnecting…':'Open the desktop shortcut to authorize this browser.';
  render(); clearTimeout(reconnectTimer);
  if(connection==='reconnecting') reconnectTimer=setTimeout(connectLocal,5000);
 }
}
try { const stored=localStorage.getItem('ko-config-v1'); if(stored) config=validateConfig(JSON.parse(stored)); } catch {}
let view=views.find(([v])=>v.toLowerCase()===location.hash.slice(1))?.[0] ?? 'Overview';
const fmt = n => n == null ? '—' : Number(n).toLocaleString(undefined,{maximumFractionDigits:4});
const when = t => t ? new Date(t).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}) : '—';
const badge = (s) => '<span class="tag '+(['running','accepted','healthy','live','complete'].includes(s)?'good':['failed','rejected','offline'].includes(s)?'bad':['queued','degraded','stale','fixture'].includes(s)?'warn':'neutral')+'">'+esc(s)+'</span>';
const empty = (msg='No telemetry available.') => '<div class="empty">'+esc(msg)+'</div>';
const panel = (title,sub,body,extra='') => '<section class="panel '+extra+'"><div class="panel-head"><div><h2>'+esc(title)+'</h2><p>'+esc(sub)+'</p></div></div>'+body+'</section>';
const heading = (title,sub) => '<div class="page-head"><div class="eyebrow"><span class="eyeline"></span> CONTROL CENTER</div><h1>'+esc(title)+'</h1><p>'+esc(sub)+'</p></div>';
const metric = (label,value,detail,icon) => '<div class="metric"><div class="metric-top"><span>'+esc(label)+'</span><i>'+icon+'</i></div><strong>'+esc(value)+'</strong><small>'+esc(detail)+'</small></div>';
function table(headers, rows) {
 return rows.length ? '<div class="table-wrap"><table><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>' : empty();
}
function chart(points) {
 if(!points.length) return empty('No leaderboard observations.');
 const p=[...points].sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)).slice(-100);
 const vals=p.map(x=>x.score), min=Math.min(...vals), max=Math.max(...vals), pad=(max-min)*.15 || .01, lo=min-pad, hi=max+pad;
 const x=i=>58+(p.length===1?.5:i/(p.length-1))*590, y=v=>190-(v-lo)/(hi-lo)*160;
 const line=p.map((v,i)=>x(i)+','+y(v.score)).join(' ');
 const grid=Array.from({length:5},(_,i)=>{let yy=30+i*40;return '<line x1="58" x2="648" y1="'+yy+'" y2="'+yy+'" stroke="#2b3447" stroke-dasharray="3 5"/><text x="48" y="'+(yy+4)+'" text-anchor="end">'+(hi-(hi-lo)*i/4).toFixed(3)+'</text>';}).join('');
 return '<div class="chart"><svg viewBox="0 0 680 226" role="img" aria-label="Leaderboard score over time"><defs><linearGradient id="fade" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#6c7dff" stop-opacity=".3"/><stop offset="1" stop-color="#6c7dff" stop-opacity="0"/></linearGradient></defs>'+grid+
 (p.length>1?'<polygon points="'+x(0)+',190 '+line+' '+x(p.length-1)+',190" fill="url(#fade)"/>':'')+
 '<polyline points="'+line+'" fill="none" stroke="#8290ff" stroke-width="3" stroke-linejoin="round"/>'+
 p.map((v,i)=>'<circle cx="'+x(i)+'" cy="'+y(v.score)+'" r="3.5" fill="#a2adff"><title>'+esc(when(v.at)+' · '+fmt(v.score))+'</title></circle>').join('')+
 '<text x="58" y="215">'+esc(new Date(p[0].at).toLocaleDateString())+'</text><text x="648" y="215" text-anchor="end">'+esc(new Date(p.at(-1).at).toLocaleDateString())+'</text></svg><div class="legend"><span></span> Leaderboard score</div></div>';
}
function budgetBar() {
 if(!data) return empty();
 const b=data.budget;
 if(!b) return '<div class="budget"><p>Launches observed · '+esc(fmt(data.usage?.reduce((n,u)=>n+(u.launches??0),0)))+'</p><p>Launch limit · '+esc(fmt(data.resources.maxLaunches))+'</p><p>Run time limit · '+esc(fmt(data.resources.runBudgetMinutes))+' min</p><small>Provider cost is unmeasured.</small></div>';
 const pct=b.limit ? b.spent/b.limit*100 : 0;
 return '<div class="budget"><div class="budget-amount"><strong>'+esc(fmt(b.spent))+' '+esc(b.currency)+'</strong><span> / '+esc(fmt(b.limit))+'</span></div><div class="track"><div style="width:'+Math.min(100,pct)+'%"></div></div><small>'+(b.limit?fmt(pct)+'% of budget used':'No budget allocated')+'</small></div>';
}
function agentsTable() {
 return table(['Agent','Role','State','Provider / model','Effort'],(data?.agents??[]).map(a=>[esc(a.id),esc(a.role),badge(a.state),esc(a.provider+' / '+a.model),esc(a.effort)]));
}
function expTable() {
 return table(['Experiment','Method','Outcome','Score','Delta'],(data?.experiments??[]).map(e=>[esc(e.id),esc(e.method),badge(e.state),esc(fmt(e.score)),esc(e.delta==null?'—':(e.delta>0?'+':'')+fmt(e.delta))]));
}
function signals() {
 if(data?.coverage) return table(['Source','Observed records','Acquisition status','Last refresh'],
   [['Notebooks',data.coverage.notebooks],['Discussions',data.coverage.discussions]].map(([k,n])=>[esc(k),esc(fmt(n)),badge(data.coverage.status),esc(when(data.coverage.observed_at_utc))]));
 return table(['Signal','Category','Observed'],(data?.intelligence??[]).map(s=>[esc(s.title),badge(s.category),esc(when(s.observedAt))]));
}
function banner() {
 if(source==='fixture') return '<div class="notice warn-notice">Fixture mode · All displayed values are synthetic examples.</div>';
 if(error) return '<div class="notice error-notice">'+esc(error)+'</div>';
 if(!data) return '<div class="notice">No published telemetry yet. <button data-action="fixture">Explore fixture</button> <button data-go="Configuration">Configure connection</button></div>';
 if(connectionState(data)==='stale') return '<div class="notice warn-notice">Snapshot is stale. Last generated '+esc(when(data.generatedAt))+'.</div>';
 return '';
}
function overview() {
 const d=data, r=d?.resources;
 return heading('Overview','Competition performance and optimizer activity at a glance.')+banner()+
 '<div class="metrics">'+metric('Incumbent score',fmt(d?.incumbent.score),d?.incumbent.name??'No incumbent','↗')+
 metric('Leaderboard rank',d?.incumbent.rank==null?'—':'#'+fmt(d.incumbent.rank),'Incumbent position','◈')+
 metric('Active workers',r? r.activeWorkers+' / '+(r.maxWorkers||'—'):'—','Worker capacity','▥')+
 metric('System health',d?.health.state??'—',d?.health.message??'Awaiting telemetry','◉')+'</div>'+
 '<div class="grid">'+panel('Leaderboard evolution',d?.competition??'Competition score history',d?chart(d.leaderboard):empty('Connect a telemetry source to see score history.'),'wide')+
 panel('Budget usage','Reported spend and limit',budgetBar())+'</div>'+
 panel('Recent experiments','Latest evaluated candidates',expTable())+
 '<div class="grid">'+panel('Agent activity','Current worker states',agentsTable(),'wide')+panel('Intelligence','Latest observed signals',signals())+'</div>';
}
function resources() {
 const r=data?.resources;
 return heading('Resources','Capacity, consumption and spending limits.')+banner()+
 '<div class="metrics">'+metric('Active workers',r? r.activeWorkers+' / '+(r.maxWorkers||'—'):'—','Reported concurrency','▥')+
 metric('CPU cores',fmt(r?.cpuCores),'Reported capacity','◉')+
 metric('GPUs',fmt(r?.gpuCount),'Reported capacity','▤')+'</div>'+
 '<div class="grid">'+panel('Budget usage','Reported spend and limit',budgetBar())+panel('System health','Runtime status',data?'<div class="budget">'+badge(data.health.state)+'<p>'+esc(data.health.message)+'</p></div>':empty())+'</div>';
}
const select = (name,values,current) => '<select name="'+name+'">'+values.map(v=>'<option '+(v===current?'selected':'')+' value="'+esc(v)+'">'+esc(v)+'</option>').join('')+'</select>';
function routeRow(r) {
 const providers=['codex_exec','codex_api','chatgpt','textgenhub'];
 const options=providers.map(p=>{
   const disabled=['chatgpt','textgenhub'].includes(p)||(p==='codex_api'&&!capabilities?.providers?.codex_api);
   return '<option '+(p===r.provider?'selected':'')+(disabled?' disabled':'')+' value="'+p+'">'+p+(disabled?' (unavailable)':'')+'</option>';
 }).join('');
 return '<div class="route-row"><label>Role'+select('role',['routine','research','audit'],r.role)+'</label><label>Provider<select name="provider">'+options+'</select></label><label>Model<input name="model" maxlength="128" required value="'+esc(r.model)+'"></label><label>Effort'+select('effort',['low','medium','high','xhigh','max','ultra'],r.effort)+'</label><button type="button" data-action="remove-route">Remove</button></div>';
}
function configuration() {
 return heading('Configuration','Configure the local coordinator and its provider routes.')+
 '<section class="panel"><div class="panel-head"><div><h2>Runtime configuration</h2><p>Pause and drain workers before applying settings. Routes apply to dispatch mode. Worker seconds and remote slots apply to continuous mode.</p></div></div>'+
 '<form id="config-form" class="form"><div class="fields">'+
 [['concurrency','Concurrency',config.concurrency,1,64],['poll','Poll seconds',config.pollSeconds,5,30],
 ['launches','Experiment / launch limit',config.maxLaunches,1,100000],['seconds','Worker seconds (continuous)',config.workerSeconds,1,1000000000],
 ['remote','Remote slots (continuous)',config.remoteSlots,1,64]].map(([n,l,v,min,max])=>'<label>'+l+'<input name="'+n+'" type="number" min="'+min+'" max="'+max+'" required value="'+v+'"></label>').join('')+
 '</div><h3>Provider routing</h3><div id="routes">'+config.routes.map(routeRow).join('')+'</div>'+
 '<div class="buttons"><button type="button" data-action="add-route">Add route</button><button class="primary" type="submit">Save settings</button><button type="button" data-action="export">Export JSON</button><label class="file-button">Import JSON<input id="import" type="file" accept=".json,application/json"></label>'+(localHost?'<button type="button" data-action="apply">Apply to runtime</button>':'')+'</div></form></section>'+
 '<section class="panel"><div class="panel-head"><div><h2>Local runtime</h2><p>'+esc(localHost?connection:'Public read-only dashboard')+'</p></div></div>'+
 (localHost && token?'<div class="form"><p>Runtime: '+esc(data?.runtime?.state??'connecting')+' · '+esc(capabilities?.mode??'unknown')+'</p><div class="buttons">'+
 ['start','pause','resume'].map(a=>'<button data-action="runtime-'+a+'">'+a[0].toUpperCase()+a.slice(1)+'</button>').join('')+
 '<button data-action="disconnect">Disconnect</button><button data-action="revoke">Revoke browser trust</button>'+
 '<button data-action="autostart">'+(capabilities?.autostart?'Disable':'Enable')+' login startup</button></div></div>':
 '<div class="form"><p>Open the Kaggle Optimizer desktop shortcut to access local controls.</p>'+
 '<div class="buttons">'+(localHost?'<button data-action="reconnect">Reconnect runtime</button>':'')+'<button data-action="snapshot">Public snapshot</button><button data-action="fixture">Explore fixture</button></div></div>')+'</section>';
}
function render() {
 $('#nav').innerHTML=views.map(([v,i])=>'<a href="#'+v.toLowerCase()+'" '+(view===v?'aria-current="page"':'')+'><span aria-hidden="true">'+i+'</span>'+v+'</a>').join('');
 $('#crumb').textContent=view;
 const state=connectionState(data);
 const display=localHost && source==='runtime' ? (connection==='connected'?'live':'disconnected') : error && state!=='fixture'?'disconnected':state;
 $('#status').className='pill '+display; $('#status').textContent=localHost && connection!=='connected' ? connection[0].toUpperCase()+connection.slice(1) : display==='live'?(source==='runtime'?'● Connected':'● Recent snapshot'): '● '+display[0].toUpperCase()+display.slice(1);
 const pages={Overview:overview,Intelligence:()=>heading(view,'Observed competition signals and source refreshes.')+banner()+panel('Signal feed','Sanitized public observations',signals()),
 Agents:()=>heading(view,'Worker activity and provider routing.')+banner()+panel('Workers','Reported agent states',agentsTable())+panel('Configured routes','Dispatcher routing',table(['Role','Provider','Model','Effort'],(data?.routing??[]).map(r=>[esc(r.role),esc(r.provider),esc(r.model??'Withheld'),esc(r.effort??'Unknown')]))),
 Experiments:()=>heading(view,'Candidate outcomes and comparison with the incumbent.')+banner()+panel('Experiment registry','Sanitized evaluation results',expTable()),
 Resources:resources,Configuration:configuration};
 $('#main').innerHTML=pages[view]();
}
function schedule(){clearTimeout(timer); if(source!=='fixture' && !(localHost && connection==='disconnected')) timer=setTimeout(()=>refresh(),config.pollSeconds*1000);}
async function request(url,opts={}) {
 opts=await localConnection.prepare(url,opts);
 const res=await fetch(url,{...opts,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
 if(!res.ok) throw new Error('HTTP '+res.status);
 return res;
}
async function refresh() {
 if(busy) return;
 busy=true;
 const mode=source, base=endpoint, auth=token;
 try {
  const url=mode==='fixture'?'./data/fixture.json':mode==='runtime'?base+'/telemetry':'./data/telemetry.json';
  const raw=await (await request(url,mode==='runtime'?{headers:{}}:{})).json();
  const next=raw===null && mode==='snapshot'?null:raw?.schema_version?decodeSnapshot(raw):validateTelemetry(raw);
  if(mode==='fixture' && next?.kind!=='fixture') throw new Error('Invalid fixture');
  if(mode==='snapshot' && next?.kind==='fixture') throw new Error('Fixture received from live source');
  if(mode===source && base===endpoint){data=next;error='';}
 } catch(e) {if(mode===source && base===endpoint){if(mode==='runtime' && localHost) {
   connection='reconnecting'; error='Runtime stopped or unreachable. Reconnecting…';
   clearTimeout(reconnectTimer); reconnectTimer=setTimeout(connectLocal,5000);
  } else {data=null;error='Telemetry unavailable or invalid. Check the published snapshot.';}}}
 finally {busy=false; if(mode!==source || base!==endpoint){refresh();} else {if(view!=='Configuration') render(); else updateStatus(); schedule();}}
}
function updateStatus() {
 if(localHost) {
  $('#status').className='pill '+(connection==='connected'?'live':'disconnected');
  $('#status').textContent=connection==='connected'?'● Connected':connection[0].toUpperCase()+connection.slice(1);return;
 }
 const state=error?'disconnected':connectionState(data);
 $('#status').className='pill '+state;$('#status').textContent='● '+(state==='live'?'Live snapshot':state[0].toUpperCase()+state.slice(1));
}
function switchSource(mode) {source=mode;data=null;error='';if(mode!=='runtime'){endpoint='';token='';capabilities=null;} render(); refresh();}
function readForm() {
 const f=new FormData($('#config-form'));
 const routes=[...document.querySelectorAll('.route-row')].map(row=>Object.fromEntries([...row.querySelectorAll('input,select')].map(i=>[i.name,i.value.trim()])));
 return validateConfig({schemaVersion:'1.0.0',concurrency:Number(f.get('concurrency')),pollSeconds:Number(f.get('poll')),maxLaunches:Number(f.get('launches')),workerSeconds:Number(f.get('seconds')),remoteSlots:Number(f.get('remote')),routes});
}
function save(c) {config=validateConfig(c);try{localStorage.setItem('ko-config-v1',JSON.stringify(config));}catch{} schedule();}
function message(s,bad=false) {
 let n=$('#feedback'); if(!n){n=document.createElement('div');n.id='feedback';n.setAttribute('role','status');$('#main').prepend(n);}
 n.className='notice '+(bad?'error-notice':'');n.textContent=s;
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.go){location.hash=b.dataset.go.toLowerCase();return;}
 if(b.id==='refresh'){refresh();return;}
 const a=b.dataset.action;if(!a)return;
 try {
 if(a==='reconnect') {connection='connecting';await connectLocal();return;}
 if(['disconnect','revoke','autostart'].includes(a)) {
  if(!localHost || !token) throw Error('Local connection required.');
  if(a==='revoke' && !confirm('Revoke trust for this browser?')) return;
  await request('/api/'+a,{method:'POST',body:JSON.stringify(a==='autostart'?{enabled:!capabilities.autostart}:{})});
  if(a==='autostart') {capabilities=await (await request('/api/capabilities')).json();render();message('Login startup updated.');}
  else {clearTimeout(timer);clearTimeout(reconnectTimer);connection='disconnected';token='';endpoint='';data=null;source='snapshot';error='';render();}
 }
 if(a==='fixture') switchSource('fixture');
 if(a==='snapshot') switchSource('snapshot');
 if(a==='add-route'){
  const used=[...document.querySelectorAll('.route-row select[name="role"]')].map(x=>x.value);
  const role=['routine','research','audit'].find(x=>!used.includes(x));
  if(!role) throw new Error('All roles already configured.');
  $('#routes').insertAdjacentHTML('beforeend',routeRow({role,provider:'codex_exec',model:'configured-model',effort:'medium'}));
 }
 if(a==='remove-route'){if(document.querySelectorAll('.route-row').length<=1) throw new Error('At least one route is required.');b.closest('.route-row').remove();}
 if(a==='export'){
  const c=readForm(), url=URL.createObjectURL(new Blob([JSON.stringify(c,null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='optimizer-config.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 if(a.startsWith('runtime-')){
  if(!token || source!=='runtime') throw Error('Connect a local runtime first.');
  await request(endpoint+'/'+a.slice(8),{method:'POST',headers:{}});
  await refresh();render();message('Runtime action accepted.');
 }
 if(a==='apply'){
  if(source!=='runtime'||!token) throw new Error('Connect a local runtime first.');
  const c=readForm();await request(endpoint+'/config',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(c)});
  save(c);message('Runtime accepted configuration.');refresh();
 }
 } catch(err){message(err.message,true);}
});
document.addEventListener('submit',async e=>{
 e.preventDefault();
 try {
  if(e.target.id==='config-form'){save(readForm());message('Settings saved in this browser.');}

 } catch(err){message(err.message,true);}
});
document.addEventListener('change',async e=>{
 if(e.target.id!=='import'||!e.target.files[0])return;
 try {
  const file=e.target.files[0];if(file.size>65536)throw new Error('Configuration file too large.');
  save(validateConfig(JSON.parse(await file.text())));render();message('Configuration imported and saved.');
 }catch(err){message(err.message,true);}
});
window.addEventListener('hashchange',()=>{view=views.find(([v])=>v.toLowerCase()===location.hash.slice(1))?.[0]??'Overview';render();});
render();refresh();
if(localHost) connectLocal();
