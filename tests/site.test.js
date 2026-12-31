import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
test('site entry points and default disconnected snapshot',async()=>{
 const html=await readFile('index.html','utf8');
 for(const file of ['style.css','app.js']) {assert.ok(html.includes('./'+file));await access(file);}
 const app=await readFile('app.js','utf8');
 for(const view of ['Overview','Intelligence','Agents','Experiments','Resources','Configuration']) assert.ok(app.includes(view));
 assert.equal(JSON.parse(await readFile('data/telemetry.json','utf8')),null);
});
