// Browser verification against a synthetic same-origin SSE server.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,relative,isAbsolute} from 'node:path';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
const root=resolve(process.env.TEST_DIST?'dist':'.');
const fixture=JSON.parse(await readFile('tests/backend.fixture.json','utf8'));
fixture.mode='live';fixture.exported_at_utc=new Date().toISOString();
fixture.runtime={state:'running',mode:'continuous',last_exit:null};
const cfg={schemaVersion:'1.0.0',concurrency:4,pollSeconds:30,maxLaunches:12,workerSeconds:7200,remoteSlots:1,
 routes:[{role:'routine',provider:'codex_exec',model:'test-model',effort:'medium'}]};
try{
 for(const concurrency of [4,2]){
  cfg.concurrency=concurrency;
  let events=[], connections=[], clients=new Set(), timers=[];
  function add(kind,data){
   const event={id:events.length+1,timestamp:new Date().toISOString(),kind,data};events.push(event);
   for(const c of clients)c.write('id: '+event.id+'\ndata: '+JSON.stringify(event)+'\n\n');
  }
  add('session',{state:'running',fixture:true,concurrency});
  add('cycle',{cycle:'cycle-one',state:'running'});
  const server=createServer(async(req,res)=>{
   const u=new URL(req.url,'http://localhost'),p=u.pathname;
   const reply=o=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(o));};
   if(p==='/api/session')return reply({connected:true,csrfToken:'fixture-csrf'});
   if(p==='/api/config')return reply(cfg);
   if(p==='/api/provider-contract')return reply({schemaVersion:'1.0.0',credentialProviders:[],providers:{}});
   if(p==='/api/capabilities')return reply({mode:'continuous',providers:{codex_exec:true}});
   if(p==='/api/telemetry')return reply(fixture);
   if(p==='/api/operations')return reply({session:'synthetic',state:'running',fixture:true,concurrency,workerSeconds:7200,maxLaunches:12});
   if(p==='/api/operations/events'){
    connections.push(req.headers['last-event-id']??null);
    const after=Number(req.headers['last-event-id']||u.searchParams.get('after')||0);
    res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'});
    for(const e of events.filter(e=>e.id>after))res.write('id: '+e.id+'\ndata: '+JSON.stringify(e)+'\n\n');
    clients.add(res);req.on('close',()=>clients.delete(res));
    if(connections.length===1)timers.push(setTimeout(()=>res.end(),700));
    return;
   }
   try{
    const file=resolve(root,'.'+(p==='/'?'/index.html':p));const rel=relative(root,file);if(rel.startsWith('..')||isAbsolute(rel))throw Error();
    res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'})[extname(file)]||'application/octet-stream');
    res.end(await readFile(file));
   }catch{res.writeHead(404).end();}
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const page=await browser.newPage({viewport:concurrency===2?{width:390,height:844}:{width:1440,height:1000}});
  try{
   await page.goto('http://127.0.0.1:'+server.address().port+'/#live-operations');
   await page.getByText('Local synthetic fixture session',{exact:false}).waitFor();
   for(let i=0;i<concurrency;i++){
    const worker='worker-'+i;
    add('worker',{worker,state:i?'waiting':'running',task:'Synthetic '+i,provider:'Synthetic',model:'Fixture',
     effort:'medium',prompt:'Synthetic prompt',dependencies:i?['worker-0']:[],
     dependency_details:i?{'worker-0':'Synthetic decision'}:{}});
   }
   await page.locator('.worker-card').nth(concurrency-1).waitFor();
   add('prompt',{worker:'worker-0',field:'system',part:0,parts:1,message:'Application instructions'});
   add('chunk',{worker:'worker-0',message:'incremental response'});
   add('dependency',{worker:'worker-1',depends_on:'worker-0',artifact:'Reviewed evidence'});
   add('cost',{worker:'worker-0',estimated_micro_usd:100,actual_micro_usd:50});
   await page.getByText('incremental response',{exact:true}).waitFor();
   await page.locator('#op-history-search').fill('Reviewed evidence');
   await page.locator('#op-history').getByText('dependency',{exact:false}).first().waitFor();
   await page.locator('#op-history-search').fill('');
   add('log',{worker:'worker-0',message:'first output'});
   add('usage',{worker:'worker-0',input_tokens:15,output_tokens:4});
   await page.getByText('first output',{exact:true}).waitFor();
   await page.locator('.worker-card').first().getByRole('button',{name:'Inspect'}).click();
   await page.getByRole('dialog').getByText('Application instructions',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Close',exact:true}).click();
   await page.locator('[data-edge] .edge-hit').first().click();
   await page.getByRole('dialog').getByText('Reviewed evidence',{exact:false}).waitFor();
   await page.getByRole('button',{name:'Close',exact:true}).click();
   await page.waitForTimeout(4200);
   assert.ok(connections.some(Boolean),'reconnect should use Last-Event-ID');
   add('worker',{worker:'worker-0',state:'failed',result:'Synthetic failure'});
   await page.locator('.state-failed').waitFor();
   await page.reload();
   await page.locator('.state-failed').waitFor();
   assert.equal(await page.locator('.worker-card').count(),concurrency);
   add('cycle',{cycle:'cycle-two',state:'running'});
   add('worker',{worker:'new-agent',state:'running',task:'Second cycle'});
   await page.getByRole('heading',{name:'Second cycle'}).waitFor();
   await page.locator('#op-cycle').selectOption('cycle-one');
   await page.locator('.worker-card').nth(concurrency-1).waitFor();
   await page.locator('.op-search').first().fill('missing');
   await page.locator('.worker-card').first().getByText('No output reported.').waitFor();
  }finally{
   await page.close();for(const t of timers)clearTimeout(t);
   for(const c of clients)c.end();await new Promise(r=>server.close(r));
  }
 }
 console.log('Synthetic SSE browser tests passed.');
}finally{await browser.close();}
