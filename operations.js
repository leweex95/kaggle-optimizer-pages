import {esc} from './ui.js';

const states = new Set(['queued','running','waiting','blocked','completed','failed','cancelled']);
const terminal = new Set(['completed','failed','cancelled']);
const fmt = n => Number.isFinite(n) ? n.toLocaleString() : 'Unavailable';
const elapsed = start => {
 if(!start)return '—';
 const s=Math.max(0,Math.floor((Date.now()-Date.parse(start))/1000));
 return Number.isFinite(s) ? Math.floor(s/60)+':'+String(s%60).padStart(2,'0') : '—';
};
const duration=(a,b)=>{const s=Math.max(0,Math.floor((Date.parse(b)-Date.parse(a))/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
const text = v => typeof v==='string' ? v : v==null ? '' : JSON.stringify(v,null,2);
const safeState = s => states.has(s) ? s : 'queued';

export function createOperations() {
 let session=null, meta=null, source=null, connected=false, demo=false, timer=null, poll=null, localConnected=false;
 let workers=new Map(), first=null, ended=null, last=0, selected=null, edge=null, mounted=false, pending=false;
 let logsPaused=new Set(), budget=null;
 setInterval(()=>{if(mounted)schedule();},1000);
 const root=()=>document.querySelector('#operations');
 function clear(){
  workers.clear();first=null;ended=null;last=0;selected=null;edge=null;budget=null;logsPaused.clear();
  if(root()){root().querySelector('#worker-grid').innerHTML='';root().querySelector('#op-graph').dataset.signature='';}
 }
 function apply(e){
  if(!e || !Number.isInteger(e.id) || e.id<=last || !e.data)return;
  last=e.id;const d=e.data;
  if(e.kind==='session'){
   if(!first)first=e.timestamp;
   if(['paused','complete','failed','draining'].includes(d.state))ended=e.timestamp;
   if(d.state==='running')ended=null;
   return;
  }
  if(e.kind==='budget'){budget=d;return;}
  if(!d.worker)return;
  let w=workers.get(d.worker);
  if(!w){w={id:d.worker,state:'queued',logs:[],tools:[],usage:{},dependencies:[]};workers.set(d.worker,w);}
  if(e.kind==='worker'||e.kind==='plan'||e.kind==='stage'){
   if(e.kind==='stage')w.stage=true;
   if(e.kind==='worker'&&d.state==='queued'&&terminal.has(w.state)){w={id:d.worker,state:'queued',logs:[],tools:[],usage:{},dependencies:[]};workers.set(d.worker,w);}
   if(d.state && !(e.kind==='plan' && ['running','completed','failed','cancelled'].includes(w.state))){
    w.state=safeState(d.state);
    if(w.state==='running'&&!w.start)w.start=e.timestamp;
    if(terminal.has(w.state))w.end=e.timestamp;
   }
   for(const k of ['task','provider','model','effort','prompt','objective','evidence','dependencies','reason','result','artifact','backend','dependency_details'])
    if(d[k]!=null)w[k]=d[k];
  } else if(e.kind==='log'){
   w.logs.push({time:e.timestamp,message:text(d.message)});if(w.logs.length>300)w.logs.shift();
  } else if(e.kind==='tool'){
   w.tools.push({time:e.timestamp,...d});if(w.tools.length>100)w.tools.shift();
  } else if(e.kind==='usage'){
   for(const k of ['input_tokens','cached_input_tokens','output_tokens'])
    if(Number.isFinite(d[k]))w.usage[k]=(w.usage[k]??0)+d[k];
  }
 }
 function schedule(){
  if(pending)return;pending=true;
  requestAnimationFrame(()=>{pending=false;draw();});
 }
 function mount(){
  mounted=true;const el=document.querySelector('#main');
  el.innerHTML=`<section id="operations">
   <div class="page-head"><div><h1>Live Operations</h1><p>Inspect worker activity and orchestration as it happens.</p></div><div class="actions"><span id="op-connection" class="status"></span>
    <div id="op-runtime-actions" class="actions"><button data-action="runtime-pause">Pause</button><button data-action="runtime-resume">Resume</button></div></div></div>
   <div id="op-notice" class="notice"></div>
   <div id="op-summary" class="op-summary"></div>
   <div class="op-section-head"><h2>Workers</h2><span id="op-count"></span></div>
   <div id="worker-grid" class="worker-grid"></div>
   <div class="op-section-head"><h2>Dependencies</h2></div>
   <div id="op-graph" class="panel op-graph"></div>
   <dialog id="op-dialog"><div class="op-dialog-head"><h2 id="op-dialog-title">Worker inspector</h2><button id="op-close">Close</button></div><div id="op-inspector"></div></dialog>
  </section>`;
  root().addEventListener('click',click);
  root().addEventListener('input',e=>{if(e.target.matches('.op-search'))updateLogs(e.target.closest('[data-worker]'));});
  root().addEventListener('change',e=>{if(e.target.matches('.op-filter'))updateLogs(e.target.closest('[data-worker]'));});
  root().querySelector('#op-close').onclick=()=>root().querySelector('dialog').close();
  root().querySelector('dialog').addEventListener('close',()=>{selected=null;edge=null;});
  draw();
 }
 function unmount(){mounted=false;}
 function card(w){
  const el=document.createElement('article');el.className='worker-card';el.dataset.worker=w.id;
  el.innerHTML=`<div class="worker-heading"><div><span class="worker-id"></span><h3></h3></div><span class="worker-state"></span></div>
   <div class="worker-meta"></div><div class="log-controls">
   <input class="op-search" placeholder="Search output" aria-label="Search worker output">
   <select class="op-filter" aria-label="Filter output"><option value="">All output</option><option value="tools">Tools</option></select>
   <button data-op="follow">Pause follow</button><button data-op="copy">Copy</button><button data-op="inspect">Inspect</button></div>
   <div class="op-log" tabindex="0" aria-label="Worker output"></div>`;
  return el;
 }
 function updateLogs(el){
  if(!el)return;const w=workers.get(el.dataset.worker);if(!w)return;
  const box=el.querySelector('.op-log'), q=el.querySelector('.op-search').value.toLowerCase();
  const top=box.scrollTop, filter=el.querySelector('.op-filter').value;
  const lines=filter==='tools'?w.tools.map(t=>({time:t.time,message:[t.tool,t.phase,t.message].filter(Boolean).join(' · ')})):w.logs;
  const filtered=lines.filter(l=>l.message.toLowerCase().includes(q));
  const signature=JSON.stringify(filtered);
  if(box.dataset.signature===signature)return;
  box.dataset.signature=signature;
  box.innerHTML=filtered.length?filtered.map(l=>`<div class="log-line"><time>${esc(new Date(l.time).toLocaleTimeString([], {hour12:false}))}</time><span>${esc(l.message)}</span></div>`).join(''):'<p class="log-empty">No output reported.</p>';
  box.scrollTop=logsPaused.has(w.id)?top:box.scrollHeight;
 }
 function draw(){
  if(!mounted||!root())return;
  const el=root(), list=[...workers.values()];
  const conn=el.querySelector('#op-connection');
  conn.textContent=demo?'Synthetic demo':connected?'Streaming':session?'Reconnecting':'Disconnected';
  conn.className='status '+(demo?'demo':connected?'live':'off');
  el.querySelector('#op-runtime-actions').hidden=demo||!localConnected;
  const notice=el.querySelector('#op-notice');
  notice.innerHTML=demo?'Synthetic demonstration · All activity and usage are generated for illustration.':
   !session?'<span>Connect the local runtime and start optimization to view private operations.</span><button data-op="demo">Explore synthetic demo</button>':
   meta?.fixture?'Local synthetic fixture session · Activity is simulated.':`Local private session · ${esc(meta?.state??'unknown')}`;
  const count=s=>list.filter(w=>s.includes(w.state)).length;
  const sum=k=>{const a=list.map(w=>w.usage[k]).filter(Number.isFinite);return a.length?a.reduce((x,y)=>x+y,0):null;};
  const cells=[['Elapsed',first&&ended?duration(first,ended):elapsed(first)],['Active',count(['running'])],['Queued',count(['queued'])],
   ['Waiting / blocked',count(['waiting','blocked'])],['Input tokens',fmt(sum('input_tokens'))],
   ['Output tokens',fmt(sum('output_tokens'))],['Measured spend','Unavailable'],
   ['Worker budget',budget?fmt(budget.reserved_worker_seconds)+' / '+fmt(meta?.workerSeconds)+' s':'Unavailable']];
  el.querySelector('#op-summary').innerHTML=cells.map(([k,v])=>`<div><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join('');
  el.querySelector('#op-count').textContent=`${list.length} observed · ${meta?.concurrency??'—'} configured slots`;
  const grid=el.querySelector('#worker-grid');
  const workerList=list.filter(w=>!w.stage);
  grid.style.setProperty('--slots',Math.min(3,Math.max(1,meta?.concurrency===4?2:meta?.concurrency??2)));
  if(!workerList.length){grid.innerHTML='<div class="panel op-empty">No workers observed yet. Start optimization or wait for the next pipeline stage.</div>';}
  else {
   grid.querySelector('.op-empty')?.remove();
   for(const w of workerList){
    let c=[...grid.children].find(n=>n.dataset.worker===w.id);
    if(!c){c=card(w);grid.append(c);}
    c.querySelector('.worker-id').textContent=w.id;
    c.querySelector('h3').textContent=w.task??w.id;
    const badge=c.querySelector('.worker-state');badge.textContent=w.state;badge.className='worker-state state-'+w.state;
    c.querySelector('.worker-meta').textContent=[w.provider??w.backend??'Pipeline',w.model,w.effort,
     w.start?(w.end?duration(w.start,w.end):elapsed(w.start)):null,w.provider==='codex_exec'?'Subscription':null,Number.isFinite(w.usage.input_tokens)?fmt(w.usage.input_tokens)+' in':null,
     Number.isFinite(w.usage.output_tokens)?fmt(w.usage.output_tokens)+' out':null].filter(Boolean).join(' · ');
    updateLogs(c);
   }
  }
  drawGraph(el.querySelector('#op-graph'),list);
  if(selected && el.querySelector('dialog').open)inspect();
 }
 function drawGraph(el,list){
  const edges=list.flatMap(w=>(Array.isArray(w.dependencies)?w.dependencies:[]).filter(d=>workers.has(d)).map(d=>[d,w.id]));
  const sig=JSON.stringify([list.map(w=>[w.id,w.state]),edges]);
  if(el.dataset.signature===sig)return;el.dataset.signature=sig;
  if(!edges.length){el.innerHTML='<p class="log-empty">No recorded dependency edges yet.</p>';return;}
  // Assign graph depth from observed edges, with a bound for malformed cycles.
  const depth=new Map(list.map(w=>[w.id,0]));
  for(let i=0;i<list.length;i++){let change=false;for(const [a,b] of edges){if(depth.get(b)<depth.get(a)+1 && depth.get(a)<list.length-1){depth.set(b,depth.get(a)+1);change=true;}}if(!change)break;}
  const rows=new Map(), pos=new Map();
  for(const w of list){let d=depth.get(w.id);if(!rows.has(d))rows.set(d,[]);rows.get(d).push(w.id);}
  let width=Math.max(400,...[...rows.values()].map(r=>r.length*180)),height=(Math.max(...depth.values())+1)*90;
  for(const [d,ids] of rows)ids.forEach((id,i)=>pos.set(id,[(i+0.5)*width/ids.length,d*90+30]));
  const paths=edges.map(([a,b],i)=>{
   const [x,y]=pos.get(a),[xx,yy]=pos.get(b);
   return `<g class="graph-edge" tabindex="0" role="button" data-edge="${i}" aria-label="${esc(a+' → '+b+': '+(workers.get(b)?.dependency_details?.[a]??'Required upstream completion'))}"><title>${esc(a+' → '+b+': '+(workers.get(b)?.dependency_details?.[a]??'Required upstream completion'))}</title><path d="M${x} ${y+19} C${x} ${y+45} ${xx} ${yy-45} ${xx} ${yy-19}" marker-end="url(#op-arrow)"/><circle class="edge-hit" cx="${(x+xx)/2}" cy="${(y+yy)/2}" r="10"/></g>`;
  }).join('');
  const nodes=list.map(w=>{const [x,y]=pos.get(w.id);return `<g tabindex="0" role="button" data-node="${esc(w.id)}" aria-label="Inspect ${esc(w.id)}"><rect x="${x-75}" y="${y-19}" width="150" height="38" rx="8"/><text x="${x}" y="${y+5}" text-anchor="middle">${esc(w.id.slice(0,22))}</text></g>`;}).join('');
  el.innerHTML=`<svg viewBox="0 0 ${width} ${height}" style="min-width:${Math.min(width,1000)}px" aria-label="Observed dependency graph"><defs><marker id="op-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6 Z" fill="#92939e"/></marker></defs>${paths}${nodes}</svg><p class="log-empty">Select a node or dependency to inspect its recorded details.</p>`;
  el._edges=edges;
 }
 function inspect(){
  const el=root();if(!el)return;
  const box=el.querySelector('#op-inspector'), title=el.querySelector('#op-dialog-title');
  if(edge){title.textContent='Dependency';box.textContent=edge[0]+' must complete before '+edge[1]+'. '+(workers.get(edge[1])?.dependency_details?.[edge[0]]??workers.get(edge[1])?.reason??'Required upstream completion as recorded by the coordinator.');return;}
  const w=workers.get(selected);if(!w)return;
  title.textContent='Inspector · '+w.id;
  const sections=[['Objective',w.objective??w.task],['State',w.state],['Provider / model / effort',[w.provider,w.model,w.effort].filter(Boolean).join(' / ')],
   ['Application prompt',w.prompt],['Evidence',w.evidence],['Dependencies',w.dependencies],['Tool activity',w.tools],['Artifact',w.artifact],['Result',w.result??w.reason],['Usage',Object.keys(w.usage).length?w.usage:null],['Measured cost',null]];
  const signature=JSON.stringify(sections);
  if(box.dataset.signature===signature)return;
  box.dataset.signature=signature;
  box.innerHTML=sections.map(([k,v])=>`<section class="inspect-section"><h3>${esc(k)}</h3><pre>${esc(text(v)||'Unavailable')}</pre></section>`).join('');
 }
 function open(id,dep){
  selected=id;edge=dep??null;const dialog=root().querySelector('dialog');
  root().querySelector('#op-inspector').dataset.signature='';
  inspect();if(!dialog.open)dialog.showModal();
 }
 async function click(e){
  const n=e.target.closest('[data-node],[data-edge],[data-op]');if(!n)return;
  if(n.dataset.node){open(n.dataset.node);return;}
  if(n.dataset.edge!==undefined){open(null,root().querySelector('#op-graph')._edges[Number(n.dataset.edge)]);return;}
  if(n.dataset.op==='demo'){startDemo();return;}
  const c=n.closest('[data-worker]');if(!c)return;
  const id=c.dataset.worker;
  if(n.dataset.op==='inspect')open(id);
  if(n.dataset.op==='follow'){if(logsPaused.has(id))logsPaused.delete(id);else logsPaused.add(id);n.textContent=logsPaused.has(id)?'Resume follow':'Pause follow';}
  if(n.dataset.op==='copy'){
   try{await navigator.clipboard.writeText(workers.get(id).logs.map(l=>l.time+' '+l.message).join('\n'));n.textContent='Copied';}
   catch{n.textContent='Copy unavailable';}
   setTimeout(()=>{n.textContent='Copy';},1800);
  }
 }
 document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-node],[data-edge]')){e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));}});
 function closeStream(){source?.close();source=null;connected=false;}
 function startStream(){
  closeStream();if(!session)return;
  source=new EventSource('/api/operations/events?session='+encodeURIComponent(session)+'&after='+last);
  source.onopen=()=>{connected=true;schedule();};
  source.onmessage=e=>{try{apply(JSON.parse(e.data));schedule();}catch{}};
  source.addEventListener('reset',()=>{clear();schedule();});
  source.onerror=()=>{connected=false;schedule();};
 }
 async function check(){
  try{
   const r=await fetch('/api/operations',{cache:'no-store',signal:AbortSignal.timeout(5000)});
   if(!r.ok)throw Error();
   const m=await r.json();meta=m;
   if(m.session!==session){closeStream();clear();session=m.session;if(session)startStream();}
   else if(session&&!source)startStream();
  }catch{closeStream();}
  schedule();
 }
 function connect(local){
  localConnected=local;
  clearInterval(poll);
  if(local){demo=false;clearInterval(timer);check();poll=setInterval(check,5000);}
  else {closeStream();demo=false;clearInterval(timer);session=null;meta=null;clear();}
 }
 function startDemo(){
  closeStream();clearInterval(poll);clearInterval(timer);clear();demo=true;session='demo';
  meta={concurrency:4,maxLaunches:8,state:'running',fixture:true};
  let i=0,id=0;
  function tick(){
   const stamp=new Date().toISOString();
   if(i===0)first=stamp;
   for(let j=0;j<4;j++){
    const worker='fixture-'+(j+1);
    if(i===0)apply({id:++id,timestamp:stamp,kind:'worker',data:{worker,state:j===3?'blocked':'running',
     task:['Inspect evidence','Evaluate candidate','Validate results','Prepare report'][j],provider:'Synthetic',
     model:'Fixture model',effort:'medium',objective:'Synthetic demonstration',prompt:'Example application-owned prompt for fixture worker.',
     dependencies:j===3?['fixture-3']:[],dependency_details:j===3?{'fixture-3':'Synthetic validation decision'}:{}}});
    if(i===3&&j===2)apply({id:++id,timestamp:stamp,kind:'log',data:{worker,message:'Synthetic validation decision ready'}});
    if(i===3&&j===3)apply({id:++id,timestamp:stamp,kind:'worker',data:{worker,state:'running'}});
    if(i>0&&i<7){apply({id:++id,timestamp:stamp,kind:'log',data:{worker,message:'Synthetic step '+i+' for '+worker}});
     apply({id:++id,timestamp:stamp,kind:'usage',data:{worker,input_tokens:10,output_tokens:4}});}
    if(i===7)apply({id:++id,timestamp:stamp,kind:'worker',data:{worker,state:j===2?'failed':'completed'}});
   }
   i++;schedule();if(i>7)clearInterval(timer);
  }
  tick();timer=setInterval(tick,1200);
 }
 return {mount,unmount,connect,startDemo,refresh:()=>localConnected?check():Promise.resolve(),activeCount:()=>[...workers.values()].filter(w=>w.state==='running').length};
}
