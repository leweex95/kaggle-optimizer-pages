import {icon} from './icons.js';
import {esc,fmt,when,label,badge,empty,heading,panel,go,table,stat,metricInfo,chart} from './ui.js';
const link=(v,t)=>'<a class="button" href="#'+v+'">'+esc(t)+'</a>';
const latest=d=>[...(d?.leaderboard??[])].sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)).at(-1);
const count=(v,unit)=>v==null?'Not reported':fmt(v)+' '+unit;
export function sourceBanner(s){
 if(s.mode==='demo')return '<div class="notice demo-notice"><div><strong>Demo workspace</strong><span> Synthetic data for exploration.</span></div><button data-action="snapshot">Exit demo</button></div>';
 if(s.error)return '<div class="notice warning" role="status"><div><strong>Refresh failed</strong><span> '+esc(s.error)+(s.data?' Showing the last valid snapshot.':'')+'</span></div><button data-action="refresh">Retry</button></div>';
 if(!s.data)return '<div class="notice"><div><strong>No published snapshot</strong><span> Explore the demo or connect a local runtime.</span></div><div class="actions"><button class="primary" data-action="demo">Explore demo</button>'+link('configuration','Connect runtime')+'</div></div>';
 if(s.freshness==='stale')return '<div class="notice warning"><div><strong>Stale data</strong><span> Last export '+esc(when(s.data.generatedAt))+'.</span></div></div>';
 return '';
}
function experimentRows(d,items){
 return items.map(e=>{const m=metricInfo(e);return ['<b>'+esc(e.id)+'</b>',esc(m.name),badge(e.state),esc(fmt(m.value)),esc(e.delta==null?'—':(e.delta>0?'+':'')+fmt(e.delta)),esc(when(e.updatedAt))]});
}
export function expTable(d,items=d?.experiments??[]){
 return table(['Experiment','Metric','Decision / state','Score','Reported Δ','Updated'],experimentRows(d,items),'No experiments reported');
}
function pipeline(d){
 const stages=[['Discover',d?.coverage?.status==='available'||d?.intelligence?.length?'Evidence reported':null],
 ['Extract',null],['Prioritize',null],['Experiment',d?.experiments?.some(e=>e.state==='running')?'Running candidate':null],
 ['Validate',d?.experiments?.some(e=>e.validity==='verified')?'Verified result':null],
 ['Promote',d?.experiments?.some(e=>e.state==='accepted')?'Promotion reported':null]];
 return '<div class="pipeline">'+stages.map(([n,s],i)=>'<div class="stage"><div class="stage-number">'+String(i+1).padStart(2,'0')+'</div><strong>'+n+'</strong><small>'+esc(s??'Not reported')+'</small></div>').join('')+'</div>';
}
export function overview(s){
 const d=s.data, top=latest(d), m=metricInfo(d?.incumbent), rank=d?.incumbent?.rank;
 const accepted=d?.experiments?.filter(e=>e.state==='accepted').length;
 const blockers=[];
 if(!d)blockers.push(['Connect a source','Open Configuration to connect the local runtime.','configuration']);
 else {
  if(s.freshness==='stale'||s.error)blockers.push(['Check telemetry freshness','Verify the runtime or published export.','configuration']);
  if(d.health?.state==='degraded'||d.health?.state==='offline')blockers.push(['Review service status',d.health.message,'resources']);
  if(d.coverage?.status==='unavailable')blockers.push(['Intelligence unavailable','Check acquisition status in Intelligence.','intelligence']);
 }
 return heading('Overview',d?.competition??'Autonomous ML optimization workspace', '<span class="heading-meta">'+(d?'Updated '+esc(when(d.generatedAt)):'Awaiting first export')+'</span>')+
 sourceBanner(s)+
 '<div class="stats">'+stat('Public leaderboard',fmt(top?.score),top?'Observed '+when(top.at):'No observation','intelligence')+
 stat('Incumbent metric',fmt(m.value),d?.incumbent?.name ? d.incumbent.name+(m.name&&m.name!=='Reported score'?' · '+m.name:'') : 'No verified incumbent','experiments')+
 stat('Incumbent rank',rank==null?'—':'#'+fmt(rank),rank==null?'Not reported':'Reported position','overview')+
 stat('Promoted / accepted',accepted==null?'—':fmt(accepted),'Reported experiments','arrow')+'</div>'+
 '<div class="overview-grid">'+panel('Competitive performance','Public leaderboard observations over time',chart(d?.leaderboard),go('intelligence','Intelligence'))+
 panel('Workspace status','Current source and attention items',
 '<div class="status-list"><div><span>Data source</span>'+badge(s.mode==='demo'?'fixture':s.mode==='runtime'&&!s.error?'running':d?'snapshot':'offline')+'</div>'+
 '<div><span>Runtime</span><b>'+esc(s.mode==='runtime'?(d?.runtime?.state??'Connected'):'Not connected')+'</b></div>'+
 '<div><span>Service health</span><b>'+esc(d?.health?.state==='unknown'||!d?'Not reported':label(d.health.state))+'</b></div></div>'+
 (blockers.length?'<div class="attention">'+blockers.map(([a,b,c])=>'<a href="#'+c+'"><strong>'+esc(a)+'</strong><span>'+esc(b)+'</span></a>').join('')+'</div>':'<div class="quiet">No reported blockers</div>'))+'</div>'+
 (d?.leaderboardTop?.length?panel('Competition benchmarks','Latest public leaderboard entries',
 table(['Public rank','Score'],d.leaderboardTop.map(v=>[esc(v.rank==null?'—':'#'+fmt(v.rank)),esc(fmt(v.score))]))):'')+
 panel('Optimization pipeline','Stage evidence from the current export',pipeline(d))+
 '<div class="split">'+panel('Recent experiments','Latest reported outcomes',recentExperiments(d),go('experiments'))+
 panel('Recent discoveries','Latest observed signals',signalList(d,4),go('intelligence'))+'</div>';
}
function recentExperiments(d){
 const items=[...(d?.experiments??[])].sort((a,b)=>Date.parse(b.updatedAt)-Date.parse(a.updatedAt)).slice(0,5);
 return items.length?'<div class="recent-list">'+items.map(e=>'<div><div><strong>'+esc(e.id)+'</strong><small>'+esc(metricInfo(e).name)+'</small></div>'+badge(e.state)+'</div>').join('')+'</div>':empty('No experiments reported');
}
function signalList(d,n=50){
 const signals=[...(d?.intelligence??[])].sort((a,b)=>Date.parse(b.observedAt)-Date.parse(a.observedAt)).slice(0,n);
 return signals.length?'<div class="feed">'+signals.map(v=>'<div><span class="feed-dot"></span><div><strong>'+esc(v.title)+'</strong><small>'+esc(label(v.category))+' · '+esc(when(v.observedAt))+'</small></div></div>').join('')+'</div>':empty('No discovery records','Individual evidence is not included in this export.');
}
export function intelligence(s){
 const d=s.data,c=d?.coverage;
 return heading('Intelligence','Acquisition coverage and observed competition evidence.')+sourceBanner(s)+
 '<div class="stats three">'+stat('Notebook records',fmt(c?.notebooks),c?.status?label(c.status):'Coverage not reported','intelligence')+
 stat('Discussion records',fmt(c?.discussions),c?.status?label(c.status):'Coverage not reported','agents')+
 stat('Evidence records',d?.intelligence?.length?fmt(d.intelligence.length):'—','Individual signals','experiments')+'</div>'+
 panel('Acquisition coverage','Counts are reported by the acquisition service',
 c?table(['Source','Records','Status','Observed'],[['Notebooks',c.notebooks],['Discussions',c.discussions]].map(([k,v])=>[esc(k),esc(fmt(v)),badge(c.status),esc(when(c.observed_at_utc))])):empty('Coverage not reported'))+
 '<div class="split">'+panel('Discovery timeline','Most recent observations',signalList(d))+
 panel('Evidence links','Traceability to experiments',empty('Links not reported','The current export does not include evidence-to-experiment associations.'))+'</div>';
}
export function agents(s){
 const d=s.data, a=d?.agents??[];
 return heading('Agents','Worker lifecycle and provider routing.')+sourceBanner(s)+
 '<div class="stats three">'+stat('Running',d?fmt(a.filter(v=>v.state==='running').length):'—','Reported workers','agents')+
 stat('Queued',d?fmt(a.filter(v=>v.state==='queued').length):'—','Reported workers','resources')+
 stat('Failed',d?fmt(a.filter(v=>v.state==='failed').length):'—','Reported workers','experiments')+'</div>'+
 panel('Worker activity','Current and historical worker records',table(['Worker','Role','State','Provider / model','Effort','Updated'],
 a.map(v=>[esc(v.id),esc(label(v.role)),badge(v.state),esc(v.provider+' / '+v.model),esc(label(v.effort)),esc(when(v.updatedAt))]),'No workers reported'))+
 panel('Provider usage','Host-scoped measurements when available',usageTable(d))+
 panel('Routing','Reported dispatcher routes',table(['Role','Provider','Model','Effort'],(d?.routing??[]).map(r=>[esc(label(r.role)),esc(r.provider),esc(r.model??'Withheld'),esc(label(r.effort))]),'No routes reported'));
}
export function experiments(s,filter='all',sort='recent'){
 const d=s.data;
 let items=[...(d?.experiments??[])].filter(e=>filter==='all'||e.state===filter);
 items.sort((a,b)=>sort==='score'?(metricInfo(b).value??-Infinity)-(metricInfo(a).value??-Infinity):sort==='delta'?(b.delta??-Infinity)-(a.delta??-Infinity):Date.parse(b.updatedAt)-Date.parse(a.updatedAt));
 return heading('Experiments','Evaluate candidates against the incumbent.')+sourceBanner(s)+
 panel('Experiment registry','Scores retain their reported metric meaning',
 '<div class="filters"><label>Outcome <select id="exp-filter">'+['all','accepted','rejected','running','queued','failed','complete'].map(v=>'<option '+(v===filter?'selected':'')+' value="'+v+'">'+esc(label(v))+'</option>').join('')+'</select></label>'+
 '<label>Sort by <select id="exp-sort">'+[['recent','Most recent'],['score','Score, descending'],['delta','Delta, descending']].map(([v,n])=>'<option '+(v===sort?'selected':'')+' value="'+v+'">'+n+'</option>').join('')+'</select></label></div>'+
 expTable(d,items))+
 panel('Validation evidence','Available uncertainty and promotion details',table(['Experiment','Validity','Promotion','Uncertainty'],items.map(e=>{
 const m=metricInfo(e);return [esc(e.id),esc(e.validity??'Not reported'),esc(e.promotion??'Not reported'),esc(m.uncertainty==null?'Not reported':fmt(m.uncertainty))]}),'No matching experiments'));
}
function usageTable(d){
 return table(['Provider','Scope','Launches','Input tokens','Output tokens','Cost (USD)'],(d?.usage??[]).map(u=>[esc(label(u.provider)),esc(u.scope??'—'),esc(fmt(u.launches)),esc(fmt(u.input_tokens)),esc(fmt(u.output_tokens)),esc(fmt(u.cost_usd))]),'No provider usage reported');
}
export function resources(s){
 const d=s.data,r=d?.resources,b=d?.budget;
 return heading('Resources','Capacity, measured consumption and execution limits.')+sourceBanner(s)+
 '<div class="stats three">'+stat('Active workers',fmt(r?.activeWorkers),r?.maxWorkers==null?'Limit not reported':'Limit '+fmt(r.maxWorkers),'agents')+
 stat('CPU capacity',fmt(r?.cpuCores),'Cores reported','resources')+stat('GPU capacity',fmt(r?.gpuCount),'Devices reported','resources')+'</div>'+
 '<div class="split">'+panel('Execution limits','Reported runtime limits',
 table(['Limit','Value'],[['Concurrent workers',fmt(r?.maxWorkers)],['Launches',fmt(r?.maxLaunches)],['Run time',count(r?.runBudgetMinutes,'min')]].map(v=>v.map(esc))))+
 panel('Budget','Measured spending only',b?'<div class="budget-block"><strong>'+esc(fmt(b.spent))+' '+esc(b.currency)+'</strong><span> of '+esc(fmt(b.limit))+'</span><div class="track"><i style="width:'+Math.min(100,b.limit?b.spent/b.limit*100:0)+'%"></i></div></div>':empty('Cost unmeasured','No monetary budget or spend is included in this export.'))+'</div>'+
 panel('Provider consumption','Host-scoped usage; missing values are unmeasured',usageTable(d))+
 panel('Service status','Reported health signals',d?'<div class="status-list"><div><span>Overall</span>'+badge(d.health.state)+'</div><div><span>Details</span><b>'+esc(d.health.message)+'</b></div></div>':empty('No health report'));
}
export function about(){
 return heading('About this project','A dashboard for an autonomous machine learning optimization workflow.')+
 '<div class="about-grid">'+panel('Architecture','Separation of responsibilities','<div class="prose"><p>The private coordinator acquires competition intelligence, schedules bounded experiments and validates results. This static dashboard reads sanitized exports or connects to an authenticated loopback runtime.</p></div>')+
 panel('Scientific rigor','Evidence before promotion','<div class="prose"><p>Candidate decisions depend on the backend’s validation contracts. Public leaderboard observations and internal validation metrics have different meanings. Missing deltas and uncertainty remain unreported.</p></div>')+
 panel('Cost controls','Bounded execution','<div class="prose"><p>Concurrency, launch limits and runtime budgets constrain execution. Provider capabilities and paid API authorization are enforced by the runtime. Unknown costs remain unmeasured.</p></div>')+
 panel('Explore safely','Synthetic workspace','<div class="prose"><p>Demo mode uses a bundled synthetic fixture. Public snapshots are read-only and runtime tokens remain in page memory.</p><button class="primary" data-action="demo">Explore demo</button></div>')+'</div>';
}
