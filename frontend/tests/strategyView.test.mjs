import test from 'node:test';
import assert from 'node:assert/strict';
import {candidateRoute, expenseRows, strategyView} from '../src/features/fleet-planning/strategyView.ts';
import {formatCurrencyInr} from '../src/utils/format.ts';

// Synthetic candidates only. IDs intentionally sort in the opposite order to backend rank.
function fixture(strategyId = 'Z', cost = 3050) {
  const routeId = 'route-' + strategyId;
  return {
    strategyId, routeId, vehicleId: 'truck-' + strategyId, ownershipType: 'leased',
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
