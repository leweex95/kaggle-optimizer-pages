import {esc,label,heading,panel,empty,badge} from './ui.js';
const roles=['routine','research','audit'];
const providers=['codex_exec','codex_api','chatgpt','textgenhub'];
const efforts=['low','medium','high','xhigh','max','ultra'];
export const providerAllowed=(p,caps)=>p==='codex_exec' ? caps?.providers?.[p]!==false : p==='codex_api' && caps?.providers?.[p]===true;
const option=(v,selected,txt=label(v),disabled=false)=>'<option value="'+esc(v)+'" '+(v===selected?'selected ':'')+(disabled?'disabled':'')+'>'+esc(txt)+'</option>';
const tip=t=>'<span class="tip" tabindex="0" aria-label="'+esc(t)+'" data-tip="'+esc(t)+'">?</span>';
function field(n,title,value,min,max,hint){
 return '<label class="field"><span>'+esc(title)+' '+tip(hint)+'</span><input type="number" name="'+n+'" min="'+min+'" max="'+max+'" required value="'+esc(value)+'"><small>'+min.toLocaleString()+'–'+max.toLocaleString()+'</small></label>';
}
export function routeRow(r,caps){
 return '<div class="route-row"><label class="field"><span>Role</span><select name="role">'+roles.map(v=>option(v,r.role)).join('')+'</select></label>'+
 '<label class="field"><span>Provider</span><select name="provider">'+providers.map(v=>option(v,r.provider,label(v)+(providerAllowed(v,caps)?'':' · unavailable'),!providerAllowed(v,caps))).join('')+'</select></label>'+
 '<label class="field"><span>Model ID '+tip('Enter a model identifier supported by your provider. The runtime verifies entitlement.')+'</span><input name="model" required maxlength="128" value="'+esc(r.model)+'" placeholder="Provider model ID"></label>'+
 '<label class="field"><span>Effort</span><select name="effort">'+efforts.map(v=>option(v,r.effort)).join('')+'</select></label>'+
 '<button type="button" class="subtle" data-action="remove-route" aria-label="Remove route">Remove</button></div>';
}
export function configuration(s){
 const c=s.draft, connected=s.mode==='runtime'&&!s.error;
 return heading('Configuration','Connect a runtime and manage execution settings.')+
 panel('Local runtime','Authenticated loopback connection',
 '<div class="runtime-summary"><div>'+badge(connected?'running':'offline')+' <b>'+esc(connected?'Connected':'Disconnected')+'</b><p>'+esc(connected?'Runtime state · '+(s.data?.runtime?.state??'Not reported'):'Use the URL and session token printed by the runtime.')+'</p></div>'+
 (connected?'<div class="actions">'+['start','pause','resume'].map(a=>'<button data-action="runtime-'+a+'">'+label(a)+'</button>').join('')+'<button data-action="snapshot">Disconnect</button></div>':'')+'</div>'+
 (!connected?'<form id="connect-form" class="form"><div class="fields"><label class="field"><span>Runtime URL</span><input name="endpoint" type="url" required placeholder="http://127.0.0.1:8765"></label>'+
 '<label class="field"><span>Session token '+tip('Kept in page memory only. Use the token printed by your local runtime.')+'</span><input name="token" type="password" autocomplete="off" required></label></div><div class="actions"><button class="primary" type="submit">Connect runtime</button></div></form>':'') )+
 panel('Execution settings',connected?'Changes require a paused, drained runtime.':'Local draft · Connect a runtime to apply these settings.',
 '<form id="config-form" class="form" novalidate><h3>Limits</h3><div class="fields">'+
 field('concurrency','Concurrent workers',c.concurrency,1,64,'Maximum simultaneous workers.')+
 field('pollSeconds','Scientific poll interval (seconds)',c.pollSeconds,5,30,'Runtime intelligence polling interval. Dashboard refresh is independent.')+
 field('maxLaunches','Maximum launches',c.maxLaunches,1,100000,'Maximum launches per bounded run.')+
 field('workerSeconds','Worker timeout (seconds)',c.workerSeconds,1,1000000000,'Continuous mode worker timeout.')+
 field('remoteSlots','Remote slots',c.remoteSlots,1,64,'Concurrent remote jobs in continuous mode.')+'</div>'+
 '<h3>Provider routes</h3><p class="form-hint">Routes apply to dispatcher mode. Model availability is verified by the runtime.</p>'+
 '<div id="routes">'+c.routes.map(r=>routeRow(r,s.capabilities)).join('')+'</div>'+
 '<div class="actions"><button type="button" data-action="add-route">Add route</button></div>'+
 '<div id="form-errors" role="alert"></div><div class="form-footer"><span id="draft-status">Draft settings</span><div class="actions"><button type="button" data-action="export">Export JSON</button>'+
 '<label class="button file-button">Import JSON<input id="import" type="file" accept=".json,application/json"></label>'+
 '<button class="primary" type="submit">'+(connected?'Apply to runtime':'Save local draft')+'</button></div></div></form>')+
 '<div class="actions"><button data-action="snapshot">Use public snapshot</button><button data-action="demo">Explore demo</button></div>';
}
export function readDraft(form){
 const f=new FormData(form), errors=[];
 const ranges={concurrency:[1,64],pollSeconds:[5,30],maxLaunches:[1,100000],workerSeconds:[1,1000000000],remoteSlots:[1,64]};
 const c={schemaVersion:'1.0.0'};
 for(const [k,[lo,hi]] of Object.entries(ranges)){const raw=f.get(k),n=Number(raw);c[k]=n;if(!raw||!Number.isSafeInteger(n)||n<lo||n>hi)errors.push([k,'Enter a whole number from '+lo+' to '+hi+'.']);}
 c.routes=[...form.querySelectorAll('.route-row')].map(row=>Object.fromEntries([...row.querySelectorAll('input,select')].map(i=>[i.name,i.value.trim()])));
 const used=new Set();
 c.routes.forEach((r,i)=>{
  if(used.has(r.role))errors.push(['role','Each role may appear only once.']);used.add(r.role);
  if(!/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/.test(r.model)||/^(sk-|ghp_|github_pat_)/i.test(r.model))errors.push(['model','Enter a valid model identifier in route '+(i+1)+'.']);
 });
 if(!used.has('routine'))errors.push(['role','A routine route is required.']);
 return {c,errors};
}
export function showErrors(errors){
 document.querySelectorAll('#config-form [aria-invalid]').forEach(n=>n.removeAttribute('aria-invalid'));
 for(const [name] of errors)document.querySelectorAll('#config-form [name="'+name+'"]').forEach(n=>n.setAttribute('aria-invalid','true'));
 const el=document.querySelector('#form-errors');if(el)el.innerHTML=errors.length?'<ul>'+errors.map(([,m])=>'<li>'+esc(m)+'</li>').join('')+'</ul>':'';
}
