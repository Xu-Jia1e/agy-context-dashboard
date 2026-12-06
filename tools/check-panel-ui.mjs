// Production sidecar script under HTTP and an opaque sandboxed iframe. The
// iframe has no module CORS access; its fake SDK bridge serves synthetic data.
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {panelAppSource,panelPageSource} from '../sidecars/panel/panel-source.mjs';
import {trajectoryMetrics} from '../sidecars/panel/metrics.mjs';
const createTheme=createRequire(import.meta.url)('../compat/theme.cjs');
const repo=join(dirname(fileURLToPath(import.meta.url)),'..');
const preview=process.argv.includes('--preview');
const releaseVersion=JSON.parse(await readFile(join(repo,'plugin.json'),'utf8')).version;
const html=panelPageSource();
const code=panelAppSource(),requests=[],errors=[],results=[];
const id='11111111-1111-1111-1111-111111111111';
let prefs={language:'zh-CN',revision:1},metricsCalls=0,failMetrics=false,rate=38.7,collectionFixture=null,integrationFixture=null,relaunchCalls=[],overshootFixture=false;
const transcriptSample={version:1,status:'ready',complete:true,userTokens:100,assistantTokens:200,toolTokens:50,systemTokens:10,totalTokens:360,matchedSteps:4,compactionMarkers:1,imageSteps:0};
const sample=()=>({connection:'live',serverTime:new Date().toISOString(),quotaUpdatedAt:new Date().toISOString(),preferences:prefs,...(integrationFixture?{integration:integrationFixture}:{}),groups:[{id:'gemini',name:'Gemini',windows:{'5h':{available:true,remaining:.8,resetAt:new Date(Date.now()+3600000).toISOString()},weekly:{available:true,remaining:.75,resetAt:new Date(Date.now()+86400000).toISOString()}}}],speed:{transcriptStats:transcriptSample,...trajectoryMetrics({trajectory:{cascadeId:id,steps:[{type:'USER_INPUT'}],generatorMetadata:Array.from({length:23},(_,i)=>({chatModel:{modelDisplayName:'Gemini 3.8 Flash',streamingDuration:(100/rate)+'s',timeToFirstToken:'1.2s',usage:{messageId:'fixture-'+i,inputTokens:overshootFixture?526567:4975,cacheReadTokens:overshootFixture?0:14925,outputTokens:100,responseOutputTokens:100,cacheWriteTokens:0,apiProvider:'API_PROVIDER_GOOGLE_GEMINI'},chatStartMetadata:{contextWindowMetadata:{estimatedTokensUsed:overshootFixture?526667:20000,maxContextTokens:overshootFixture?512000:100000}}}}))}})}});
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost'),path=url.pathname;requests.push(path);
 if(path==='/api/metrics'||path==='/api/preferences'||path==='/api/relaunch-debug'){
  res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Access-Control-Allow-Headers','Content-Type');res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');
  if(req.method==='OPTIONS'){res.end();return;}
  res.setHeader('Content-Type','application/json');
  if(path==='/api/metrics'){metricsCalls++;res.statusCode=failMetrics?503:200;const snapshot=sample();if(collectionFixture){snapshot.collection=collectionFixture;if(collectionFixture.freshness==='unavailable')snapshot.speed=null;}res.end(JSON.stringify(failMetrics?{error:'Fixture unavailable'}:snapshot));return;}
  if(path==='/api/relaunch-debug'&&req.method==='POST'){relaunchCalls.push({at:Date.now()});res.end(JSON.stringify({scheduled:true,reason:'manual',pids:[12345]}));return;}
  if(req.method==='POST'){let text='';for await(const chunk of req)text+=chunk;prefs={...prefs,...JSON.parse(text),revision:prefs.revision+1};}
  res.end(JSON.stringify(prefs));return;
 }
 if(path==='/app.js'){res.setHeader('Content-Type','application/javascript');res.end(url.searchParams.has('v')?code:'throw new Error("Fixture stale unversioned script");');return;}
 if(path==='/styles.css'){res.setHeader('Content-Type','text/css');res.end(url.searchParams.has('v')?await readFile(join(repo,'sidecars/panel/styles.css')):'');return;}
 if(path==='/theme.css'){res.setHeader('Content-Type','text/css');res.end(createTheme().css(':root'));return;}
 if(path==='/preload.js'){res.setHeader('Content-Type','application/javascript');res.end(url.searchParams.has('sdk')?`window.sidecar={conversationId:${JSON.stringify(id)},fetch:(p,init)=>fetch(${JSON.stringify(base)}+p,init)};document.addEventListener('DOMContentLoaded',()=>document.body.style.background='#fafafa');`:'');return;}
 if(path==='/frame'){
  const inner=html.replace('<head>',`<head><base href="${base}/">`).replace('/preload.js','/preload.js?sdk');
  res.setHeader('Content-Type','text/html');res.end(`<iframe title="Dashboard sidecar" style="width:400px;height:640px;border:0" sandbox="allow-scripts" srcdoc="${inner.replaceAll('&','&amp;').replaceAll('"','&quot;')}"></iframe>`);return;
 }
 if(path==='/'){
  let content=url.searchParams.has('sync')?html.replace('<script defer src=','<script src='):html;
   if(preview||url.searchParams.has('preview')){const light=url.searchParams.get('theme')==='light';const header='<div class="panel-sticky-head" id="panel-sticky-head">';content=content.replace('</head>',`<style>:root{--background:${light?'#f5f6f8':'#16181c'};--foreground:${light?'#242830':'#e2e4e8'}}.preview-note{padding:6px 12px;border-bottom:1px solid var(--pulse-separator);font:12px sans-serif;color:var(--pulse-muted)}.preview-note a{color:inherit}</style></head>`).replace(header,`${header}<aside class="preview-note">侧栏本地预览 · 示例数据 · <a href="/?theme=dark">Dark</a> / <a href="/?theme=light">Light</a></aside>`);}
  res.setHeader('Content-Type','text/html');res.end(content);return;
 }
 // Intentionally no CORS-enabled module endpoints.
 res.writeHead(404);res.end();
});
await new Promise(r=>server.listen(preview?17913:0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}`;
if(preview){console.log('Side panel preview: '+base);await new Promise(()=>{});}
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const launchOpts=process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL,headless:true}:process.platform==='win32'&&!process.env.CI?{channel:'msedge',headless:true}:{headless:true};
const browser=await chromium.launch(launchOpts);
const assertPanelWidth=async(view)=>{
 const size=await view.locator('.widget').evaluate(widget=>{
  const doc=document.scrollingElement,box=widget.getBoundingClientRect();
  return {left:box.left,width:box.width,docWidth:doc.clientWidth,docOverflow:doc.scrollWidth-doc.clientWidth,widgetOverflow:widget.scrollWidth-widget.clientWidth};
 });
 const expectedWidth=size.docWidth>=820?Math.min(860,size.docWidth):size.docWidth;
 const expectedLeft=size.docWidth>=820?(size.docWidth-expectedWidth)/2:0;
 assert.ok(Math.abs(size.left-expectedLeft)<=1&&Math.abs(size.width-expectedWidth)<=1&&size.docOverflow<=1&&size.widgetOverflow<=1,JSON.stringify(size));
};
const assertCardFlow=async card=>{
 const flow=await card.evaluate(e=>({overflowY:getComputedStyle(e).overflowY,excess:e.scrollHeight-e.clientHeight}));
 assert.equal(flow.overflowY,'visible');
 assert.ok(flow.excess<=1,JSON.stringify(flow));
};
try{
 for(const mode of ['deferred','early-classic','opaque-iframe']){
  prefs={language:'zh-CN',revision:1};rate=38.7;
  const page=await browser.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+(mode==='opaque-iframe'?'/frame':mode==='early-classic'?'/?sync':''));
  const view=mode==='opaque-iframe'?page.frameLocator('iframe'):page;
  // Provider reference and unknown compaction must not change the fixture's
  // active 100K host window / 20% occupancy in either language.
  await view.locator('#strip-tps').waitFor();
  assert.equal(await view.locator('#panel-version').textContent(),'v'+releaseVersion);
  assert.equal(await view.locator('#panel-name').getAttribute('title'),'Antigravity Dashboard v'+releaseVersion);
  await view.locator('#strip-context').filter({hasText:'20%'}).waitFor();
  assert.equal(await view.locator('#context-tokens').textContent(),'20K / 100K toks');
  assert.equal(await view.locator('#context-rounds-pill').textContent(),'1 轮 · 1 步');
  assert.match(await view.locator('#context-rounds-pill').getAttribute('title'),/1 轮用户输入 · 1 个轨迹步骤/);
  assert.ok((await view.locator('#context-tab').getAttribute('title')||'').includes('1 轮'));
  assert.equal(await view.locator('#context-provider-limit,#context-compaction-limit,#context-host-limit,#context-note,#transcript-details').count(),0,'Compact context omits duplicate capacities and diagnostic prose');
  await view.locator('#strip-tps').filter({hasText:'38.7'}).waitFor();
  assert.deepEqual(await view.locator('.metric-label span').allTextContents(),['速度','Token · 缓存','额度','上下文']);
  assert.ok(await view.locator('#strip-tps').evaluate(e=>parseFloat(getComputedStyle(e).fontSize))>=18);
  assert.equal(await view.locator('#strip-cache').textContent(),'75.0%');assert.equal(await view.locator('#strip-quota').textContent(),'80.0%');assert.equal(await view.locator('#strip-quota-unit').textContent(),'5h');assert.match(await view.locator('#strip-quota-sub').textContent()||'',/^周 75% · (?:1h0m|59m)$/);assert.equal(await view.locator('#strip-context').textContent(),'20%');
  assert.equal(await view.locator('#cache-rate').textContent(),'75.0%');
  assert.equal(await view.locator('#cache-card .hero-label').textContent(),'Token · 缓存');
  assert.equal(await view.locator('#cache-card .rate-pill').textContent(),'缓存命中率：75.0%');
  assert.equal(await view.locator('#five-balance').textContent(),'80.0%');assert.equal(await view.locator('#week-balance').textContent(),'75.0%');
  assert.equal(await view.locator('#context-card #five-details,#context-card #week-details,#context-card #panel-active-group,#context-card #panel-quota-siblings,#host-i18n-row').count(),0,'Context card must exclude quota and duplicate host-i18n controls');
   assert.equal(await view.locator('#speed-card').isVisible(),true,'Default view shows statistics, not an empty hover prompt');
  for(const name of ['cache','quota','context','speed']){
   await view.locator(`[data-card=${name}]`).click();assert.equal(await view.locator(`#${name}-card`).isVisible(),true);
   if(name==='context')assert.equal(await view.locator('#context-rounds-pill .rounds-pill-chevron').isVisible(),true);
   await page.mouse.move(0,0);await page.waitForTimeout(250);assert.equal(await view.locator(`#${name}-card`).isVisible(),true,'Selection remains after pointer leaves');
    await assertPanelWidth(view);await assertCardFlow(view.locator(`#${name}-card`));
  }
  await view.locator('#speed-tab').focus();await page.keyboard.press('ArrowRight');assert.equal(await view.locator('#cache-tab').getAttribute('aria-selected'),'true');
  await page.keyboard.press('ArrowRight');assert.equal(await view.locator('#quota-tab').getAttribute('aria-selected'),'true');
  await page.keyboard.press('End');assert.equal(await view.locator('#context-tab').getAttribute('aria-selected'),'true');
   const viewport=page.viewportSize();
   const iframe=page.locator('iframe');
   if(mode==='opaque-iframe')await iframe.evaluate(e=>{e.style.width='320px';e.style.height='340px';});
   else await page.setViewportSize({width:320,height:340});
  await view.locator('#quota-tab').click();
   await assertPanelWidth(view);await assertCardFlow(view.locator('#quota-card'));
   const panelBox=mode==='opaque-iframe'?await iframe.boundingBox():{x:0,y:0};
   const docScroll=()=>view.locator('html').evaluate(()=>document.scrollingElement.scrollTop);
   await page.mouse.move(panelBox.x+160,panelBox.y+300);
   await page.mouse.wheel(0,500);
   await view.locator('html').evaluate(()=>new Promise((resolve,reject)=>{
    if(document.scrollingElement.scrollTop>0){resolve();return;}
    const timer=setTimeout(()=>reject(new Error('Wheel did not scroll the panel document')),1500);
    window.addEventListener('scroll',()=>{clearTimeout(timer);resolve();},{once:true});
   }));
   assert.ok(await docScroll()>0);
   assert.equal(await view.locator('.panel-sticky-head').evaluate(e=>e.getBoundingClientRect().top),0);
   const scrollAfterSelection=await view.locator('html').evaluate(()=>{
    const doc=document.scrollingElement;
    document.getElementById('quota-tab').click();const afterSame=doc.scrollTop;
    document.getElementById('context-tab').click();return {afterSame,afterSwitch:doc.scrollTop};
   });
   assert.ok(scrollAfterSelection.afterSame>0,`${mode}: selecting the active card preserves document scroll`);
   assert.equal(scrollAfterSelection.afterSwitch,0,`${mode}: switching cards resets document scroll`);
   await assertCardFlow(view.locator('#context-card'));
   if(mode==='opaque-iframe')await iframe.evaluate(e=>{e.style.width='400px';e.style.height='640px';});
   else await page.setViewportSize(viewport);
  if(mode==='opaque-iframe'){
   assert.equal(await view.locator('html').evaluate(()=>self.origin),'null');
    assert.equal(await view.locator('body').evaluate(e=>getComputedStyle(e).backgroundColor===getComputedStyle(document.querySelector('.panel-sticky-head')).backgroundColor),true,'SDK inline body background follows the sticky header theme');
  }
  await mkdir(join(repo,'.data/sidebar-design'),{recursive:true});
   for(const name of ['speed','cache','quota','context']){await view.locator(`[data-card=${name}]`).click();await page.waitForTimeout(180);await page.screenshot({path:join(repo,`.data/sidebar-design/${mode}-${name}-zh.png`)});}
  rate=51.2;await view.locator('#refresh-button').click();await view.locator('#strip-tps').filter({hasText:'51.2'}).waitFor();
  collectionFixture={state:'limited',code:'budget-exceeded',kind:'projected-json',freshness:'unavailable'};
  await view.locator('#refresh-button').click();await view.locator('#strip-model').filter({hasText:'统计受限'}).waitFor();
  assert.equal(await view.locator('#strip-tps').textContent(),'—');assert.equal(await view.locator('#five-balance').textContent(),'80.0%');
  assert.equal(await view.locator('#context-rounds-pill').isVisible(),false);
  assert.equal(await view.locator('#context-submeta-row').isVisible(),false);
  assert.equal(await view.locator('#health-note').evaluate(e=>e.classList.contains('warning')),true);
  collectionFixture={...collectionFixture,freshness:'saved'};await view.locator('#refresh-button').click();
  await view.locator('#strip-model').filter({hasText:'上次完整统计'}).waitFor();assert.equal(await view.locator('#strip-tps').textContent(),'51.2');
  collectionFixture=null;await view.locator('#refresh-button').click();await view.locator('#strip-model').filter({hasText:'Gemini'}).waitFor();
  const installed=await view.locator('html').evaluate(()=>window.__agPulsePanelInstalled);assert.equal(installed,true);
  results.push({mode,tokens:true,context:true,language:true,manualRefresh:true});await page.close();
 }
 for(const width of [280,360,440]){
  const page=await browser.newPage({viewport:{width,height:800}});page.on('pageerror',e=>errors.push(e.message));prefs={language:'zh-CN',revision:1};
  await page.goto(base);await page.locator('#strip-tps').filter({hasText:'51.2'}).waitFor();
   await assertPanelWidth(page);
  const header=await page.locator('.widget-header').evaluate(element=>{
   const rect=element.getBoundingClientRect();
   const parts=[...element.querySelectorAll('.brand>.icon,#panel-name,#connection-dot,#panel-version,#refresh-button')]
    .filter(node=>getComputedStyle(node).display!=='none'&&!node.hidden).map(node=>{
     const box=node.getBoundingClientRect();return {name:node.id||'brand-icon',left:box.left,right:box.right,top:box.top,bottom:box.bottom,width:box.width};
    });
   return {left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom,parts};
  });
  for(const part of header.parts){assert.ok(part.width>0,`${width}px header ${part.name} is not squeezed away`);assert.ok(part.left>=header.left&&part.right<=header.right,`${width}px header ${part.name} stays inside`);assert.ok(part.top>=header.top&&part.bottom<=header.bottom);}
  for(let i=1;i<header.parts.length;i++)assert.ok(header.parts[i-1].right<=header.parts[i].left+.5,`${width}px header controls must not overlap`);
  assert.equal(await page.locator('#panel-version').isVisible(),width===440,'Badge gives its space back to controls in narrow panels');
  assert.equal(await page.locator('#panel-name').getAttribute('title'),'Antigravity Dashboard v'+releaseVersion,'Hidden badge remains discoverable through the title');
   for(const name of ['speed','cache','quota','context']){await page.locator(`[data-card=${name}]`).click();await assertPanelWidth(page);assert.equal(await page.locator(`#${name}-card`).evaluate(e=>e.scrollWidth<=e.clientWidth+1),true,`${width}px ${name}-card fits without horizontal overflow`);}
  const badgeColor=()=>page.locator('#panel-version').evaluate(node=>getComputedStyle(node).backgroundColor);
  const beforeTheme=await badgeColor();
  await page.evaluate(()=>{const style=document.documentElement.style;style.setProperty('--background','#f7f0e4');style.setProperty('--foreground','#30241d');style.setProperty('--primary','#985322');});
  await page.waitForFunction(color=>getComputedStyle(document.getElementById('panel-version')).backgroundColor!==color,beforeTheme);
  assert.equal(await page.locator('html').getAttribute('data-pulse-theme'),'light');
  const lightBadge=await badgeColor();
  await page.evaluate(()=>{const style=document.documentElement.style;style.setProperty('--background','#201b18');style.setProperty('--foreground','#f4e8df');style.setProperty('--primary','#db8e59');});
  await page.waitForFunction(color=>getComputedStyle(document.getElementById('panel-version')).backgroundColor!==color,lightBadge);
  assert.equal(await page.locator('html').getAttribute('data-pulse-theme'),'dark');
   await assertPanelWidth(page);
  await page.waitForTimeout(180); // Capture the settled host-theme transition.
  await page.screenshot({path:join(repo,`.data/sidebar-design/width-${width}.png`)});await page.close();
 }
  const previewPage=await browser.newPage({viewport:{width:280,height:340}});
  previewPage.on('pageerror',e=>errors.push(e.message));
  await previewPage.goto(base+'/?preview');
  await previewPage.locator('#quota-tab').click();
  const previewLayout=await previewPage.locator('.preview-note').evaluate(note=>{
   document.scrollingElement.scrollTop=24;
   const head=note.closest('.panel-sticky-head'),toolbar=head.querySelector('.widget-header');
   return {scroll:document.scrollingElement.scrollTop,top:head.getBoundingClientRect().top,noteBottom:note.getBoundingClientRect().bottom,toolbarTop:toolbar.getBoundingClientRect().top};
  });
  assert.ok(previewLayout.scroll>0&&previewLayout.top===0&&previewLayout.noteBottom<=previewLayout.toolbarTop,JSON.stringify(previewLayout));
  await previewPage.screenshot({path:join(repo,'.data/sidebar-design/short-preview.png')});
  await previewPage.close();
  const page=await browser.newPage();page.on('pageerror',e=>errors.push(e.message));prefs={language:'zh-CN',revision:1};failMetrics=true;
 await page.goto(base);await page.waitForFunction(()=>document.getElementById('health-note').textContent.length>0);
 failMetrics=false;rate=61.3;await page.locator('#strip-tps').filter({hasText:'61.3'}).waitFor();
 // A duplicate script must not start another poll/listener tree.
 const appUrl=await page.locator('script[src*="/app.js"]').getAttribute('src');await page.addScriptTag({url:base+appUrl});await page.waitForTimeout(300);
 const before=metricsCalls;rate=62.4;await page.locator('#refresh-button').click();await page.locator('#strip-tps').filter({hasText:'62.4'}).waitFor();
 assert.equal(metricsCalls-before,1);assert.deepEqual(errors,[]);
 assert.equal(requests.some(p=>['/format.mjs','/i18n.js','/theme.js'].includes(p)),false);
 await mkdir(join(repo,'.data/issue11'),{recursive:true});await page.screenshot({path:join(repo,'.data/issue11/panel-regression.png')});
 // Verify missing-debug-port relaunch controls render unclipped, persist autoRelaunchDebug, localize, and vanish cleanly on mount.
  await page.setViewportSize({width:280,height:340});
 integrationFixture={state:'reconnecting',mode:'runtime',reason:'missing-debug-port',message:'Antigravity debug port unavailable',windows:0,checkedAt:new Date().toISOString()};
 await page.locator('#refresh-button').click();
 await page.locator('#relaunch-debug-button').waitFor({state:'visible'});
 await page.locator('#auto-relaunch-toggle').waitFor({state:'visible'});
  assert.equal(await page.locator('#relaunch-debug-button').evaluate(e=>e.getBoundingClientRect().bottom>document.documentElement.clientHeight),true,'Footer action starts below the fold');
  const footerScroll=await page.evaluate(()=>{
   const doc=document.scrollingElement;
   return doc.scrollHeight-doc.clientHeight-doc.scrollTop-2;
  });
  assert.ok(footerScroll>0);
  await page.mouse.move(140,300);await page.mouse.wheel(0,footerScroll);
  await page.waitForFunction(()=>document.scrollingElement.scrollTop>0&&document.getElementById('auto-relaunch-toggle').getBoundingClientRect().bottom<=document.documentElement.clientHeight);
  await assertPanelWidth(page);
 const actionBox=await page.evaluate(()=>{
   const note=document.getElementById('integration-note'),head=document.getElementById('panel-sticky-head').getBoundingClientRect();
   const nr=note.getBoundingClientRect(),bottom=Math.min(nr.bottom,document.documentElement.clientHeight);
   const reachable=id=>{const r=document.getElementById(id).getBoundingClientRect();return r.top>=Math.max(head.bottom,nr.top)&&r.bottom<=bottom;};
   const refresh=document.getElementById('refresh-button'),control=refresh.getBoundingClientRect();
   return {noteHeight:nr.height,noteOverflow:note.scrollHeight>note.clientHeight+1,stickyTop:head.top,headerOperable:control.top>=0&&refresh.contains(document.elementFromPoint(control.left+control.width/2,control.top+control.height/2)),btnInside:reachable('relaunch-debug-button'),chkInside:reachable('auto-relaunch-toggle'),hasAction:note.classList.contains('has-action'),hasWarning:note.classList.contains('warning')};
 });
 assert.equal(actionBox.hasAction,true);assert.equal(actionBox.hasWarning,true);
 assert.ok(actionBox.noteHeight>36,'missing-debug-port action block must expand beyond 36px');
  assert.equal(actionBox.noteOverflow,false);assert.equal(actionBox.stickyTop,0);assert.equal(actionBox.headerOperable,true);
  assert.equal(actionBox.btnInside,true);assert.equal(actionBox.chkInside,true);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await page.screenshot({path:join(repo,'.data/sidebar-design/short-footer.png')});
 assert.equal(await page.locator('#auto-relaunch-toggle').isChecked(),true);
 await page.locator('#auto-relaunch-toggle').click();
 await page.waitForFunction(async()=>{const p=await(await fetch('/api/preferences')).json();return p.autoRelaunchDebug===false;});
 assert.equal(prefs.autoRelaunchDebug,false);
 assert.equal(await page.locator('#auto-relaunch-toggle').isChecked(),false);
 await page.locator('#auto-relaunch-toggle').click();
 await page.waitForFunction(async()=>{const p=await(await fetch('/api/preferences')).json();return p.autoRelaunchDebug===true;});
 assert.equal(prefs.autoRelaunchDebug,true);
 assert.equal(await page.locator('#auto-relaunch-toggle').isChecked(),true);
 await page.locator('#relaunch-debug-button').filter({hasText:'一键重启并恢复状态栏'}).waitFor();
 await page.locator('#relaunch-debug-button').click();
 await page.waitForFunction(()=>!document.getElementById('relaunch-debug-button')?.disabled&&document.getElementById('relaunch-debug-status')?.textContent.includes('重启'));
 assert.equal(relaunchCalls.length,1);
 integrationFixture={state:'mounted',mode:'runtime',message:'ok',windows:1,checkedAt:new Date().toISOString()};
 overshootFixture=true;
 await page.locator('#refresh-button').click();
 await page.waitForFunction(()=>{const n=document.getElementById('integration-note');return n.childNodes.length===0&&getComputedStyle(n).display==='none';});
 await page.locator('#context-tab').click();
 await page.locator('#context-tokens').filter({hasText:'526.7K / 512K toks'}).waitFor();
 assert.equal(await page.locator('#strip-context').textContent(),'100%');
 assert.equal(await page.locator('#context-summary').textContent(),'100% 已用');
 assert.match(await page.locator('#context-summary').getAttribute('title')||'',/103%/);
 // Composition segments use twelve distinct palette colors (#196), not host-accent mixes.
 const segPalette=await page.evaluate(()=>{
  const keys=['chat','tool','system','rules','skills','subagents','plugins','mcp','thinking','reply','assistant','other'];
  const classes={chat:'chatMessages',tool:'tools',system:'systemPrompt',rules:'rules',skills:'skills',subagents:'subagents',plugins:'plugins',mcp:'mcpTools',thinking:'thinking',reply:'reply',assistant:'assistant',other:'other'};
  const style=getComputedStyle(document.documentElement);
  const vars=Object.fromEntries(keys.map(k=>[k,style.getPropertyValue(`--pulse-seg-${k}`).trim()]));
  const rendered=Object.fromEntries(keys.map(k=>{const el=document.createElement('i');el.className=`composition-seg-${classes[k]}`;document.body.append(el);const color=getComputedStyle(el).backgroundColor;el.remove();return [k,color];}));
  return {vars,rendered};
 });
 assert.equal(new Set(Object.values(segPalette.vars)).size,12,'Theme must expose twelve distinct segment colors');
 assert.equal(new Set(Object.values(segPalette.rendered)).size,12,'Panel composition segments must render twelve distinct colors');
 assert.deepEqual(errors,[]);
 await page.close();
 console.log(JSON.stringify({checks:results,automaticRecovery:true,duplicateInitSafe:true,missingDebugPortUi:true,overWindowCapUi:true,moduleRequests:0,pageErrors:errors}));
}finally{await browser.close();await new Promise(r=>server.close(r));}
