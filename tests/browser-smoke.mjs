// Optional browser smoke test. Install Playwright separately to run it.
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname,join,relative,isAbsolute} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve(process.env.TEST_DIST?'dist':'.');
const server=createServer(async(req,res)=>{
 try{
  const path=resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'));
  const rel=relative(root,path);if(rel.startsWith('..')||isAbsolute(rel))throw Error();
  res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'})[extname(path)]??'application/octet-stream');
  res.end(await readFile(path));
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const localBase='http://127.0.0.1:'+server.address().port;
const base='http://localhost:'+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
const out=process.env.SCREENSHOT_DIR;
if(out)await mkdir(out,{recursive:true});
try{
 for(const [size,width,height] of [['desktop',1440,1000],['tablet',900,1100],['mobile',390,844]]){
  const page=await browser.newPage({viewport:{width,height}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base);
  await page.getByRole('button',{name:'Explore demo'}).click();
  await page.getByText('Demo workspace',{exact:true}).waitFor();
  for(const name of ['Overview','Intelligence','Agents','Experiments','Resources','Configuration','About']){
   if(name==='About')await page.locator('#about-link').click();
   else await page.getByRole('navigation',{name:'Workspace views'}).getByRole('link',{name,exact:true}).click();
   await page.getByRole('heading',{name:name==='About'?'About this project':name,exact:true,level:1}).waitFor();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,size+' '+name+' horizontal overflow');
   if(out)await page.screenshot({path:join(out,'after-'+size+'-'+name.toLowerCase()+'.jpg'),type:'jpeg',quality:85,fullPage:true});
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
 const ops=await browser.newPage({viewport:{width:1440,height:1000}});
 await ops.goto(base+'/#live-operations');
 await ops.getByRole('button',{name:'Explore synthetic demo'}).click();
 await ops.getByText('Synthetic demonstration',{exact:false}).first().waitFor();
 assert.equal(await ops.locator('.worker-card').count(),4);
 await ops.locator('.worker-card').first().getByRole('button',{name:'Inspect'}).click();
 await ops.getByRole('dialog').getByText('Application prompt',{exact:true}).waitFor();
 await ops.getByRole('button',{name:'Close',exact:true}).click();
 await ops.locator('[data-edge]').first().click();
 await ops.getByRole('dialog').getByText('Dependency',{exact:true}).waitFor();
 await ops.getByRole('button',{name:'Close',exact:true}).click();
 await ops.locator('.op-search').first().fill('Synthetic');
 await ops.locator('.worker-card').first().getByRole('button',{name:'Pause follow'}).click();
 await ops.getByText('Synthetic step 1 for fixture-1',{exact:true}).waitFor();
 await ops.evaluate(()=>window.scrollTo(0,0));
 if(out)await ops.screenshot({path:join(out,'after-desktop-live-operations.jpg'),type:'jpeg',quality:90,fullPage:true});
 await ops.close();
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 await page.goto(base+'/#configuration');
 await page.getByLabel('Concurrent workers').fill('0');
 await page.getByRole('button',{name:'Save draft'}).click();
 assert.equal(await page.getByLabel('Concurrent workers').getAttribute('aria-invalid'),'true');
 await page.getByLabel('Concurrent workers').fill('4');
 await page.getByRole('button',{name:'Save draft'}).click();
 assert.equal(await page.getByLabel('Concurrent workers').inputValue(),'4');
 assert.equal(await page.evaluate(()=>localStorage.getItem('ko-config-v1')),null);
 await page.reload();assert.equal(await page.getByLabel('Concurrent workers').inputValue(),'2');
 await page.close();
 const localPage=await browser.newPage({viewport:{width:1280,height:900}});
 localPage.on('dialog',d=>d.accept());
 const fixture=JSON.parse(await readFile('tests/backend.fixture.json','utf8'));
 fixture.mode='live';fixture.exported_at_utc=new Date().toISOString();
 fixture.runtime={state:'paused',mode:'dispatch',last_exit:null};
 let cfg={schemaVersion:'1.0.0',concurrency:4,pollSeconds:30,maxLaunches:12,workerSeconds:7200,remoteSlots:1,
  routes:[{role:'routine',provider:'codex_exec',model:'test-model',effort:'medium'}]},fail=false,actions=[],authorized=true;
 await localPage.route(localBase+'/api/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname;
  if(path==='/api/session')return route.fulfill(authorized?{json:{connected:true,csrfToken:'test-csrf'}}:{status:401,json:{}});
  if(req.method()!=='GET')assert.equal(req.headers()['x-csrf-token'],'test-csrf');
  let body={ok:true};
  if(path==='/api/provider-contract')body={credentialProviders:['deepseek','codex_api'],providers:{deepseek:{efforts:['low','high','max'],models:['deepseek-v4-pro']}}};
  if(path==='/api/credentials/status')body={configured:false};
  if(path==='/api/credentials/set') {assert.equal(req.postDataJSON().secret,'test-secret-key');body={configured:true};}
  if(path==='/api/credentials/test')body={valid:true};
  if(path==='/api/credentials/delete')body={configured:false};
  if(path==='/api/capabilities')body={mode:'dispatch',autostart:false,providers:{codex_exec:true,codex_api:false,deepseek:true,chatgpt:false,textgenhub:true}};
  if(path==='/api/operations')body={session:null,state:fixture.runtime.state,concurrency:cfg.concurrency};
  if(path==='/api/config'&&req.method()==='GET')body=cfg;
  if(path==='/api/config'&&req.method()==='PUT')cfg=req.postDataJSON();
  if(path==='/api/telemetry'){if(fail)return route.fulfill({status:503});body=fixture;}
  if(['/api/start','/api/pause','/api/resume'].includes(path)){actions.push(path);fixture.runtime.state=path==='/api/pause'?'paused':'running';}
  if(path==='/api/revoke')authorized=false;
  return route.fulfill({json:body});
 });
 await localPage.goto(localBase+'/#configuration');
 await localPage.getByRole('button',{name:'Apply to runtime'}).waitFor();
 await localPage.reload();
 await localPage.getByText('Runtime state · paused').waitFor();
 await localPage.getByRole('button',{name:'Apply to runtime'}).waitFor();
 assert.equal(await localPage.locator('option[value="chatgpt"]').isDisabled(),true);
 assert.equal(await localPage.locator('option[value="codex_api"]').isDisabled(),false);
 await localPage.locator('[data-action="credential-set"][data-provider="deepseek"]').click();
 await localPage.getByLabel('API key').fill('test-secret-key');
 await localPage.getByRole('button',{name:'Store credential'}).click();
 await localPage.locator('[data-action="credential-test"][data-provider="deepseek"]').click();
 await localPage.locator('#feedback').filter({hasText:'Connection verified'}).waitFor();
 assert.equal(await localPage.evaluate(()=>JSON.stringify(localStorage).includes('test-secret-key')),false);
 await localPage.locator('[data-action="credential-delete"][data-provider="deepseek"]').click();
 await localPage.locator('#feedback').filter({hasText:'No credential'}).waitFor();
 await localPage.getByRole('button',{name:'Add agent'}).click();
 const agent=localPage.locator('.agent-editor').last();
 await agent.getByLabel('Provider').selectOption('deepseek');
 await localPage.locator('.agent-editor').last().getByLabel('System prompt').fill('Check evidence');
 await localPage.getByRole('button',{name:'Assign role'}).click();
 await localPage.locator('.assignment-row').last().getByLabel('Assigned agent').selectOption('agent-1');
 await localPage.getByLabel('Authorize DeepSeek API').check();
 await localPage.getByRole('button',{name:'Add model pricing'}).click();
 const price=localPage.locator('.price-row').last();
 await price.getByLabel('Paid provider').selectOption('deepseek');
 await price.getByLabel('Model ID').fill('deepseek-v4-pro');
 await price.getByLabel('Input rate').fill('1000000');
 await price.getByLabel('Output rate').fill('1000000');
 await price.getByLabel('Provider budget').fill('500000');
 await localPage.getByLabel('Concurrent workers').fill('3');
 await localPage.getByRole('button',{name:'Apply to runtime'}).click();
 await localPage.locator('#feedback').getByText('Configuration applied to runtime.').waitFor();
 assert.equal(cfg.concurrency,3);
 assert.equal(cfg.routes[1].provider,'deepseek');
 assert.equal(cfg.routes[1].system_prompt,'Check evidence');
 assert.equal(cfg.studio.assignments['role-1'],'agent-1');
 for(const a of ['Start','Pause','Resume']){
  const response=localPage.waitForResponse(r=>new URL(r.url()).pathname==='/api/'+a.toLowerCase() && r.request().method()==='POST');
  await localPage.getByRole('button',{name:a,exact:true}).click();
  await response;
  await localPage.locator('#feedback').getByText('Runtime action accepted.').waitFor();
 }
 assert.deepEqual(actions,['/api/start','/api/pause','/api/resume']);
 await localPage.getByRole('navigation',{name:'Workspace views'}).getByRole('link',{name:'Configuration',exact:true}).click();
 await localPage.getByRole('button',{name:'Revoke trust'}).click();
 await localPage.getByText('Public read-only').count();
 await localPage.getByRole('button',{name:'Reconnect'}).click();
 await localPage.getByText('authorization required',{exact:false}).first().waitFor();
 await localPage.close();
 console.log('Browser smoke passed at desktop, tablet and mobile widths.');
}finally{await browser.close();server.close();}

