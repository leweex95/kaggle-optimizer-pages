import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateTelemetry,connectionState,validateConfig,defaultConfig,localEndpoint} from '../telemetry.js';
const fixture=JSON.parse(await readFile(new URL('../data/fixture.json',import.meta.url)));
test('fixture validates and is never live',()=>{
 assert.equal(validateTelemetry(fixture),fixture);
 assert.equal(connectionState(fixture),'fixture');
});
test('freshness distinguishes snapshots, stale and disconnected',()=>{
 const d={...fixture,kind:'snapshot'}, at=Date.parse(d.generatedAt);
 assert.equal(connectionState(d,at),'live');
 assert.equal(connectionState(d,at+300001),'stale');
 assert.equal(connectionState(d,at-60001),'stale');
 assert.equal(connectionState(null),'disconnected');
});
test('reject unsupported, extra and malformed fields',()=>{
 for(const bad of [{...fixture,schemaVersion:'2.0.0'},{...fixture,token:'secret'},
 {...fixture,agents:[{...fixture.agents[0],prompt:'private'}]},
 {...fixture,leaderboard:[{at:'invalid',score:1}]},{...fixture,budget:{...fixture.budget,spent:-1}},
 {...fixture,resources:{...fixture.resources,activeWorkers:1.2}}]) assert.throws(()=>validateTelemetry(bad));
});
test('configuration validates bounds and unique roles',()=>{
 const c=defaultConfig();assert.equal(validateConfig(c),c);
 for(const bad of [{...c,concurrency:0},{...c,pollSeconds:1},{...c,routes:[...c.routes,...c.routes]},
 {...c,budget:{...c.budget,limit:-1}},{...c,token:'secret'}]) assert.throws(()=>validateConfig(bad));
});
test('runtime endpoints are loopback only',()=>{
 assert.equal(localEndpoint('http://127.0.0.1:8765/'),'http://127.0.0.1:8765');
 for(const url of ['https://example.com','http://localhost.evil.test','http://user@localhost','http://localhost/?token=x','file:///tmp/x']) assert.throws(()=>localEndpoint(url));
});
