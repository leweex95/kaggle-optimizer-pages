// Shared wire contract. Unknown fields are rejected before rendering.
export const VERSION = '1.0.0';
const str = x => typeof x === 'string' && x.length > 0 && x.length <= 160;
const num = x => typeof x === 'number' && Number.isFinite(x);
const nonneg = x => num(x) && x >= 0;
const int = x => Number.isSafeInteger(x) && x >= 0;
const date = x => str(x) && Number.isFinite(Date.parse(x));
const one = (...values) => x => values.includes(x);
const list = (check, max=2000) => x => Array.isArray(x) && x.length <= max && x.every(check);
const optional = check => Object.assign(x => x == null || check(x), {optional:true});
const obj = shape => x => x !== null && typeof x === 'object' && !Array.isArray(x) &&
  Object.keys(x).every(k => Object.hasOwn(shape,k)) &&
  Object.entries(shape).every(([k,check]) => (check.optional && !(k in x)) || check(x[k]));
const point = obj({at:date, score:num, rank:optional(int)});
const agent = obj({id:str, role:str, state:one('running','idle','queued','failed','complete'), provider:str, model:str, effort:str, updatedAt:date});
const experiment = obj({id:str, method:str, state:one('queued','running','accepted','rejected','failed'), score:optional(num), delta:optional(num), updatedAt:date});
const signal = obj({id:str, category:one('leaderboard','notebook','discussion','research'), title:str, observedAt:date});
const telemetry = obj({schemaVersion:one(VERSION), kind:one('snapshot','fixture'), generatedAt:date,
  competition:str, leaderboard:list(point), incumbent:obj({name:str, score:optional(num), rank:optional(int)}),
  agents:list(agent), experiments:list(experiment), intelligence:list(signal),
  resources:obj({activeWorkers:int, maxWorkers:int, cpuPercent:optional(nonneg), memoryPercent:optional(nonneg)}),
  budget:obj({currency:one('USD','EUR'), spent:nonneg, limit:nonneg}),
  health:obj({state:one('healthy','degraded','offline'), message:str})});
export function validateTelemetry(x) { if (!telemetry(x)) throw new Error('Invalid or unsupported telemetry schema'); return x; }
export function connectionState(data, now=Date.now(), staleAfter=300000) {
  if (!data) return 'disconnected';
  if (data.kind === 'fixture') return 'fixture';
  if (data.sourceMode === 'disconnected') return 'disconnected';
  if (data.sourceMode === 'stale') return 'stale';
  const age = now - Date.parse(data.generatedAt);
  return age < -60000 || age > staleAfter ? 'stale' : 'live';
}
export const defaultConfig = () => ({schemaVersion:VERSION, concurrency:2, pollSeconds:30,
  maxLaunches:12, workerSeconds:7200, remoteSlots:1,
  routes:[{role:'routine', provider:'codex_exec', model:'configured-supported-economical-model', effort:'medium'}]});
const key=x=>typeof x==='string' && /^[A-Za-z0-9_-]{1,80}$/.test(x);
const model=x=>typeof x==='string' && /^[A-Za-z0-9][A-Za-z0-9._:/ -]{0,127}$/.test(x) && !/^(sk-|ghp_|github_pat_)/i.test(x);
const range=(lo,hi)=>x=>Number.isSafeInteger(x)&&x>=lo&&x<=hi;
const providers={codex_exec:['low','medium','high','xhigh'],codex_api:['low','medium','high','xhigh'],
 deepseek:['low','high','max'],textgenhub:['low','medium','high','xhigh','max','ultra']};
const route=obj({role:key,provider:one(...Object.keys(providers)),model,effort:one('low','medium','high','xhigh','max','ultra'),
 agent_id:optional(key),system_prompt:optional(x=>typeof x==='string'&&x.length<=16000),enabled:optional(x=>typeof x==='boolean')});
function checkConfig(x,nested=false){
 const base={schemaVersion:one(VERSION),concurrency:range(1,64),pollSeconds:range(5,30),maxLaunches:range(1,100000),
 workerSeconds:range(1,1000000000),remoteSlots:range(1,64),routes:list(route,32)};
 const shape=obj({...base,studio:optional(v=>v&&typeof v==='object'&&!Array.isArray(v)&&
   Object.keys(v).every(k=>['assignments','limits','presets','paid'].includes(k))&&
   (!v.paid||(Array.isArray(v.paid.authorizedProviders)&&v.paid.authorizedProviders.every(p=>['codex_api','deepseek'].includes(p))&&
    v.paid.prices&&Object.entries(v.paid.prices).every(([k,p])=>/^(codex_api|deepseek):[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/.test(k)&&
    ['input','output','budget'].every(n=>range(1,Number.MAX_SAFE_INTEGER)(p[n])))))&&
   (!v.assignments||Object.entries(v.assignments).every(([k,a])=>key(k)&&key(a)))&&
   (!v.limits||Object.entries(v.limits).every(([k,a])=>k==='budgets'?Object.entries(a).every(([p,n])=>['codex_api','deepseek'].includes(p)&&range(1,Number.MAX_SAFE_INTEGER)(n)):
     ['max_input_tokens','max_output_tokens','timeout_seconds','retries'].includes(k)&&range(k==='retries'?0:1,Number.MAX_SAFE_INTEGER)(a)))&&
   (!v.presets||(!nested&&Array.isArray(v.presets)&&v.presets.length<=12&&new Set(v.presets.map(p=>p.name)).size===v.presets.length&&
    v.presets.every(p=>obj({name:x=>typeof x==='string'&&/^[A-Za-z0-9 _-]{1,60}$/.test(x),config:x=>checkConfig(x,true)})(p)))) )});
 if(!shape(x)||!x.routes.length||!x.routes.some(r=>r.enabled!==false))return false;
 const ids=x.routes.map(r=>r.agent_id??r.role),roles=x.routes.map(r=>r.role);
 return new Set(ids).size===ids.length&&new Set(roles).size===roles.length&&
  x.routes.every(r=>providers[r.provider].includes(r.effort)&&(r.provider!=='deepseek'||['deepseek-flash','deepseek-v4-pro'].includes(r.model)))&&
  Object.values(x.studio?.assignments??{}).every(a=>x.routes.some(r=>r.role===a&&r.enabled!==false));
}
export function validateConfig(x) { if (!checkConfig(x)) throw new Error('Invalid configuration'); return x; }
export function localEndpoint(value) {
  const u = new URL(value);
  if (!['http:','https:'].includes(u.protocol) || !['localhost','127.0.0.1','[::1]'].includes(u.hostname) || u.username || u.password || u.search || u.hash) throw new Error('Use a loopback HTTP(S) URL without credentials or query');
  return u.href.replace(/\/$/,'');
}
