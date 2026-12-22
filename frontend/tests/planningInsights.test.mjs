import test from 'node:test';
import assert from 'node:assert/strict';
import {createDemandService} from '../../backend/src/demand/demandService.js';
import {allocationReplay} from '../../backend/src/optimization/allocationReplay.js';
import {allocationDisplay,displayPaise,checkLane,reverseLane,lanes,replayDate} from '../src/features/fleet-planning/planningInsights.ts';

test('independent synthetic lane forecasts match model metrics and reject swapped provenance',()=>{
  const service=createDemandService({now:()=>Date.parse('2025-08-01')});
  lanes.forEach(([originHub,destinationHub],i)=>{
    const lane={originHub,destinationHub,cargoCategory:'general',predictionDate:replayDate};
    const row=service.forecast({...lane,confirmedCargoKg:6000,availableLeasedCapacityKg:7000,securedSpotCapacityKg:500});
    checkLane(lane,row);
    checkLane(lane,service.metrics(lane));
    assert.equal(row.isSynthetic,true);
    assert.equal(row.predictedDemandKg.toFixed(2),['7137.85','3837.93','4867.43'][i]);
    assert.equal(row.scenario.demand.confirmedCargoKg,6000);
    assert.equal(row.scenario.additionalSpotCapacityRequiredKg,0);
    assert.throws(()=>checkLane(reverseLane(lane),row));
    assert.throws(()=>checkLane(lane,{...row,isSynthetic:null}));
    assert.equal(service.forecast({...lane,cargoCategory:'Industrial goods'}).status,'insufficient_data');
  });
});

test('solver fixture, currency and bounded search claims',()=>{
  const result=allocationReplay();
  assert.equal(displayPaise(101),'₹1.01');
  assert.equal(displayPaise(null),'Unavailable');
  assert.equal(displayPaise(result.bestFeasiblePaise),'₹22,000');
  assert.deepEqual(allocationDisplay(result),{proven:true,percent:'15.38%'});
  for(const patch of [{completed:false,termination:'time_limit'},{unresolved:true},{optimalityEstablished:false}]){
    assert.equal(allocationDisplay({...result,search:{...result.search,...patch}}).proven,false);
  }
});
