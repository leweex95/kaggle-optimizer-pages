import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {decodeSnapshot} from '../wire.js';
import {connectionState, defaultConfig, validateConfig} from '../telemetry.js';
const snapshot=JSON.parse(await readFile(new URL('./backend.fixture.json',import.meta.url)));
test('backend fixture renders without claiming live data',()=>{
 const d=decodeSnapshot(snapshot);
 assert.equal(connectionState(d),'fixture');
 assert.equal(d.incumbent.score,.76);
 assert.equal(d.resources.cpuCores,4);
 assert.ok(d.experiments.length);
});
test('reject unknown fields and malformed backend data',()=>{
 for(const bad of [{...snapshot,secret:'x'}, {...snapshot,schema_version:'2.0.0'},
  {...snapshot,agents:[{...snapshot.agents[0],prompt:'private'}]},
  {...snapshot,leaderboard:{...snapshot.leaderboard,history:[{observed_at_utc:'invalid'}]}}])
  assert.throws(()=>decodeSnapshot(bad));
});
test('control export round trip and route validation',()=>{
 const c=defaultConfig();
 assert.deepEqual(validateConfig(JSON.parse(JSON.stringify(c))),c);
 assert.throws(()=>validateConfig({...c,routes:[{...c.routes[0],provider:'unknown'}]}));
 assert.throws(()=>validateConfig({...c,routes:[{...c.routes[0],model:'sk-secret'}]}));
});
