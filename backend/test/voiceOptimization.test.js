const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createApp } = require("../src/server");
const { fixture } = require("./fixtures/strategy");
const { createGroqInterpreter, interpret } = require("../src/integration/voiceOptimization/decisionInterpreter");

const diesel = "Diesel is now ₹98 per litre. Recalculate.";
const propose = changes => ({intent:"propose_strategy_change",changes});
const intents = {
  [diesel]:propose({dieselPriceInrPerLitre:98}),
  "Why did you choose this truck?":{intent:"why_selected"},
  "Use only leased trucks.":propose({vehicleSelectionMode:"leased_only"}),
  "Avoid toll roads.":propose({allowTollRoads:false}),
  "Can this shipment be delivered within one hour?":{intent:"check_duration",minutes:60},
  "Set delivery allowance to 60 minutes":propose({deliveryAllowanceMinutes:60}),
  "What is the expected cargo demand for the return journey?":{intent:"return_demand"},
  "Compare this strategy with my previous strategy.":{intent:"compare"},
  "ఈ ట్రక్కును ఎందుకు ఎంచుకున్నారు?":{intent:"why_selected"},
  "డీజిల్ ₹98 per litre మార్చండి":propose({dieselPriceInrPerLitre:98}),
  "Explain missing data":{intent:"uncertainty"},
  "What is the fuel and toll cost?":{intent:"expenses"},
};

async function setup(t,options = {}) {
  const f = fixture(options);
  const token = "private-synthetic-test-token-12345678";
  const state = {stt:diesel};
  const sarvamClient = {
    async transcribeAudio() {
      if (!state.stt) throw new Error("private");
      return {transcript:state.stt,languageCode:"en-IN"};
    },
    async synthesizeSpeech() {
      if (state.failTts) throw new Error("synthetic outage");
      return {mimeType:"audio/mpeg",codec:"mp3",base64:"YWJj"};
    },
  };
  const records = require("../data/demand/synthetic-v1.json").map(r => ({...r,
    originHub:r.originHub === "Anakapalli" ? "Test A" : "Test B",
    destinationHub:r.destinationHub === "Anakapalli" ? "Test A" : "Test B", cargoCategory:"test"}))
    .filter(r => r.originHub === "Test B");
  const app = createApp({...f.deps,strategyDemoToken:token,sarvamClient,logger:{},demandRecords:records,
    strategyPendingTtlMs:options.ttl,
    strategyInterpreter:options.interpreter ?? (async text => intents[text] ?? {error:"GROQ_UNCONFIGURED"})});
  const server = app.listen(0,"127.0.0.1");
  t.after(() => server.close());
  await once(server,"listening");
  const base = "http://127.0.0.1:"+server.address().port+"/api/v1/strategies";
  async function call(path,body,status=200,key="test",secret=token) {
    const headers = {Authorization:"Bearer "+secret,"Idempotency-Key":key};
    const form = body instanceof FormData;
    if (!form) headers["Content-Type"]="application/json";
    const res = await fetch(base+path,{headers,method:body?"POST":"GET",body:form?body:JSON.stringify(body)});
    const data = await res.json();
    assert.ok([status].flat().includes(res.status),JSON.stringify(data).slice(0,300));
    assert.ok(!JSON.stringify(data).includes(token));
    return data;
  }
  const id = "/"+(await call("",f.request,201)).strategyId;
  const text = (text,extra={},status) => call(id+"/voice/text",{sessionId:"s",text,...extra},status);
  const confirm = (confirmationId,status,sessionId="s") => call(id+"/voice/confirm",
    {sessionId,confirmationId,decision:"confirm"},status);
  function audio() {
    const form = new FormData();
    form.append("audio",new Blob(["test"],{type:"audio/wav"}),"test.wav");
    form.append("sessionId","s");
    return call(id+"/voice/turn",form);
  }
  return {id,call,text,confirm,audio,state,f,history:async()=> (await call(id+"/revisions")).revisions};
}

test("read-only explanations, Telugu and one hour feasibility leave the strategy intact",async t => {
  const {text,history} = await setup(t);
  for (const question of ["Why did you choose this truck?","ఈ ట్రక్కును ఎందుకు ఎంచుకున్నారు?"]) {
    const data = await text(question);
    assert.match(data.reply.text,/test-truck/);
    assert.equal(data.confirmation.required,false);
    assert.equal(data.routeGeometry.type,"LineString");
  }
  assert.match((await text("What is the fuel and toll cost?")).reply.text,/1900.*250/);
  assert.match((await text("Can this shipment be delivered within one hour?")).reply.text,/150.*exceeds.*60/);
  assert.equal((await history()).length,1);
});

test("audio proposal, explicit yes, real finance, TTS outage, comparison and replay",async t => {
  const {audio,text,state,history,confirm} = await setup(t);
  const pending = await audio();
  assert.equal(pending.input.transcript,diesel);
  assert.ok(pending.reply.audio.available);
  assert.match(pending.reply.text,/95.*98/);
  const {confirmationId} = pending.confirmation;
  assert.equal((await history()).length,1);
  await confirm(confirmationId,409,"wrong");
  await text("Yes.",{},409);
  state.failTts = true;
  const result = await text("Yes.",{confirmationId});
  assert.equal(result.revision,2);
  assert.equal(result.confirmation.status,"confirmed");
  assert.equal(result.comparison.before.costInr,3050);
  assert.equal(result.comparison.after.costInr,3110);
  assert.equal(result.comparison.before.contributionInr,1450);
  assert.equal(result.comparison.after.contributionInr,1390);
  assert.equal(result.comparison.contributionImprovementInr,-60);
  assert.equal(result.reply.audio.available,false);
  assert.ok(result.warnings.includes("TTS_UNAVAILABLE"));
  assert.match((await text("Compare this strategy with my previous strategy.")).reply.text,/1390/);
  await confirm(confirmationId,409);
  assert.equal((await history()).length,2);
});

test("leased-only and toll preferences reach the actual planner", async t => {
  const {text,confirm,history,f} = await setup(t,{spot:true});
  for (const phrase of ["Use only leased trucks.","Avoid toll roads."]) {
    const proposal = await text(phrase);
    const result = await confirm(proposal.confirmation.confirmationId);
    assert.equal(result.strategyStatus,"success");
    assert.equal(result.recommendedStrategy.ownershipType,"leased");
  }
  assert.equal((await history())[2].request.constraints.hardConstraints.vehicleSelectionMode,"leased_only");
  assert.equal(f.state.allowTollRoads,false);
});

test("a confirmed impossible deadline stays infeasible",async t => {
  const {text,confirm} = await setup(t);
  const proposal = await text("Set delivery allowance to 60 minutes");
  const r = await confirm(proposal.confirmation.confirmationId);
  assert.equal(r.status,"no_feasible_plan");
  assert.equal(r.recommendedStrategy,null);
  assert.match(r.reply.text,/missed_deadline/);
  assert.equal(r.comparison.costSavingInr,null);
});

test("synthetic historical return demand has independent date and provenance",async t => {
  const {text,history} = await setup(t);
  const q = "What is the expected cargo demand for the return journey?";
  const r = await text(q,{predictionDate:"2025-07-30"});
  assert.equal(r.forecast.originHub,"Test B");
  assert.equal(r.forecast.destinationHub,"Test A");
  assert.match(r.reply.text,/Historical replay.*Synthetic.*3837.93.*booking probability/);
  assert.equal((await text(q)).forecast.predictedDemandKg,null);
  assert.equal((await history()).length,1);
});

test("mixed proposal cancellation, expired and superseded IDs",async t => {
  const {text,confirm,history} = await setup(t);
  const first = await text("డీజిల్ ₹98 per litre మార్చండి");
  const second = await text(diesel);
  await confirm(first.confirmation.confirmationId,409);
  const {confirmationId} = second.confirmation;
  assert.equal((await text("Cancel the proposed change.",{confirmationId})).status,"cancelled");
  await confirm(confirmationId,409);
  assert.equal((await history()).length,1);
  const short = await setup(t,{ttl:1});
  const p = await short.text(diesel);
  await new Promise(resolve => setTimeout(resolve,10));
  await short.confirm(p.confirmation.confirmationId,409);
});

test("stale proposal cannot overwrite an intervening strategy edit",async t => {
  const {text,confirm,call,id,history} = await setup(t);
  const p = await text(diesel);
  await call(id+"/reevaluate",{expectedRevision:1,changes:{refreshEvidence:true},reason:"test"});
  assert.equal((await confirm(p.confirmation.confirmationId,409)).code,"REVISION_CONFLICT");
  assert.equal((await history()).length,2);
});

test("missing toll, failed STT, authentication and missing strategy",async t => {
  const {audio,text,state,call,id} = await setup(t,{toll:false});
  state.stt = null;
  assert.equal((await audio()).status,"stt_fallback");
  const r = await text("Explain missing data");
  assert.match(r.reply.text,/unknown toll/);
  assert.equal(r.strategyStatus,"insufficient_data");
  await call(id+"/voice/text",{sessionId:"s",text:diesel},401,"x","bad");
  assert.equal((await call("/unknown/voice/text",{sessionId:"s",text:diesel})).status,"select_strategy");
});

test("strict model output and numeric grounding reject bypass attempts",async () => {
  for (const raw of [propose({availabilityStatus:"available"}),propose({confirmedCargoKg:-1}),
    {intent:"confirm"},{intent:"expenses",fuelInr:12},propose({dieselPriceInrPerLitre:99}),
    propose({allowTollRoads:true,refreshEvidence:true})]) {
    assert.equal((await interpret(async()=>raw,diesel)).intent,"clarify");
  }
  for (const text of ["diesel 98","diesel 98 dollars per litre","diesel ₹98 or ₹99 per litre"]) {
    assert.equal((await interpret(async()=>intents[diesel],text)).intent,"clarify");
  }
});

test("Groq transport sends only prompt and transcript and sanitizes invalid, 429 and timeout responses",async () => {
  for (const [response,expected] of [
    [()=>new Response("secret",{status:429}),"GROQ_RATE_LIMIT"],
    [()=>new Response("bad json"),"INVALID_INTENT"],
    [()=>{throw new DOMException("test","TimeoutError");},"GROQ_TIMEOUT"],
  ]) {
    const adapter = createGroqInterpreter({apiKey:"private-test-key",fetchImpl:async (_,opts)=>{
      assert.ok(!opts.body.includes("private-test-key"));
      assert.equal(JSON.parse(opts.body).messages[1].content,diesel);
      return response();
    }});
    assert.equal((await adapter(diesel)).error,expected);
  }
});

test("parallel confirmations append exactly once",async t => {
  const {text,call,id,history} = await setup(t);
  const {confirmationId} = (await text(diesel)).confirmation;
  const results = await Promise.allSettled([0,1].map(() => call(id+"/voice/confirm",
    {sessionId:"s",confirmationId,decision:"confirm"},[200,409])));
  assert.ok(results.every(r => r.status === "fulfilled"));
  assert.equal(results.filter(r => r.value.revision === 2).length,1);
  assert.equal((await history()).length,2);
});

test("Groq JSON transport, explicit units, unsupported actions and missing configuration", async () => {
  const adapter = createGroqInterpreter({apiKey:"test",fetchImpl:async () =>
    Response.json({choices:[{message:{content:JSON.stringify(intents[diesel])}}]})});
  assert.deepEqual(await interpret(adapter,diesel),intents[diesel]);
  assert.equal((await interpret(createGroqInterpreter({apiKey:""}),diesel)).intent,"propose_strategy_change");
  for (const [text,changes] of [
    ["Change petrol to INR 108 per litre",{petrolPriceInrPerLitre:108}],
    ["Set freight revenue to ₹5400",{freightRevenueInr:5400}],
    ["Set cargo to 5000 kg",{confirmedCargoKg:5000}],
    ["Select spot vehicles",{vehicleSelectionMode:"spot_only"}],
    ["Restore automatic selection",{vehicleSelectionMode:"automatic"}],
    ["Allow toll roads",{allowTollRoads:true}],
    ["Refresh fleet evidence",{refreshEvidence:true}],
    ["Delivery by 2030-01-01T08:00:00Z",{deliveryDeadlineIso:"2030-01-01T08:00:00Z"}],
  ]) assert.deepEqual((await interpret(async()=>propose(changes),text)).changes,changes);
  for (const phrase of ["60 minutes or hours","60","-60 minutes"]) {
    assert.equal((await interpret(async()=>propose({deliveryAllowanceMinutes:60}),phrase)).intent,"clarify");
  }
  assert.equal((await interpret(async()=>({intent:"unsupported"}),"Book cargo")).intent,"unsupported");
});

test("semantic fallback supports broad questions and unit-grounded changes without applying them", async t => {
  const {text,history} = await setup(t);
  for (const [question,intent] of [
    ["Hello there","general_conversation"],
    ["What is VahaniQ and what are its limitations?","project_question"],
    ["Why did you recommend this route?","simulation_explanation"],
    ["Explain my trip profit and costs","financial_analysis"],
    ["Compare all routes","alternatives"],
    ["How did traffic affect the journey?","traffic_analysis"],
    ["How much of the truck capacity is used?","fleet_utilization"],
    ["Which option has the lowest CO2 emissions?","environmental_impact"],
    ["What return load is forecast?","return_load_forecasting"],
  ]) {
    const result = await text(question);
    assert.equal(result.intent,intent);
    assert.ok(result.reply.text.length > 10);
  }
  const proposed = await text("Increase cargo weight to 10 tonnes");
  assert.equal(proposed.intent,"propose_strategy_change");
  assert.equal(proposed.confirmation.required,true);
  assert.equal(proposed.confirmation.changes.confirmedCargoKg,10000);
  assert.equal((await history()).length,1);
  const offline=createGroqInterpreter({apiKey:""});
  assert.deepEqual(await interpret(offline,"Change diesel price to 105 rupees"),
    propose({dieselPriceInrPerLitre:105}));
  assert.equal((await interpret(offline,"Set cargo weight to -2 tonnes")).intent,"clarify");
  assert.equal((await interpret(offline,"Increase cargo to 10 tonnes or 20 tonnes")).intent,"clarify");
  assert.equal((await interpret(offline,"Please dispatch shipment FR-001")).intent,"unsupported");
});

test("Groq general answers receive bounded planning context and reject unsupported numbers", async () => {
  let request;
  const adapter = createGroqInterpreter({apiKey:"test",fetchImpl:async (_,options)=>{
    request=JSON.parse(options.body);
    return Response.json({choices:[{message:{content:"VahaniQ compares freight plans."}}]});
  }});
  const answer=await adapter.answerQuestion({
    text:"What does VahaniQ do?",
    context:{PROJECT_KNOWLEDGE:"Project context",CURRENT_SIMULATION:{status:"success",profitInr:123}},
    languageHint:"en-IN",
  });
  assert.equal(answer.text,"VahaniQ compares freight plans.");
  assert.match(request.messages[0].content,/Never invent provider results/);
  assert.match(request.messages[1].content,/Project context/);
  assert.doesNotMatch(JSON.stringify(request),/Bearer|test/);

  const ungrounded=createGroqInterpreter({apiKey:"test",fetchImpl:async ()=>
    Response.json({choices:[{message:{content:"The result is 99."}}]})});
  assert.deepEqual(await ungrounded.answerQuestion({
    text:"Tell me about this plan",context:{CURRENT_SIMULATION:{distanceKm:100}},
  }),{error:"UNGROUNDED_ANSWER"});
});

test("follow-up answers receive recent conversation and the matching strategy forecast",async t=>{
  let context;
  const interpreter=async text=>intents[text] ?? {error:"GROQ_UNCONFIGURED"};
  interpreter.answerQuestion=async input=>{
    context=input.context;
    return {text:"I can explain the current plan."};
  };
  const {text}=await setup(t,{interpreter});
  const forecastTurn=await text("What is the expected cargo demand for the return journey?",{predictionDate:"2025-07-30"});
  assert.ok(Math.abs(forecastTurn.forecast.predictedDemandKg-3837.93)<0.01);
  const answer=await text("Can you explain that forecast?");
  assert.equal(answer.reply.text.includes("current plan"),true);
  assert.deepEqual(context.CURRENT_SIMULATION.forecast,forecastTurn.forecast);
  assert.equal(context.CONVERSATION_HISTORY.at(-2).text,"What is the expected cargo demand for the return journey?");
  assert.match(context.CONVERSATION_HISTORY.at(-1).text,/Estimated demand 3837.93 kg/);
});
