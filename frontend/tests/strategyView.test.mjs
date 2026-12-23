import test from 'node:test';
import assert from 'node:assert/strict';
import {candidateRoute, expenseRows, strategyView} from '../src/features/fleet-planning/strategyView.ts';
import {computeEcoImpactMetrics} from '../src/features/fleet-planning/ecoImpact.ts';
import {formatCurrencyInr} from '../src/utils/format.ts';
import {estimateDemoRoutes} from '../src/features/fleet-planning/planningPreview.ts';
import {MOCK_FLEET_VEHICLES} from '../src/services/mocks/fleet.mock.ts';

// Synthetic candidates only. IDs intentionally sort in the opposite order to backend rank.
function fixture(strategyId = 'Z', cost = 3050) {
  const routeId = 'route-' + strategyId;
  return {
    strategyId, routeId, vehicleId: 'truck-' + strategyId, label: 'Route ' + strategyId, ownershipType: 'leased',
    feasibilityStatus: 'feasible', costBreakdown: {}, modeledExpenditureInr: cost,
    estimatedContributionInr: 1450, contributionMarginPercent: 32.22, costPerTonneInr: 381.25,
    capacityUtilizationPercent: 80, deliveryTimeSlackMinutes: 30, freightRevenueInr: 4500,
    distanceKm: 100, travelDurationMinutes: 120, completionDurationMinutes: 150,
    routeGeometry: {type:'LineString',coordinates:[[83,17],[82,18],[84,16]]},
    tollResult: {routeId}, financialEvaluation: {
      vehicleId: 'truck-' + strategyId, routeId, comparable: true, currency:'INR',
      financialCompleteness:'complete_modeled', missingExpenses:[],
      linesPaise: {fuel:190000,driver:50000,handling:30000,toll:25000,maintenance:10000},
    },
  };
}

function revision() {
  return {request:{requestId:'current'}, result:{status:'success',
    recommendedStrategy:fixture(), alternatives:[fixture('A',3450)]}};
}

test('INR rows preserve paise and zero independently from missing or inapplicable expenses', () => {
  const item = fixture();
  assert.deepEqual(expenseRows(item).map(row => row.value), [1900,500,300,250,100]);
  assert.equal(formatCurrencyInr(item.costPerTonneInr), '₹381.25');
  Object.assign(item.financialEvaluation.linesPaise, {fuel:101, toll:null, maintenance:0, driver:'not_applicable'});
  const rows = expenseRows(item);
  assert.deepEqual(rows.map(row => row.value), [1.01,null,300,null,0]);
  assert.equal(rows[1].note,'Not applicable');
  assert.equal(rows[3].note,'Unavailable');
});

test('partially inclusive spot quote plots only the quote and excluded charges', () => {
  const item = fixture();
  item.ownershipType = 'spot';
  const lines = item.financialEvaluation.linesPaise;
  for (const key of ['fuel','driver','maintenance','toll']) lines[key] = {coveredBy:'spotQuotation'};
  lines.spotQuotation = 350000;
  const rows = expenseRows(item);
  assert.deepEqual(rows.filter(r => r.value !== null).map(r => r.value), [300,3500]);
  assert.equal(rows[3].note,'Included in spot quote');
});

test('inspection keeps backend order, financial and geometry identity, and original revision', () => {
  const rev = revision();
  const alt = rev.result.alternatives[0];
  alt.routeGeometry = {type:'MultiLineString',coordinates:[[[77,11],[78,12]],[[78,12],[79,10]]]};
  const before = structuredClone(rev);
  const view = strategyView(rev,'current','A');
  assert.deepEqual(view.ranked.map(c => c.strategyId),['Z','A']);
  assert.equal(view.candidate.modeledExpenditureInr,3450);
  const {routing,bounds} = candidateRoute(view.candidate);
  assert.deepEqual(bounds,[[77,10],[79,12]]);
  assert.equal(routing.routes.length,1);
  assert.equal(routing.routes[0].geometry,alt.routeGeometry);
  assert.equal(routing.routes[0].routeId,alt.routeId);
  assert.deepEqual(rev,before);
});

test('line bounds include intermediate points and reject absent, malformed or mismatched routes', () => {
  const item = fixture();
  assert.deepEqual(candidateRoute(item).bounds,[[82,16],[84,18]]);
  for (const coordinates of [[],[[1,2]],[[1,2],[1,2]],[[1,2],[1,95]],[[180.5,0],[0,1]],[[NaN,2],[1,0]]]) {
    assert.deepEqual(candidateRoute({...item,routeGeometry:{type:'LineString',coordinates}}).routing.routes,[]);
  }
  assert.equal(candidateRoute({...item,routeGeometry:null}).routing.status,'unavailable');
  item.financialEvaluation.routeId = 'foreign';
  assert.equal(candidateRoute(item).bounds,null);
});

test('edits, late results, domain failures and incomplete evidence remove active financial and route data', () => {
  const rev = revision();
  for (const id of [undefined,'newer']) {
    const stale = strategyView(rev,id);
    assert.equal(stale.outdated,true);
    assert.equal(stale.candidate,null);
    assert.equal(candidateRoute(stale.candidate).bounds,null);
  }
  for (const status of ['insufficient_data','no_feasible_plan']) {
    rev.result.status = status;
    assert.deepEqual(strategyView(rev,'current').ranked,[]);
  }
  rev.result.status = 'success';
  rev.result.alternatives[0].financialEvaluation.missingExpenses = ['toll'];
  assert.equal(strategyView(rev,'current','A').candidate.strategyId,'Z');
  rev.result.recommendedStrategy.modeledExpenditureInr = null;
  assert.equal(strategyView(rev,'current').candidate,null);
});

import {trafficFeatures,TRAFFIC_COLORS,classifyAndDeduplicateRoutes} from '../src/features/fleet-planning/visualization/RouteTrackLayers.ts';
import {rankedRoutes} from '../src/features/fleet-planning/strategyView.ts';

test('route congestion colors are section-bound, with uncovered and expired geometry gray',()=>{
  const points=Array.from({length:6},(_,i)=>[83+i*0.01,17]);
  const road={routeId:'route',geometry:{type:'LineString',coordinates:points},trafficExpiresAtIso:'2030-01-01T00:05:00Z',
    trafficSegments:[{start:0,end:1,speedRatio:.8},{start:1,end:3,speedRatio:.5},{start:2,end:3,speedRatio:.49},{start:4,end:5,speedRatio:null},{start:2,end:999,speedRatio:1}]};
  const features=trafficFeatures(road,Date.parse('2030-01-01T00:00:00Z')).features;
  assert.deepEqual(features.map(f=>f.properties.color),[TRAFFIC_COLORS.green,TRAFFIC_COLORS.yellow,TRAFFIC_COLORS.red,TRAFFIC_COLORS.gray]);
  assert.deepEqual(features.map(f=>f.geometry.coordinates),[points.slice(0,2),points.slice(1,3),points.slice(2,4),points.slice(3,6)]);
  assert.equal(trafficFeatures(road,Date.parse('2030-01-01T00:05:00Z')).features[0].properties.color,TRAFFIC_COLORS.gray);
});

test('switching selected route promotes actual alternative without changing backend recommendation',()=>{
  const original=fixture(),alt=fixture('A',3450);
  alt.routeGeometry={type:'LineString',coordinates:[[83,17],[83.5,17.2],[84,16]]};
  const result=rankedRoutes([original,alt],alt);
  assert.equal(result.routes[0].isRecommended,true);
  assert.equal(result.routes[1].estimatedCostInr,3450);
  const selected=classifyAndDeduplicateRoutes(result.routes,alt.routeId);
  assert.equal(selected[0].route.routeId,alt.routeId);
  assert.equal(selected[0].role,'optimized');
  assert.notEqual(selected[1].role,'optimized');
  assert.equal(selected[1].route.routeId,original.routeId);
  assert.equal(selected[1].route.isRecommended,true);
});

test('eco impact uses direct distance and mileage, and never invents a comparison route',()=>{
  const primary=fixture('Z');
  Object.assign(primary,{estimatedCo2Kg:53.6,tripEstimate:{
    outboundFuelLitres:20,trafficFuelLitres:1,estimatedOutboundCo2Kg:53.6,estimatedTrafficCo2Kg:2.68,
    assumptions:{effectiveMileageKmPerLitre:5,fuelType:'diesel',co2KgPerLitre:2.68},
  }});
  const alternative=fixture('A');
  Object.assign(alternative,{distanceKm:110,estimatedCo2Kg:58.96,tripEstimate:{
    outboundFuelLitres:22,trafficFuelLitres:null,estimatedOutboundCo2Kg:58.96,estimatedTrafficCo2Kg:null,
    assumptions:{effectiveMileageKmPerLitre:5,fuelType:'diesel',co2KgPerLitre:2.68},
  }});
  const routes=rankedRoutes([primary,alternative],primary);
  const metrics=computeEcoImpactMetrics({recommendedStrategy:primary,routingResult:routes,
    selectedOsrmRouteId:primary.routeId,co2KgPerLitre:2.68});
  assert.equal(metrics.estimatedDirectCo2Kg,53.6);
  assert.equal(metrics.estimatedTrafficCo2Kg,2.68);
  assert.equal(metrics.routeComparisons.find(route=>route.routeId===alternative.routeId).isLowestEmission,false);

  const single=computeEcoImpactMetrics({recommendedStrategy:primary,
    routingResult:rankedRoutes([primary],primary),selectedOsrmRouteId:primary.routeId});
  assert.equal(single.co2SavedKg,0);
  assert.equal(single.reductionPercent,0);
  assert.equal(single.comparisonBaselineLabel,'No alternative route available');
});

test('synthetic FR-003 route preview shows detailed costs and never overloads a vehicle',()=>{
  const shipment={
    shipmentId:'FR-003',sourceMode:'existing_freight',origin:'Visakhapatnam',destination:'Anakapalli',
    confirmedCargoKg:6000,freightRevenueInr:3200,loadingUnloadingMinutes:30,isSynthetic:true,
  };
  const estimates=estimateDemoRoutes({
    routes:[
      {routeId:'short',label:'TomTom route preview',distanceKm:25.8,durationMinutes:43,trafficDelayMinutes:0},
      {routeId:'long',label:'Alternative 1',distanceKm:32.1,durationMinutes:69,trafficDelayMinutes:12},
      {routeId:'unknown-traffic',label:'Alternative 2',distanceKm:48.9,durationMinutes:83},
    ],
    vehicles:MOCK_FLEET_VEHICLES,shipment,vehicleSelectionMode:'automatic',
    operationalCosts:{
      dieselPriceInrPerLitre:95,petrolPriceInrPerLitre:105,mileageOverrideKmPerLitre:null,
      driverVariableCostInrPerHour:200,loadingAndHandlingInr:300,
      tollCost:{status:'pending_route_evaluation',amountInr:null},
      maintenanceCost:{status:'unknown',amountInr:null},
      fixedLeaseCost:{status:'tracked_separately',amountInr:null},isFuelPriceIllustrative:true,
    },
    deliveryAllowanceMinutes:150,allowTollRoads:true,
    assumptions:{
      defaultMileageKmPerLitre:5,maintenanceInrPerKm:2.5,leaseInrPerKm:4,
      spotHireInrPerKm:12,tollInrPerKm:2,trafficIdleLitresPerHour:1.5,co2KgPerLitre:2.68,
    },
  });
  assert.equal(estimates.length,3);
  assert.equal(estimates[0].vehicleId,'LT-003');
  assert.equal(estimates[0].utilizationPercent,40);
  assert.equal(estimates[0].isRecommended,true);
  assert.equal(estimates[0].costs.length,7);
  assert.ok(estimates[0].expenditureInr > 0);
  assert.equal(estimates[1].trafficFuelLitres,0.3);
  assert.equal(estimates[1].isRecommended,false);
  assert.equal(estimates[2].costs[1].valueInr,null);
  assert.equal(estimates[2].costs[1].note,'Unavailable · excluded');
  assert.deepEqual(estimateDemoRoutes({
    routes:[{routeId:'short',label:'Route',distanceKm:25.8,durationMinutes:43}],
    vehicles:MOCK_FLEET_VEHICLES,shipment:{...shipment,confirmedCargoKg:16000},
    vehicleSelectionMode:'automatic',
    operationalCosts:{
      dieselPriceInrPerLitre:95,petrolPriceInrPerLitre:105,mileageOverrideKmPerLitre:null,
      driverVariableCostInrPerHour:200,loadingAndHandlingInr:300,
      tollCost:{status:'pending_route_evaluation',amountInr:null},
      maintenanceCost:{status:'unknown',amountInr:null},
      fixedLeaseCost:{status:'tracked_separately',amountInr:null},isFuelPriceIllustrative:true,
    },
    deliveryAllowanceMinutes:150,allowTollRoads:true,
    assumptions:{
      defaultMileageKmPerLitre:5,maintenanceInrPerKm:2.5,leaseInrPerKm:4,
      spotHireInrPerKm:12,tollInrPerKm:2,trafficIdleLitresPerHour:1.5,co2KgPerLitre:2.68,
    },
  }),[]);
});
