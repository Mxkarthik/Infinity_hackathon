const { loadHistory } = require("./dataLoader");
const { laneKey } = require("./schemas");
const { shift, features } = require("./featureEngineering");
const { seasonalNaive, movingAverage7 } = require("./baselineModel");
const { fitRidge } = require("./ridgeRegression");
const { score, empiricalRange } = require("./evaluationMetrics");

function period(rows) {
  return { start: rows[0]?.date ?? null, end: rows.at(-1)?.date ?? null, count: rows.length };
}

function evaluate(train, validation, test) {
  // Insertion order breaks MAE ties in favor of a baseline.
  const models = { seasonalNaive, movingAverage7, ridge: fitRidge(train) };
  const validationScores = {};
  let selectedModel;
  for (const [name,predict] of Object.entries(models)) {
    validationScores[name] = score(validation, predict);
    if (!selectedModel || validationScores[name].metrics.maeKg < validationScores[selectedModel].metrics.maeKg) {
      selectedModel = name;
    }
  }
  // Freeze selection before scoring the held-out period. Each prediction
  // uses actual observations through the preceding calendar day.
  const performance = {};
  for (const [name,predict] of Object.entries(models)) {
    performance[name] = {
      validation: validationScores[name].metrics,
      test: score(test, predict).metrics,
    };
  }
  return { selectedModel, performance, residuals: validationScores[selectedModel].residuals,
    predict: selectedModel === "ridge" ? fitRidge([...train,...validation,...test]) : models[selectedModel] };
}

function scenario(input, predicted, isSynthetic) {
  const { confirmedCargoKg: confirmed, availableLeasedCapacityKg: leased, securedSpotCapacityKg: spot } = input;
  if (confirmed === undefined) return null;
  const total = Math.max(confirmed, predicted);
  return {
    demand: {
      confirmedCargoKg: confirmed, forecastLaneDemandKg: total,
      unconfirmedForecastRemainderKg: total - confirmed, scope: "lane_specific", isSynthetic,
      disclaimer: "Planning scenario only. Only confirmed cargo may be allocated.",
    },
    potentialCapacityShortageKg: leased === undefined ? null : Math.max(0, total - leased),
    additionalSpotCapacityRequiredKg: leased === undefined || spot === undefined ? null : Math.max(0, total - leased - spot),
  };
}

function createDemandService({ records, now = Date.now } = {}) {
  let lanes;
  try {
    lanes = loadHistory(records);
  } catch {
    // Never replace a broken real feed with demo demand.
    console.warn("Demand history unavailable. Check the configured file and daily record schema.");
  }

  function run(input, metricsOnly = false) {
    const { originHub, destinationHub, cargoCategory, predictionDate } = input;
    const generatedAtIso = new Date(now()).toISOString();
    const history = lanes?.get(laneKey(input));
    const warnings = [];
    const cutoff = generatedAtIso.slice(0,10);
    const observations = history ? [...history.values()]
      .filter(r => r.date < predictionDate && r.date < cutoff)
      .sort((a,b) => a.date.localeCompare(b.date)) : [];
    const isSynthetic = observations.length ? observations.some(r => r.isSynthetic) : null;
    const base = {
      originHub, destinationHub, cargoCategory, predictionDate, generatedAtIso, isSynthetic,
      provenance: { ...period(observations), sources: [...new Set(observations.map(r => r.source))] },
      warnings,
    };
    const unavailable = reason => ({
      ...base, status: "insufficient_data", reason, selectedModel: null, performance: null,
      ...(metricsOnly ? {} : { predictedDemandKg: null, forecastRange: null, scenario: null }),
    });
    if (!lanes) return unavailable("history_unavailable");
    if (!history) return unavailable("unknown_lane_or_category");
    if (isSynthetic) warnings.push("Includes synthetic data. This is not observed market demand.");
    if (predictionDate > cutoff) return unavailable("requires_completed_prior_day");
    if (observations.length < 84) return unavailable("insufficient_history");
    const prior = new Map(observations.map(row => [row.date,row]));
    if (observations.some((r,i) => i && shift(observations[i-1].date,1) !== r.date)) {
      warnings.push("Missing days excluded along with affected lag windows.");
    }
    const x = features(prior, predictionDate);
    if (!x) return unavailable("incomplete_recent_history");
    const validationStart = shift(predictionDate,-56);
    const testStart = shift(predictionDate,-28);
    const train = [], validation = [], test = [];
    for (const {date,actualDemandKg} of observations) {
      const vector = features(prior,date);
      if (!vector) continue;
      const fold = date < validationStart ? train : date < testStart ? validation : test;
      fold.push({ date, x: vector, y: actualDemandKg });
    }
    base.partitions = { train: period(train), validation: period(validation), test: period(test) };
    if (train.length < 28 || validation.length < 14 || test.length < 14) return unavailable("insufficient_complete_windows");
    const {selectedModel, performance, residuals, predict} = evaluate(train,validation,test);
    warnings.push("One-day estimates only. Validation residual ranges do not guarantee coverage.",
      "Lane demand does not measure return booking probability.");
    const result = { ...base, status: "success", selectedModel, performance };
    if (metricsOnly) return result;
    const predictedDemandKg = predict(x);
    return { ...result, predictedDemandKg, forecastRange: empiricalRange(predictedDemandKg,residuals),
      scenario: scenario(input,predictedDemandKg,isSynthetic) };
  }
  return { forecast: input => run(input), metrics: input => run(input,true) };
}

module.exports = { createDemandService };
