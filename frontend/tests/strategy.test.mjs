import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Readable} from 'node:stream';
import {createServer} from 'vite';
import {strategyMiddleware} from '../server/strategyProxy.ts';

const vite = await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const {newStrategyOperation,createStrategy,getStrategy} =
  await vite.ssrLoadModule('/src/services/api/strategy.api.ts');
const originalNodeEnv=process.env.NODE_ENV;
process.env.NODE_ENV='production';
const productionVite = await createServer({configFile:false,mode:'production',
  resolve:{alias:{'@':fileURLToPath(new URL('../src',import.meta.url))}},
  server:{middlewareMode:true,hmr:false},appType:'custom'});
const {localRequest:productionRequest} =
  await productionVite.ssrLoadModule('/src/services/api/strategy.api.ts');
const {strategyTurn:productionStrategyTurn} =
  await productionVite.ssrLoadModule('/src/services/api/voice.api.ts');
const {useAuthStore:productionAuthStore} =
  await productionVite.ssrLoadModule('/src/stores/auth.store.ts');
if(originalNodeEnv===undefined)delete process.env.NODE_ENV;
else process.env.NODE_ENV=originalNodeEnv;
after(async()=>{await vite.close();await productionVite.close();});

test('automatic local planning session, CSRF, fixed destination, key forwarding and upstream failure',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'vq-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  mkdirSync(join(dir,'.local-demo'));
  const token=crypto.randomUUID();
  writeFileSync(join(dir,'.env'),'STRATEGY_DEMO_TOKEN='+token);
  let calls=0,offline=false;
  const proxy=strategyMiddleware(dir,async(url,init)=>{
    calls++;
    assert.equal(url,'http://127.0.0.1:4000/api/v1/strategies');
    assert.equal(init.headers.Authorization,'Bearer '+token);
    assert.equal(init.headers['Idempotency-Key'],'key');
    if(offline) throw Error();
    return Response.json({code:'conflict'},{status:409});
  });
  const headers={host:'localhost:5173',origin:'http://localhost:5173','x-vq-session':'local',
    'content-type':'application/json','idempotency-key':'key',authorization:'evil'};
  const session='/api/demo/session', path='/api/v1/strategies';
  async function call(url,add={},method='POST'){
    const req=Object.assign(Readable.from([Buffer.from('{}')]),{socket:{remoteAddress:'127.0.0.1'},headers:{...headers,...add},url,method});
    let body;
    const res={setHeader(k,v){if(k==='Set-Cookie')headers.cookie=v.split(';')[0]},end(v){body=JSON.parse(v)}};
    await proxy(req,res,()=>assert.fail());
    return {status:res.statusCode,...body};
  }
  assert.equal((await call(path)).status,403);
  const first=await call(session);
  assert.equal(first.status,200);
  const {csrf}=await call(session);
  assert.equal(csrf,first.csrf);
  assert.equal((await call(path)).status,403);
  headers['x-vq-csrf']=csrf;
  for(const add of [{host:'evil'},{origin:'http://evil'},{'sec-fetch-site':'cross-site'}]) assert.equal((await call(path,add)).status,403);
  for(const url of [path+'/../voice',path+'?url=http://evil',path+'/x/reevaluate']) assert.equal((await call(url)).status,404);
  assert.equal((await call(path,{},'DELETE')).status,404);
  assert.equal(calls,0);
  assert.equal((await call(path)).status,409);
  offline=true;
  assert.equal((await call(path)).status,502);
});

test('adapter retains retry key, gets revision and distinguishes domain failure from offline',async t=>{
  const original=global.fetch;
  t.after(()=>global.fetch=original);
  const keys=[],request={requestId:'r'},op=newStrategyOperation(request);
  const strategyId=crypto.randomUUID();
  let offline=true;
  global.fetch=async(path,opts)=>{
    if(path==='/api/demo/session')return Response.json({csrf:'test'});
    if(opts.method==='POST')keys.push(opts.headers['Idempotency-Key']);
    else assert.equal(path,'/api/v1/strategies/'+strategyId);
    if(offline)throw Error();
    return Response.json({request,revision:1,strategyId,status:'insufficient_data',provenance:{},
      result:{status:'insufficient_data',simulationId:'s',requestId:'r',recommendedStrategy:null}});
  };
  await assert.rejects(createStrategy(op),/Connection failed/);
  offline=false;
  assert.equal((await createStrategy(op)).status,'insufficient_data');
  assert.equal((await getStrategy(strategyId)).revision,1);
  assert.deepEqual(keys,[op.key,op.key]);
  assert.notEqual(op.key,newStrategyOperation(request).key);
});

test('expired hosted session signs in once and retries the protected request with fresh CSRF',async t=>{
  const originalFetch=global.fetch;
  const originalState=productionAuthStore.getState();
  t.after(()=>{global.fetch=originalFetch;productionAuthStore.setState(originalState);});
  productionAuthStore.setState({
    csrfToken:'expired-csrf-token',
    isAuthenticated:true,
    demoLoginEnabled:true,
  });
  const calls=[];
  global.fetch=async(path,options)=>{
    calls.push({path,options:{...options,headers:{...options.headers}}});
    if(path==='/api/demo-auth') {
      assert.deepEqual(JSON.parse(options.body),{action:'demo'});
      return Response.json({session:{email:'demo@example.test',isDemo:true},
        csrfToken:'fresh-csrf-token-with-sufficient-length-123456',demoLoginEnabled:true});
    }
    if(calls.filter(call=>call.path.startsWith('/api/demo-proxy')).length===1) {
      return Response.json({code:'DEMO_SESSION_REQUIRED'},{status:401});
    }
    return Response.json({status:'success'});
  };
  const result=await productionRequest('/api/v1/optimization/routes/live',{origin:'A'},'operation-key');
  assert.deepEqual(result,{status:'success'});
  const proxyCalls=calls.filter(call=>call.path.startsWith('/api/demo-proxy'));
  assert.equal(proxyCalls.length,2);
  assert.equal(proxyCalls[0].options.headers['X-CSRF-Token'],'expired-csrf-token');
  assert.equal(proxyCalls[1].options.headers['X-CSRF-Token'],'fresh-csrf-token-with-sufficient-length-123456');
  assert.equal(proxyCalls[0].options.headers['Idempotency-Key'],'operation-key');
  assert.equal(proxyCalls[1].options.headers['Idempotency-Key'],'operation-key');
});

import {voicePhase,voiceBusy,pendingDecision} from '../src/features/voice-agent/utils/strategyVoice.ts';

test('strategy voice transcribes first, exposes processing transition, then sends transcript with confirmation context',async t=>{
  const originalFetch=global.fetch;
  const originalState=productionAuthStore.getState();
  t.after(()=>{global.fetch=originalFetch;productionAuthStore.setState(originalState);});
  productionAuthStore.setState({csrfToken:'csrf-test-token',isAuthenticated:true,demoLoginEnabled:true});
  const calls=[];
  global.fetch=async(path,options)=>{
    calls.push({path,options});
    const target=new URL(path,'http://localhost').searchParams.get('path');
    if(target==='/api/voice/stt') {
      return Response.json({status:'ok',transcript:'Explain my trip profit',languageCode:'en-IN',requestId:'stt-1'});
    }
    return Response.json({strategyId:'strategy-1'});
  };
  let processing=false;
  const reply=await productionStrategyTurn('strategy-1','session-1',false,
    new Blob(['recording'],{type:'audio/webm'}),'confirmation-1',()=>{processing=true;});
  assert.deepEqual(reply,{strategyId:'strategy-1'});
  assert.equal(calls.length,2);
  assert.equal(new URL(calls[0].path,'http://localhost').searchParams.get('path'),'/api/voice/stt');
  assert.equal(calls[0].options.headers['X-CSRF-Token'],'csrf-test-token');
  assert.equal(processing,true);
  assert.equal(new URL(calls[1].path,'http://localhost').searchParams.get('path'),
    '/api/v1/strategies/strategy-1/voice/text');
  assert.deepEqual(JSON.parse(calls[1].options.body),{
    sessionId:'session-1',respondWithAudio:false,confirmationId:'confirmation-1',
    languageHint:'en-IN',text:'Explain my trip profit',
  });
});

test('server proposal releases connecting controls and locks duplicate decisions',()=>{
  const confirmation={required:true,confirmationId:'server-id',expectedRevision:1,
    summary:'Change diesel?',expiresAtIso:'2030-01-01T00:00:00Z'};
  const turn={confirmation};
  const pending=pendingDecision(turn,1,0);
  assert.equal(pending.confirmationId,'server-id');
  for(const phase of ['connecting','ready']){
    const status=voicePhase(phase,!!pending,false,true);
    assert.equal(status,'awaiting_confirmation');
    assert.equal(voiceBusy(status),false);
  }
  assert.equal(voiceBusy(voicePhase('recalculating',true,false,false)),true);
  assert.equal(pendingDecision(turn,2,0),null);
  assert.equal(pendingDecision(turn,1,Date.parse(confirmation.expiresAtIso)),null);
});

test('approved voice proxy preserves binary multipart, locks path, method and CSRF',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'vq-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  mkdirSync(join(dir,'.local-demo'));
  const token=crypto.randomUUID();
  writeFileSync(join(dir,'.env'),'STRATEGY_DEMO_TOKEN='+token);
  const root='/api/v1/strategies/'+crypto.randomUUID();
  const payload=Buffer.from([255,0,13,10,128]);
  let upstream;
  const proxy=strategyMiddleware(dir,async(url,init)=>{
    upstream={url,init};
    return Response.json({ok:true});
  });
  const headers={host:'localhost:5173',origin:'http://localhost:5173','x-vq-session':'local',
    'content-type':'multipart/form-data; boundary=abc',authorization:'evil'};
  async function call(url,method='POST'){
    const req=Object.assign(Readable.from([payload]),{url,method,headers,socket:{remoteAddress:'127.0.0.1'}});
    let body;
    const res={setHeader(k,v){if(k==='Set-Cookie')headers.cookie=v.split(';')[0]},end(s){body=JSON.parse(s)}};
    await proxy(req,res,()=>assert.fail());
    return {status:res.statusCode,...body};
  }
  const session='/api/demo/session', path=root+'/voice/turn';
  const {csrf}=await call(session);
  assert.equal((await call(path)).status,403);
  headers['x-vq-csrf']=csrf;
  assert.equal((await call(path,'GET')).status,404);
  assert.equal((await call(path+'?other')).status,404);
  assert.equal((await call(path)).status,200);
  assert.equal(upstream.init.headers.Authorization,'Bearer '+token);
  assert.equal(upstream.init.headers['Content-Type'],headers['content-type']);
  assert.deepEqual(Buffer.from(upstream.init.body),payload);
  assert.equal((await call(root+'/revisions','GET')).status,200);
  headers['content-type']='application/json';
  assert.equal((await call(path)).status,400);
  for(const name of ['text','confirm']) assert.equal((await call(root+'/voice/'+name)).status,200);
});

test('live preview and provider raster tiles use the same local session, keep secrets server-side, and cache traffic',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'vq-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const token=crypto.randomUUID(), tomtomKey='fixture-only-key';
  writeFileSync(join(dir,'.env'),`STRATEGY_DEMO_TOKEN=${token}\nTOMTOM_API_KEY=${tomtomKey}`);
  let routeCalls=0,tileCalls=0,failed=false;
  const proxy=strategyMiddleware(dir,async(url,init)=>{
    if(url.startsWith('http://127.0.0.1')) {
      routeCalls++;
      assert.equal(url,'http://127.0.0.1:4000/api/v1/optimization/routes/live');
      assert.equal(init.headers.Authorization,'Bearer '+token);
      return Response.json({routes:[]});
    }
    tileCalls++;
    assert.equal(new URL(url).origin,'https://api.tomtom.com');
    assert.equal(new URL(url).searchParams.get('key'),tomtomKey);
    if(failed)return Response.json({error:'unavailable'},{status:503});
    return new Response(Buffer.from([137,80,78,71]),{headers:{'content-type':'image/png'}});
  });
  const headers={host:'localhost:5173',origin:'http://localhost:5173','x-vq-session':'local','content-type':'application/json'};
  async function call(url,method='POST',add={}){
    const req=Object.assign(Readable.from([Buffer.from('{}')]),{url,method,headers:{...headers,...add},socket:{remoteAddress:'127.0.0.1'}});
    let body; const responseHeaders={};
    const res={setHeader(k,v){responseHeaders[k]=v;if(k==='Set-Cookie')headers.cookie=v.split(';')[0]},end(v){body=Buffer.isBuffer(v)?v:JSON.parse(v)}};
    await proxy(req,res,()=>assert.fail());
    return {status:res.statusCode,body,headers:responseHeaders};
  }
  const path='/api/v1/optimization/routes/live',tile='/api/v1/traffic/10/748/460.png';
  assert.equal((await call(tile,'GET')).status,403);
  const {body:{csrf}}=await call('/api/demo/session');
  assert.equal((await call(path)).status,403);
  for(let i=0;i<2;i++) assert.equal((await call(path,'POST',{'x-vq-csrf':csrf})).status,200);
  assert.equal(routeCalls,2);
  assert.equal((await call(tile+'?v=1','GET')).headers['Content-Type'],'image/png');
  assert.equal((await call(tile+'?v=2','GET')).status,200);
  assert.equal(tileCalls,1);
  failed=true;
  assert.equal((await call('/api/v1/traffic/10/749/460.png','GET')).status,503);
  assert.equal((await call(path,'POST',{'x-vq-csrf':csrf})).status,200);
  assert.equal((await call('/api/v1/dispatch','POST',{'x-vq-csrf':csrf})).status,404);
});
