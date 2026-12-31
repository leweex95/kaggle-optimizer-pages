// Convert the backend's allowlisted snake_case snapshot for display.
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const fields = (x, names) => object(x) && Object.keys(x).every(k=>names.split(' ').includes(k));
const arr = x => Array.isArray(x) && x.length <= 100000;
const date = x => typeof x === 'string' && Number.isFinite(Date.parse(x));
const number = x => x == null || typeof x === 'number' && Number.isFinite(x);
const text = x => x == null || typeof x === 'string' && x.length <= 160;
const allowed = (x, values) => x == null || values.includes(x);
export function decodeSnapshot(s) {
  const keys='schema_version competition exported_at_utc mode competition_status leaderboard incumbent experiments agents agents_scope provider_usage resources routing health intelligence_coverage runtime';
  if(!fields(s,keys)||s.schema_version!=='1.0.0'||!text(s.competition)||!date(s.exported_at_utc)||
    !['live','stale','disconnected','fixture'].includes(s.mode)||
    !fields(s.leaderboard,'observed_at_utc age_seconds top_scores history')||
    !arr(s.leaderboard.history)||!arr(s.leaderboard.top_scores)||!arr(s.experiments)||!arr(s.agents)||
    !arr(s.routing)||!arr(s.provider_usage)||!fields(s.resources,'scope cpu_cores gpu_count kaggle_cli_available max_concurrent_workers max_total_launches run_budget_minutes')||
    !fields(s.health,'leaderboard registry dispatcher strategic_summary strategic_updated_at_utc competitor_intelligence competitor_updated_at_utc')||
    !fields(s.competition_status,'leaderboard_status metric_direction deadline_utc')) throw Error('Invalid backend snapshot');
  const metrics = e => arr(e.metrics) && e.metrics.every(m=>fields(m,'name direction value uncertainty')&&text(m.name)&&text(m.direction)&&number(m.value)&&number(m.uncertainty));
  if(!s.experiments.every(e=>fields(e,'id status updated_at_utc execution_compliance scientific_validity promotion_status metrics') &&
      number(e.id)&&text(e.status)&&text(e.updated_at_utc)&&metrics(e)) ||
    !s.agents.every(a=>fields(a,'id status started_at_utc finished_at_utc role provider model effort') &&
      [a.id,a.status,a.started_at_utc,a.finished_at_utc,a.role,a.provider,a.model,a.effort].every(text)) ||
    !s.leaderboard.history.every(h=>fields(h,'observed_at_utc top_score status ranked_entries') && date(h.observed_at_utc)&&number(h.top_score)) ||
    !s.routing.every(r=>fields(r,'role provider model effort') && Object.values(r).every(text)) ||
    !s.provider_usage.every(r=>fields(r,'provider launches scope input_tokens output_tokens cost_usd') && number(r.launches)&&number(r.cost_usd)) ||
    (s.incumbent && (!fields(s.incumbent,'id status updated_at_utc execution_compliance scientific_validity promotion_status metrics')||!metrics(s.incumbent))) ||
    (s.intelligence_coverage && (!fields(s.intelligence_coverage,'notebooks discussions status observed_at_utc') ||
      !number(s.intelligence_coverage.notebooks)||!number(s.intelligence_coverage.discussions))) ||
    (s.runtime && !fields(s.runtime,'state mode last_exit'))) throw Error('Invalid backend fields');
  const score=e=>e?.metrics?.length===1 ? e.metrics[0].value ?? null : null;
  const state=v=>({succeeded:'complete',running:'running',queued:'queued',leased:'running',failed:'failed',cancelled:'failed'}[v]??'idle');
  const coverage=s.intelligence_coverage;
  const experiment=e=>({id:String(e.id),method:e.metrics.length===1 ? e.metrics[0].name : 'Registry experiment',
    state:e.promotion_status==='promoted'?'accepted':e.promotion_status==='rejected'?'rejected':state(e.status),
    score:score(e),delta:null,updatedAt:e.updated_at_utc,metrics:e.metrics,
    validity:e.scientific_validity, promotion:e.promotion_status, compliance:e.execution_compliance});
  const top=s.leaderboard.top_scores;
  if(!top.every(t=>fields(t,'rank score') && number(t.rank) && number(t.score))) throw Error('Invalid leaderboard entries');
  return {schemaVersion:'1.0.0',kind:s.mode==='fixture'?'fixture':'snapshot',generatedAt:s.exported_at_utc,
    competition:s.competition,sourceMode:s.mode,runtime:s.runtime??null,coverage,usage:s.provider_usage,
    routing:s.routing,healthDetails:s.health,competitionStatus:s.competition_status,
    leaderboardObservedAt:s.leaderboard.observed_at_utc, leaderboardAge:s.leaderboard.age_seconds,
    leaderboardTop:top,
    leaderboard:s.leaderboard.history.filter(h=>h.top_score!=null).map(h=>({at:h.observed_at_utc,score:h.top_score})),
    incumbent:{name:s.incumbent?'Experiment '+s.incumbent.id:'No verified incumbent',score:score(s.incumbent),
      rank:null,metrics:s.incumbent?.metrics??[],validity:s.incumbent?.scientific_validity,promotion:s.incumbent?.promotion_status},
    agents:s.agents.map(a=>({id:a.id,role:a.role??'Unknown',state:state(a.status),provider:a.provider??'Unknown',model:a.model??'Unknown',effort:a.effort??'Unknown',updatedAt:a.finished_at_utc??a.started_at_utc,startedAt:a.started_at_utc,finishedAt:a.finished_at_utc})),
    experiments:s.experiments.map(experiment),
    intelligence:[],resources:{activeWorkers:s.agents.filter(a=>['running','leased'].includes(a.status)).length,
      maxWorkers:s.resources.max_concurrent_workers??null,cpuCores:s.resources.cpu_cores,gpuCount:s.resources.gpu_count,
      kaggleCli:s.resources.kaggle_cli_available,maxLaunches:s.resources.max_total_launches,runBudgetMinutes:s.resources.run_budget_minutes,scope:s.resources.scope},
    budget:null,health:{state:s.mode==='disconnected'?'offline':s.health.registry==='unavailable'||s.health.dispatcher==='unavailable'?'degraded':
      s.health.registry==='available'&&s.health.dispatcher==='available'?'healthy':'unknown',
      message:'Registry '+s.health.registry+' · Dispatcher '+s.health.dispatcher}};
}
