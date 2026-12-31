import test from 'node:test';
import assert from 'node:assert/strict';
import {isLocalDashboard, createLocalConnection} from '../connection.js';

const local = {protocol:'http:', hostname:'127.0.0.1'};
const publicSite = {protocol:'https:', hostname:'leweex95.github.io'};
test('public dashboard never probes local runtime', async () => {
  let calls=0;
  const c=createLocalConnection(publicSite, async()=>{calls++;});
  assert.equal(isLocalDashboard(publicSite),false);
  await assert.rejects(c.session());
  await assert.rejects(c.prepare('/api/config',{}));
  assert.equal(calls,0);
});
test('mutations renew session and attach CSRF without storing credentials', async () => {
  let calls=0;
  const c=createLocalConnection(local,async url=>{
    assert.equal(url,'/api/session');
    return {ok:true,json:async()=>({connected:true,csrfToken:'csrf'+(++calls)})};
  });
  const a=await c.prepare('/api/start',{method:'POST'});
  const b=await c.prepare('/api/config',{method:'PUT',body:'{}'});
  assert.equal(a.headers['X-CSRF-Token'],'csrf1');
  assert.equal(b.headers['X-CSRF-Token'],'csrf2');
  assert.equal(a.body,'{}');
});
test('expired authorization fails closed',async()=>{
  const c=createLocalConnection(local,async()=>({ok:false,status:401}));
  await assert.rejects(c.prepare('/api/start',{method:'POST'}),/Authorization required/);
});
