import {icon} from './icons.js';
export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const fmt=n=>n==null?'—':Number(n).toLocaleString(undefined,{maximumFractionDigits:4});
export const when=t=>t&&Number.isFinite(Date.parse(t))?new Date(t).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'Not reported';
export const short=t=>new Date(t).toLocaleDateString(undefined,{month:'short',day:'numeric'});
export const label=s=>String(s??'Unknown').replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
export const badge=s=>'<span class="tag '+(['accepted','running','healthy','complete','available'].includes(s)?'good':['failed','rejected','offline','unavailable'].includes(s)?'bad':['queued','stale','degraded','fixture'].includes(s)?'warn':'neutral')+'"><i></i>'+esc(label(s))+'</span>';
export const empty=(title,desc='No data has been reported for this section.')=>'<div class="empty"><span class="empty-icon">'+icon('resources')+'</span><div><strong>'+esc(title)+'</strong><p>'+esc(desc)+'</p></div></div>';
export const heading=(title,sub,action='')=>'<div class="page-head"><div><h1>'+esc(title)+'</h1><p>'+esc(sub)+'</p></div>'+action+'</div>';
export const panel=(title,sub,body,action='')=>'<section class="panel"><div class="panel-head"><div><h2>'+esc(title)+'</h2>'+(sub?'<p>'+esc(sub)+'</p>':'')+'</div>'+action+'</div>'+body+'</section>';
export const go=(view,txt='View all')=>'<a class="text-link" href="#'+view.toLowerCase()+'">'+esc(txt)+' '+icon('arrow')+'</a>';
export const table=(headers,rows,emptyText='No records reported')=>rows.length?'<div class="table-wrap"><table><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':empty(emptyText);
export const stat=(name,value,detail,ic)=>'<div class="stat"><div class="stat-label">'+icon(ic)+esc(name)+'</div><strong>'+esc(value)+'</strong><small>'+esc(detail)+'</small></div>';
export function metricInfo(e){
 const m=e?.metrics;
 if(m?.length===1) return {value:m[0].value,name:m[0].name,direction:m[0].direction,uncertainty:m[0].uncertainty};
 if(m?.length>1)return {value:null,name:'Multiple metrics'};
 return {value:e?.score,name:'Reported score'};
}
export function chart(points){
 const p=[...(points??[])].filter(v=>Number.isFinite(v.score)&&Number.isFinite(Date.parse(v.at))).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)).slice(-200);
 if(!p.length)return empty('No score history','Publish leaderboard observations to see the trend.');
 const vals=p.map(v=>v.score), min=Math.min(...vals), max=Math.max(...vals), pad=(max-min)*.2||.01, lo=min-pad, hi=max+pad;
 const t0=Date.parse(p[0].at), t1=Date.parse(p.at(-1).at);
 const x=v=>56+(t1===t0?.5:(Date.parse(v.at)-t0)/(t1-t0))*560, y=v=>172-(v-lo)/(hi-lo)*148;
 const line=p.map(v=>x(v)+','+y(v.score)).join(' ');
 const grid=Array.from({length:5},(_,i)=>{const yy=24+i*37;return '<line x1="56" x2="616" y1="'+yy+'" y2="'+yy+'" class="chart-grid"/><text x="46" y="'+(yy+4)+'" text-anchor="end">'+(hi-(hi-lo)*i/4).toFixed(3)+'</text>'}).join('');
 return '<div class="chart"><svg viewBox="0 0 640 205" role="img" aria-label="Public leaderboard score history"><defs><linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#8178ff" stop-opacity=".24"/><stop offset="1" stop-color="#8178ff" stop-opacity="0"/></linearGradient></defs>'+grid+
 (p.length>1?'<polygon points="'+x(p[0])+',172 '+line+' '+x(p.at(-1))+',172" fill="url(#chartFill)"/>':'')+
 '<polyline points="'+line+'" class="chart-line"/>'+p.map((v,i)=>'<circle tabindex="0" cx="'+x(v)+'" cy="'+y(v.score)+'" r="4" class="chart-dot" data-point="'+i+'"><title>'+esc(when(v.at)+' · '+fmt(v.score))+'</title></circle>').join('')+
 '<text x="56" y="198">'+esc(short(p[0].at))+'</text><text x="616" y="198" text-anchor="end">'+esc(short(p.at(-1).at))+'</text></svg><div class="chart-readout"><span class="legend-dot"></span><span id="chart-value">Public leaderboard · '+esc(fmt(p.at(-1).score))+' · '+esc(when(p.at(-1).at))+'</span></div></div>';
}
export function bindChart(points){
 const p=[...(points??[])].filter(v=>Number.isFinite(v.score)&&Number.isFinite(Date.parse(v.at))).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)).slice(-200);
 document.querySelectorAll('[data-point]').forEach(n=>{
  const update=()=>{const v=p[Number(n.dataset.point)];if(v)document.querySelector('#chart-value').textContent='Public leaderboard · '+fmt(v.score)+' · '+when(v.at)};
  n.addEventListener('focus',update);n.addEventListener('pointerenter',update);
 });
}
