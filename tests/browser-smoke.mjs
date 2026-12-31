// Optional browser smoke test. Install Playwright separately to run it.
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname,join} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve(process.env.TEST_DIST?'dist':'.');
const server=createServer(async(req,res)=>{
 try{
  const path=resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'));
  if(!path.startsWith(root+'/'))throw Error();
  res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'})[extname(path)]??'application/octet-stream');
  res.end(await readFile(path));
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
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
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 await page.goto(base+'/#configuration');
 await page.getByLabel('Concurrent workers').fill('0');
 await page.getByRole('button',{name:'Save local draft'}).click();
 assert.equal(await page.getByLabel('Concurrent workers').getAttribute('aria-invalid'),'true');
 await page.getByLabel('Concurrent workers').fill('4');
 await page.getByRole('button',{name:'Save local draft'}).click();
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('ko-config-v1')).concurrency),4);
 await page.reload();assert.equal(await page.getByLabel('Concurrent workers').inputValue(),'4');
 const fixture=JSON.parse(await readFile('tests/backend.fixture.json','utf8'));
 fixture.mode='live';fixture.exported_at_utc=new Date().toISOString();
 fixture.runtime={state:'paused',mode:'dispatch',last_exit:null};
 let cfg=JSON.parse(await page.evaluate(()=>localStorage.getItem('ko-config-v1'))),fail=false,actions=[];
 await page.route('http://127.0.0.1:8765/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname;
  const h={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,PUT,POST,OPTIONS'};
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:h});
  assert.equal(req.headers().authorization,'Bearer test-token');
  let body={ok:true};
  if(path==='/capabilities')body={mode:'dispatch',providers:{codex_exec:true,codex_api:false,chatgpt:false,textgenhub:false}};
  if(path==='/config'&&req.method()==='GET')body=cfg;
  if(path==='/config'&&req.method()==='PUT')cfg=req.postDataJSON();
  if(path==='/telemetry'){if(fail)return route.fulfill({status:503,headers:h});body=fixture;}
  if(['/start','/pause','/resume'].includes(path)){actions.push(path);fixture.runtime.state=path==='/pause'?'paused':'running';}
  return route.fulfill({json:body,headers:h});
 });
 await page.getByLabel('Runtime URL').fill('http://127.0.0.1:8765');
 await page.getByLabel('Session token').fill('test-token');
 await page.getByRole('button',{name:'Connect runtime'}).click();
 await page.getByRole('button',{name:'Apply to runtime'}).waitFor();
 await page.getByText('Live runtime',{exact:true}).waitFor();
 assert.equal(await page.locator('option[value="chatgpt"]').isDisabled(),true);
 assert.equal(await page.locator('option[value="codex_api"]').isDisabled(),true);
 await page.getByLabel('Concurrent workers').fill('3');
 await page.getByRole('button',{name:'Apply to runtime'}).click();
 await page.locator('#feedback').getByText('Configuration applied to runtime.').waitFor();
 assert.equal(cfg.concurrency,3);
 for(const a of ['Start','Pause','Resume']){await page.getByRole('button',{name:a,exact:true}).click();await page.locator('#feedback').getByText('Runtime action accepted.').waitFor();}
 assert.deepEqual(actions,['/start','/pause','/resume']);
 fail=true;await page.getByRole('button',{name:'Refresh dashboard'}).click();
 await page.getByText('Disconnected',{exact:true}).first().waitFor();
 await page.getByRole('link',{name:'Overview',exact:true}).click();
 await page.getByText('Refresh failed',{exact:true}).waitFor();
 assert.equal(await page.getByText(/Experiment 1 · auc/).count()>0,true);
 await page.close();
 console.log('Browser smoke passed at desktop, tablet and mobile widths.');
}finally{await browser.close();server.close();}
