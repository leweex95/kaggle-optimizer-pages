import {esc,label,heading,panel,badge} from './ui.js';
const providers=['codex_exec','codex_api','deepseek','textgenhub','chatgpt'];
const names={codex_exec:'Codex CLI',codex_api:'Codex API',deepseek:'DeepSeek API',textgenhub:'TextGenHub ChatGPT',chatgpt:'ChatGPT standalone'};
const fallback={codex_exec:['low','medium','high','xhigh'],codex_api:['low','medium','high','xhigh'],
 deepseek:['low','high','max'],textgenhub:['low','medium','high','xhigh','max','ultra']};
export const providerAllowed=(p,caps)=>p!=='chatgpt' && (caps?.providers?.[p] ?? (p==='codex_exec'));
const opt=(v,s,t=v,disabled=false)=>'<option value="'+esc(v)+'" '+(v===s?'selected ':'')+(disabled?'disabled':'')+'>'+esc(t)+'</option>';
const input=(name,value,extra='')=>'<input name="'+name+'" value="'+esc(value??'')+'" '+extra+'>';
const field=(title,body)=>'<label class="field"><span>'+esc(title)+'</span>'+body+'</label>';
const num=(name,title,value,min,max)=>field(title,input(name,value,'type="number" min="'+min+'" max="'+max+'" required'));
export function routeRow(r,caps,contract){
 const efforts=contract?.providers?.[r.provider]?.efforts??fallback[r.provider]??[];
 return '<section class="agent-editor route-row"><div class="agent-editor-head"><label><input type="checkbox" name="enabled" '+(r.enabled!==false?'checked':'')+'> Enabled</label>'+
 '<button type="button" class="subtle" data-action="remove-route">Remove</button></div><div class="fields">'+
 field('Route key',input('role',r.role,'required pattern="[A-Za-z0-9_-]{1,80}"'))+
 field('Agent identity',input('agent_id',r.agent_id??r.role,'required pattern="[A-Za-z0-9_-]{1,80}"'))+
 field('Provider','<select name="provider">'+providers.map(p=>opt(p,r.provider,names[p]+(providerAllowed(p,caps)?'':' · unavailable'),!providerAllowed(p,caps))).join('')+'</select>')+
 field('Model',input('model',r.model,'required maxlength="128" list="models-'+esc(r.role)+'"')+'<datalist id="models-'+esc(r.role)+'">'+
 (contract?.providers?.[r.provider]?.models??[]).map(m=>opt(m,'')).join('')+'</datalist>')+
 field('Reasoning effort','<select name="effort">'+efforts.map(e=>opt(e,r.effort)).join('')+'</select>')+'</div>'+
 field('System prompt','<textarea name="system_prompt" maxlength="16000" rows="3" placeholder="Additional instructions for this agent">'+esc(r.system_prompt??'')+'</textarea>')+'</section>';
}
export function priceRow(key='',price={}){
 const [provider,...rest]=key.split(':');
 return '<div class="price-row"><div class="fields">'+field('Paid provider','<select name="price_provider">'+['codex_api','deepseek'].map(p=>opt(p,provider,names[p])).join('')+'</select>')+
 field('Model ID',input('price_model',rest.join(':'),'required'))+
 num('price_input','Input rate (micro-USD / million tokens)',price.input??"",1,Number.MAX_SAFE_INTEGER)+
 num('price_output','Output rate (micro-USD / million tokens)',price.output??"",1,Number.MAX_SAFE_INTEGER)+
 num('price_budget','Provider budget (micro-USD)',price.budget??"",1,Number.MAX_SAFE_INTEGER)+'</div><button type="button" data-action="remove-price">Remove price</button></div>';
}
function paidEditor(c,contract){
 const policy=c.studio?.paid;
 const prices=policy?.prices??contract?.scientificLimits?.prices??{};
 const authorized=policy?.authorizedProviders??(contract?.paidAuthorized?[...new Set(Object.keys(prices).map(k=>k.split(':')[0]))]:[]);
 return '<h3>Paid API authorization</h3><p class="form-hint">Enter verified current rates and a cumulative provider budget. Authorization permits paid calls after the runtime starts. Existing spending remains in the ledger.</p>'+
 ['codex_api','deepseek'].map(p=>'<label class="paid-check"><input type="checkbox" name="paid_authorized" value="'+p+'" '+(authorized.includes(p)?'checked':'')+'> Authorize '+names[p]+'</label>').join('')+
 '<div id="prices">'+Object.entries(prices).map(([k,v])=>priceRow(k,v)).join('')+'</div><button type="button" data-action="add-price">Add model pricing</button>';
}
export function configuration(s){
 const c=s.draft, connected=s.local&&s.mode==='runtime'&&s.connection==='connected', contract=s.contract;
 const limits=c.studio?.limits??{}, assignments=c.studio?.assignments??{}, presets=c.studio?.presets??[];
 const ceilings=contract?.limitCeilings??{max_input_tokens:32000,max_output_tokens:4096,timeout_seconds:300,retries:1};
 return heading('Configuration','Configure the scientific swarm and local runtime.')+
 panel('Local runtime','Authenticated loopback connection','<div class="runtime-summary"><div>'+badge(connected?'running':'offline')+' <b>'+esc(connected?'Connected':s.local?s.connection:'Public read-only')+'</b><p id="runtime-state">'+esc(connected?'Runtime state · '+(s.data?.runtime?.state??'Not reported'):'Open the desktop shortcut for authenticated controls.')+'</p></div>'+
 (connected?'<div class="actions">'+['start','pause','resume'].map(a=>'<button data-action="runtime-'+a+'">'+label(a)+'</button>').join('')+
 '<button data-action="disconnect">Disconnect</button><button data-action="revoke">Revoke trust</button><button data-action="autostart">'+(s.capabilities?.autostart?'Disable':'Enable')+' login startup</button></div>':s.local?'<button data-action="reconnect">Reconnect</button>':'')+'</div>')+
 (connected?panel('Provider access','Credentials are stored in the operating system vault.',
 providers.map(p=>'<div class="provider-access"><div><b>'+names[p]+'</b><p>'+esc(p==='chatgpt'?'Unsupported':s.providerStatus?.[p]??(contract?.availability?.[p]?.installed===false?'Not installed':!providerAllowed(p,s.capabilities)?'Paid access disabled':'Authentication unverified'))+'</p></div>'+
 (contract?.credentialProviders?.includes(p)?'<div class="actions"><button data-action="credential-set" data-provider="'+p+'">Set / replace</button><button data-action="credential-test" data-provider="'+p+'">Test</button><button data-action="credential-delete" data-provider="'+p+'">Delete</button></div>':'')+'</div>').join('')):'')+
 panel('Swarm Studio',connected?'Pause and drain before applying changes.':'Draft workspace · Connect locally to apply settings.',
 '<form id="config-form" class="form" novalidate><h3>Execution limits</h3><div class="fields">'+
 num('concurrency','Concurrent workers',c.concurrency,1,64)+num('pollSeconds','Scientific poll interval (seconds)',c.pollSeconds,5,30)+
 num('maxLaunches','Maximum launches',c.maxLaunches,1,100000)+num('workerSeconds','Worker timeout (seconds)',c.workerSeconds,1,1000000000)+num('remoteSlots','Remote slots',c.remoteSlots,1,64)+'</div>'+
 '<h3>Scientific limits</h3><div class="fields">'+Object.entries(ceilings).map(([k,max])=>num('limit_'+k,({max_input_tokens:'Input token limit',max_output_tokens:'Output token limit',timeout_seconds:'Request timeout (seconds)',retries:'Retries'})[k]??k,limits[k]??max,k==='retries'?0:1,max)).join('')+
 '</div>'+
 (connected?paidEditor(c,contract):'')+
 '<h3>Agents</h3><p class="form-hint">Each enabled agent can be assigned to scientific roles. Route keys and agent identities must be unique.</p><div id="routes">'+c.routes.map(r=>routeRow(r,connected?{...s.capabilities,providers:{...s.capabilities?.providers,codex_api:true,deepseek:true}}:s.capabilities,contract)).join('')+'</div>'+
 '<button type="button" data-action="add-route">Add agent</button>'+
 '<h3>Role assignments</h3><p class="form-hint">Use the role names in the trusted task manifest. Unassigned roles use the matching route key.</p><div id="assignments">'+
 Object.entries(assignments).map(([role,agent])=>assignmentRow(role,agent,c.routes)).join('')+'</div><button type="button" data-action="add-assignment">Assign role</button>'+
 '<h3>Presets</h3><div class="actions"><select id="preset-select" aria-label="Swarm preset">'+opt('','','Select preset')+presets.map(p=>opt(p.name,'')).join('')+'</select><button type="button" data-action="load-preset">Load</button><button type="button" data-action="delete-preset">Delete</button><button type="button" data-action="save-preset">Save current as preset</button></div>'+
 '<div id="form-errors" role="alert"></div><div class="form-footer"><span id="draft-status">Draft settings</span><button class="primary" type="submit">'+(connected?'Apply to runtime':'Save draft')+'</button></div></form>')+
 '<div class="actions"><button data-action="snapshot">Use public snapshot</button><button data-action="demo">Explore demo</button></div>';
}
export function assignmentRow(role,agent,routes){
 return '<div class="assignment-row">'+field('Scientific role',input('slot',role,'required pattern="[A-Za-z0-9_-]{1,80}"'))+
 field('Assigned agent','<select name="assigned">'+opt('','','Select agent')+routes.filter(r=>r.enabled!==false).map(r=>opt(r.role,agent)).join('')+'</select>')+
 '<button type="button" data-action="remove-assignment">Remove</button></div>';
}
export function readDraft(form,previous={}){
 const f=new FormData(form),errors=[],c={schemaVersion:'1.0.0'};
 const ranges={concurrency:[1,64],pollSeconds:[5,30],maxLaunches:[1,100000],workerSeconds:[1,1000000000],remoteSlots:[1,64]};
 for(const [k,[lo,hi]] of Object.entries(ranges)){const n=Number(f.get(k));c[k]=n;if(!Number.isSafeInteger(n)||n<lo||n>hi)errors.push([k,'Invalid '+k]);}
 c.routes=[...form.querySelectorAll('.route-row')].map(row=>{
  const r=Object.fromEntries([...row.querySelectorAll('input:not([type=checkbox]),select,textarea')].map(i=>[i.name,i.value.trim()]));
  r.enabled=row.querySelector('[name=enabled]').checked;return r;
 });
 const keys=new Set(),ids=new Set();
 for(const r of c.routes){
  if(keys.has(r.role)||ids.has(r.agent_id)||!r.role.match(/^[A-Za-z0-9_-]{1,80}$/)||!r.agent_id.match(/^[A-Za-z0-9_-]{1,80}$/))errors.push(['role','Route keys and identities must be valid and unique.']);
  keys.add(r.role);ids.add(r.agent_id);
  if(!/^[A-Za-z0-9][A-Za-z0-9._:/ -]{0,127}$/.test(r.model)||/^(sk-|ghp_|github_pat_)/i.test(r.model))errors.push(['model','Enter a valid model identifier.']);
  if(!(fallback[r.provider]??[]).includes(r.effort))errors.push(['effort','Unsupported reasoning effort.']);
 }
 if(c.routes.length>32||!c.routes.some(r=>r.enabled))errors.push(['role','Enable at least one agent (maximum 32).']);
 const assignments={};
 for(const row of form.querySelectorAll('.assignment-row')){
  const role=row.querySelector('[name=slot]').value.trim(),agent=row.querySelector('[name=assigned]').value;
  if(!/^[A-Za-z0-9_-]{1,80}$/.test(role)||Object.hasOwn(assignments,role)||!c.routes.some(r=>r.role===agent&&r.enabled))errors.push(['slot','Invalid or duplicate role assignment.']);
  assignments[role]=agent;
 }
 const limits={},budgets={};
 for(const [key,value] of f.entries()){
  if(key.startsWith('limit_'))limits[key.slice(6)]=Number(value);
  if(key.startsWith('budget_'))budgets[key.slice(7)]=Number(value);
 }
 if(Object.keys(budgets).length)limits.budgets=budgets;
 c.studio={assignments,limits,presets:structuredClone(previous.studio?.presets??[])};
 if(form.querySelector('#prices')){
  const authorizedProviders=f.getAll('paid_authorized'),prices={};
  for(const row of form.querySelectorAll('.price-row')){
   const val=n=>row.querySelector('[name="'+n+'"]').value.trim();
   const provider=val('price_provider'),model=val('price_model'),key=provider+':'+model;
   const price={input:Number(val('price_input')),output:Number(val('price_output')),budget:Number(val('price_budget'))};
   if(!model||Object.hasOwn(prices,key)||Object.values(price).some(n=>!Number.isSafeInteger(n)||n<1))errors.push(['price_model','Enter unique models and positive integer rates and budgets.']);
   if(authorizedProviders.includes(provider))prices[key]=price;
  }
  for(const p of authorizedProviders){
   const budgets=Object.entries(prices).filter(([k])=>k.startsWith(p+':')).map(([,v])=>v.budget);
   if(!budgets.length||new Set(budgets).size!==1)errors.push(['price_budget','Each authorized provider needs pricing and one shared budget.']);
  }
  c.studio.paid={authorizedProviders,prices};
  // Per-provider budgets are controlled by the pricing table.
  delete c.studio.limits.budgets;
 }

 return {c,errors};
}
export function showErrors(errors){
 document.querySelectorAll('#config-form [aria-invalid]').forEach(n=>n.removeAttribute('aria-invalid'));
 for(const [name] of errors)document.querySelectorAll('#config-form [name="'+name+'"]').forEach(n=>n.setAttribute('aria-invalid','true'));
 const el=document.querySelector('#form-errors');if(el)el.innerHTML=errors.length?'<ul>'+errors.map(([,m])=>'<li>'+esc(m)+'</li>').join('')+'</ul>':'';
}
