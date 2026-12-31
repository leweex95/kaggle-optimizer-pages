import {mkdir,cp,rm,writeFile,readFile} from 'node:fs/promises';
import {validateTelemetry} from './telemetry.js';
const snapshot=JSON.parse(await readFile('data/telemetry.json','utf8'));
if(snapshot!==null){validateTelemetry(snapshot);if(snapshot.kind!=='snapshot')throw new Error('Public telemetry must be a snapshot');}
const fixture=validateTelemetry(JSON.parse(await readFile('data/fixture.json','utf8')));
if(fixture.kind!=='fixture')throw new Error('Example must be a fixture');
await rm('dist',{recursive:true,force:true});await mkdir('dist',{recursive:true});
for(const f of ['index.html','style.css','app.js','telemetry.js','wire.js','icons.js','ui.js','views.js','config-ui.js','connection.js','operations.js','data'])await cp(f,'dist/'+f,{recursive:true});
await writeFile('dist/.nojekyll','');

