import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {decodeSnapshot} from '../wire.js';
import {metricInfo,chart} from '../ui.js';
import {overview,experiments} from '../views.js';
import {providerAllowed} from '../config-ui.js';
const fixture=JSON.parse(await readFile(new URL('./backend.fixture.json',import.meta.url)));
test('public leaderboard and incumbent validation metrics stay separate',()=>{
 const d=decodeSnapshot(fixture);
 assert.equal(d.leaderboardTop[0].score,.82);
 assert.equal(d.incumbent.score,.76);
 assert.equal(metricInfo(d.incumbent).name,'auc');
 assert.equal(d.incumbent.rank,null);
 assert.equal(d.experiments[0].delta,null);
 assert.equal(d.experiments[0].metrics[0].uncertainty,null);
});
test('multiple metrics are never silently reduced to the first score',()=>{
 const f=structuredClone(fixture);
 f.incumbent.metrics.push({name:'rmse',direction:'minimize',value:.2,uncertainty:null});
 const d=decodeSnapshot(f);
 assert.equal(d.incumbent.score,null);
 assert.equal(metricInfo(d.incumbent).name,'Multiple metrics');
});
test('unreported data stays unavailable and text is escaped',()=>{
 const d=decodeSnapshot(fixture);
 const html=overview({mode:'snapshot',data:{...d,competition:'<script>'},freshness:'live'});
 assert.ok(!html.includes('<script>'));
 assert.ok(html.includes('Not reported'));
 assert.ok(chart([]).includes('No score history'));
 assert.ok(experiments({data:d},'rejected').includes('No experiments reported'));
});
test('provider capability checks default paid and unsupported providers to unavailable',()=>{
 assert.equal(providerAllowed('codex_exec',null),true);
 assert.equal(providerAllowed('codex_api',null),false);
 assert.equal(providerAllowed('codex_api',{providers:{codex_api:true}}),true);
 assert.equal(providerAllowed('chatgpt',{providers:{chatgpt:true}}),false);
 assert.equal(providerAllowed('textgenhub',null),false);
});
