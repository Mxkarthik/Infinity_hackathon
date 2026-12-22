import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {strategyMiddleware} from '../server/strategyProxy.ts';
import {newStrategyOperation,createStrategy,getStrategy} from '../src/services/api/strategy.api.ts';

test('local approval, CSRF, fixed destination, key forwarding and upstream failure',async t=>{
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
  const challenge=await call(session);
  assert.equal(challenge.status,403);
  writeFileSync(join(dir,'.local-demo','approve-'+challenge.challenge),'approved');
  const {csrf}=await call(session);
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
