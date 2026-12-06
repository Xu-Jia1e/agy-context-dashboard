import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';

// Execute the real sidecar/preview main.mjs entrypoint with inert host, disk and
// transport adapters. No installed application or personal statistics are touched.
async function entryFixture(host,url,mode='selection'){
  const {SourceTextModule,SyntheticModule,createContext}=await import('node:vm');
  const {readFile}=await import('node:fs/promises');
  const state={owned:true,diskReads:0,predicates:[],metricsInputs:[],relaunchCalls:[],prefs:{language:null,revision:0},rejectPrefWrite:false};
  const apis=new Map();let snapshot,http,uiOptions;
  class Owner{token='fixture';startedAt=1;async claim(){return true;}owns(){return state.owned;}async isOwner(){return state.owned;}watch(){}stop(){state.owned=false;}}
  class Store{constructor(_client,options){state.store=this;state.predicates.push(options.owns);}async snapshot(input){state.metricsInputs.push(input);return {connection:'live'};}dispose(){}}
  class Ui{health={state:'waiting',windows:0};constructor(options){snapshot=options.snapshot;uiOptions=options;}start(){}async stop(){}pushPreferences(){}}
  class App{api(path,handler,method='POST'){apis.set(`${method}:${path}`,handler);apis.set(path,handler);}page(){}run(){}}
  class FakeResponse{constructor(body,opts={}){this.body=body;this.status=opts.status||200;this.contentType=opts.contentType;}}
  const source=await readFile(new URL(url),'utf8');
  const native=Object.fromEntries(await Promise.all(['node:path','node:url','node:os'].map(async name=>[name,await import(name)])));
  const fakeProcess={env:host==='app'?{ANTIGRAVITY_SIDECAR_WEB_PORT:'1'}:{},exit(){throw Error('Unexpected exit');},on(){},once(){}};
  const context=createContext({process:fakeProcess,console,URL,URLSearchParams,setInterval:()=>({unref(){}}),clearInterval(){},setTimeout:()=>({unref(){}}),clearTimeout(){}});
  const modules={
    'node:fs':{existsSync:()=>false,statSync:()=>({mtimeNs:1n,ctimeNs:1n,size:1n}),readFileSync(file){state.diskReads++;return String(file).endsWith('.cjs')?'module.exports = function() {};':'{}';}},
    'node:fs/promises':{readFile:async()=> 'module.exports = function() {};',mkdir:async()=>{},writeFile:async()=>{}},
    'node:http':{createServer(handler){if(host!=='preview')throw Error('Unexpected preview server');http=handler;return {listen(){}};}},
    'node:module':{createRequire:()=>()=>()=>({css:()=>''})},
    'store.mjs':{MetricsStore:Store},
    'sdk.mjs':{loadSidecarSdk:async()=>({SidecarApp:App,Response:FakeResponse})},
    'runtime-ui.mjs':{RuntimeUi:Ui,makeRendererSource:()=>''},
    'platform.mjs':{agentExecutables:()=>[],isRemoteHeadlessHost:()=>false,platformPaths:()=>({data:'fixture',settings:'settings.json',pluginConfig:'config.json'})},
    'launch-config.mjs':{ensureDesktopLaunchConfig:async()=>({configured:false,supported:false,entrypoints:[]}),inspectDesktopLaunch:async()=>({configured:false,supported:false,entrypoints:[]}),inspectHostArchive:async()=>({version:'2.33.0',requiresDebugFlag:true})},
    'preferences.mjs':{PreferencesStore:class{async snapshot(){return state.prefs;}async set(v){if(state.rejectPrefWrite)throw new Error('Invalid preferences request');state.prefs={...state.prefs,...v};return state.prefs;}}},
    'debug-relaunch.mjs':{scheduleHostRelaunch:async input=>{state.relaunchCalls.push(input);return {scheduled:true,reason:input.reason};}},
    'sidecar-owner.mjs':{SidecarOwner:Owner},
    'host-theme.mjs':{readHostTheme:async()=>({})},
    'host-orchestrator.mjs':{readHostOrchestrator:async()=>({orchestratorModel:null,orchestratorExecutorModel:null})},
    'panel-source.mjs':{panelAppSource:()=>'',panelPageSource:()=>''},
  };
  const entry=new SourceTextModule(source,{context,identifier:url,initializeImportMeta(meta){meta.url=url;}});
  await entry.link(async specifier=>{
    const key=specifier.startsWith('node:')?specifier:specifier.split('/').at(-1),values=native[key]||modules[key];
    if(!values)throw Error('Unexpected import '+specifier);
    return new SyntheticModule(Object.keys(values),function(){for(const [name,value]of Object.entries(values))this.setExport(name,value);},{context});
  });
  await entry.evaluate();
  if(mode==='relaunch'){
    const results={};
    if(host==='app'){
      state.prefs={language:null,autoRelaunchDebug:false,revision:1};
      await uiOptions.onMissingDebugPort();
      results.autoOptOut=state.relaunchCalls.length;
      state.prefs={error:'unreadable',revision:0};
      await uiOptions.onMissingDebugPort();
      results.autoPrefError=state.relaunchCalls.length;
      state.owned=false;
      state.prefs={language:null,revision:2};
      await uiOptions.onMissingDebugPort();
      results.autoLostOwner=state.relaunchCalls.length;
      results.manualLostOwner=(await apis.get('POST:/api/relaunch-debug')({})).status;
      state.owned=true;
      await uiOptions.onMissingDebugPort();
      results.autoDefault=state.relaunchCalls.map(c=>c.reason);
      state.prefs={language:null,autoRelaunchDebug:true,revision:3};
      await uiOptions.onMissingDebugPort();
      results.singleShotAcrossPrefs=state.relaunchCalls.length;
      results.manualOwner=await apis.get('POST:/api/relaunch-debug')({});
      results.reasonsAfterManual=state.relaunchCalls.map(c=>c.reason);
    }else{
      const call=async(method,headers)=>{let status=200,body='';await http({method,url:'/api/relaunch-debug',headers:{host:'127.0.0.1:17891',...headers}},{setHeader(){},writeHead(s){status=s;},end(d){body=d||'';}});return {status,body};};
      results.getStatus=(await call('GET',{})).status;
      results.noOriginStatus=(await call('POST',{})).status;
      results.crossOriginStatus=(await call('POST',{origin:'https://evil.example'})).status;
      results.sameOrigin=await call('POST',{origin:'http://127.0.0.1:17891'});
      results.reasons=state.relaunchCalls.map(c=>c.reason);
    }
    return results;
  }
  if(mode==='routes'){
    const results={};
    if(host==='app'){
      results.integration=await apis.get('GET:/api/integration')();
      results.prefGet=await apis.get('GET:/api/preferences')();
      results.prefPost=await apis.get('POST:/api/preferences')({themeMode:'dark'});
      state.rejectPrefWrite=true;
      const errResp=await apis.get('POST:/api/preferences')({bogus:true});
      results.prefErrStatus=errResp.status;
      results.prefErrBody=JSON.parse(errResp.body);
      state.owned=false;
      let refused=false;try{await snapshot({conversationId:'fixture'});}catch{refused=true;}
      results.refused=refused;
    }else{
      const call=async(method,reqUrl,headers={},rawBody=null)=>{
        let status=200,body='';
        const req={method,url:reqUrl,headers:{host:'127.0.0.1:17891',...headers},async *[Symbol.asyncIterator](){if(rawBody!==null)yield rawBody;}};
        await http(req,{setHeader(){},writeHead(s){status=s;},end(d){body=d||'';}});
        return {status,body};
      };
      results.integration=JSON.parse((await call('GET','/api/integration')).body);
      results.prefGet=JSON.parse((await call('GET','/api/preferences')).body);
      results.prefPost=JSON.parse((await call('POST','/api/preferences',{origin:'http://127.0.0.1:17891','content-type':'application/json'},JSON.stringify({themeMode:'dark'}))).body);
      state.rejectPrefWrite=true;
      const errResp=await call('POST','/api/preferences',{origin:'http://127.0.0.1:17891','content-type':'application/json'},JSON.stringify({bogus:true}));
      results.prefErrStatus=errResp.status;
      results.prefErrBody=JSON.parse(errResp.body);
    }
    return results;
  }
  const child='22222222-2222-2222-2222-222222222222';
  for(const input of [{},{conversationId:null},{conversationId:undefined},{conversationId:child,force:true,selectLatest:true}])await snapshot(input);
  const inlineInputs=state.metricsInputs.splice(0),statuses=[];
  if(host==='app'){
    for(const input of [{},{conversationId:null},{conversationId:child,force:'1',selectLatest:false}])await apis.get('GET:/api/metrics')(input);
  }else{
    for(const query of ['', '?conversationId=', '?conversationId='+child+'&force=1&selectLatest=false']){
      await http({method:'GET',url:'/api/metrics'+query,headers:{host:'127.0.0.1:17891'}},{setHeader(){},writeHead(status){statuses.push(status);},end(){}});
    }
  }
  const active=state.predicates.map(owns=>typeof owns()==='boolean'&&owns()===true);
  const reads=state.diskReads;for(let i=0;i<1000;i++)for(const owns of state.predicates)owns();
  const hotPathReads=state.diskReads-reads;
  return {inlineInputs,panelInputs:state.metricsInputs,statuses,active,hotPathReads};
}

for(const host of ['app','preview'])test(`${host} real entrypoint keeps inline selection separate, passes synchronous ownership, and exposes panel routes`,()=>{
  const url=new URL('../main.mjs',import.meta.url).href;
  const script=`(${entryFixture.toString()})(${JSON.stringify(host)},${JSON.stringify(url)},'selection').then(value=>console.log(JSON.stringify(value)))`;
  const result=spawnSync(process.execPath,['--experimental-vm-modules','--input-type=module','-e',script],{encoding:'utf8',timeout:15000,windowsHide:true});
  assert.equal(result.status,0,result.stderr);
  const value=JSON.parse(result.stdout.trim());
  assert.equal(value.inlineInputs.length,4);assert.ok(value.inlineInputs.every(input=>input.selectLatest===false));
  assert.equal(value.inlineInputs.at(-1).conversationId,'22222222-2222-2222-2222-222222222222');
  assert.equal(value.inlineInputs.at(-1).force,true);
  assert.equal(value.panelInputs.length,3);assert.ok(value.panelInputs.every(input=>!Object.hasOwn(input,'selectLatest')));
  assert.equal(value.panelInputs.at(-1).conversationId,'22222222-2222-2222-2222-222222222222');
  assert.equal(value.panelInputs.at(-1).force,true);
  assert.ok(value.active.every(Boolean));
  assert.equal(value.hotPathReads,0);
  if(host==='preview')assert.deepEqual(value.statuses,[200,200,200]);
});

for(const host of ['app','preview'])test(`${host} real entrypoint serves /api/integration and /api/preferences with Chinese error fallback`,()=>{
  const url=new URL('../main.mjs',import.meta.url).href;
  const script=`(${entryFixture.toString()})(${JSON.stringify(host)},${JSON.stringify(url)},'routes').then(value=>console.log(JSON.stringify(value)))`;
  const result=spawnSync(process.execPath,['--experimental-vm-modules','--input-type=module','-e',script],{encoding:'utf8',timeout:15000,windowsHide:true});
  assert.equal(result.status,0,result.stderr);
  const value=JSON.parse(result.stdout.trim());
  assert.equal(value.integration.state,'waiting');
  assert.equal(value.prefGet.language,null);
  assert.equal(value.prefPost.themeMode,'dark');
  assert.equal(value.prefErrStatus,400);
  assert.equal(value.prefErrBody.error,'设置暂时无法读取或保存，请重试。');
  if(host==='app')assert.equal(value.refused,true);
});

for(const host of ['app','preview'])test(`${host} real entrypoint guards debug-port relaunch endpoints and default auto-recovery`,()=>{
  const url=new URL('../main.mjs',import.meta.url).href;
  const script=`(${entryFixture.toString()})(${JSON.stringify(host)},${JSON.stringify(url)},'relaunch').then(value=>console.log(JSON.stringify(value)))`;
  const result=spawnSync(process.execPath,['--experimental-vm-modules','--input-type=module','-e',script],{encoding:'utf8',timeout:15000,windowsHide:true});
  assert.equal(result.status,0,result.stderr);
  const value=JSON.parse(result.stdout.trim());
  if(host==='app'){
    assert.equal(value.autoOptOut,0);
    assert.equal(value.autoPrefError,0);
    assert.equal(value.autoLostOwner,0);
    assert.equal(value.manualLostOwner,403);
    assert.deepEqual(value.autoDefault,['auto']);
    assert.equal(value.singleShotAcrossPrefs,1);
    assert.deepEqual(value.manualOwner,{scheduled:true,reason:'manual'});
    assert.deepEqual(value.reasonsAfterManual,['auto','manual']);
  }else{
    assert.equal(value.getStatus,405);
    assert.equal(value.noOriginStatus,405);
    assert.equal(value.crossOriginStatus,403);
    assert.equal(value.sameOrigin.status,200);
    assert.deepEqual(JSON.parse(value.sameOrigin.body),{scheduled:true,reason:'manual'});
    assert.deepEqual(value.reasons,['manual']);
  }
});
