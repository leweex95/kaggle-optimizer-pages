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
const route = obj({role:one('routine','research','audit'),
  provider:one('codex_exec','codex_api','chatgpt','textgenhub'),
  model:x=>typeof x==='string' && /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/.test(x) && !/^(sk-|ghp_|github_pat_)/i.test(x),
  effort:one('low','medium','high','xhigh','max','ultra')});
const range=(lo,hi)=>x=>Number.isSafeInteger(x)&&x>=lo&&x<=hi;
const configCheck = obj({schemaVersion:one(VERSION), concurrency:range(1,64), pollSeconds:range(5,30),
  maxLaunches:range(1,100000), workerSeconds:range(1,1000000000), remoteSlots:range(1,64),
  routes:x=>list(route,3)(x)&&x.some(r=>r.role==='routine')&&new Set(x.map(r=>r.role)).size===x.length});
export function validateConfig(x) { if (!configCheck(x)) throw new Error('Invalid configuration'); return x; }
export function localEndpoint(value) {
  const u = new URL(value);
  if (!['http:','https:'].includes(u.protocol) || !['localhost','127.0.0.1','[::1]'].includes(u.hostname) || u.username || u.password || u.search || u.hash) throw new Error('Use a loopback HTTP(S) URL without credentials or query');
  return u.href.replace(/\/$/,'');
}
