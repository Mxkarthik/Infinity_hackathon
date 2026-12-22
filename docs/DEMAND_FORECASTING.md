# Daily directional cargo forecasts

Use the backend for one-day lane totals in kg. Each origin, destination and category combination is independent. Reverse-lane demand cannot establish the probability of a return booking. Forecasts never call allocation, create shipments or reserve capacity.

## Data and time

Default history is [synthetic-v1.json](../backend/data/demand/synthetic-v1.json). Reproduce from backend with `node data/demand/generate.js`. The fixed seed produces 210 daily observations per lane from 2025-01-01 through 2025-07-29. The three general cargo lanes are Anakapalli → Hyderabad, Hyderabad → Anakapalli and Anakapalli → Visakhapatnam. All figures are fictional, including weekday effects, dips, spikes and recorded zeros.

For real data set DEMAND_HISTORY_PATH to a private JSON array file outside the repository and restart. The configured file replaces the demo. The service reads a snapshot at startup. Each object must have these exact fields.

```json
{
  "date": "2025-01-01",
  "originHub": "Anakapalli",
  "destinationHub": "Hyderabad",
  "cargoCategory": "general",
  "actualDemandKg": 0,
  "source": "illustrative-schema-example",
  "isSynthetic": true
}
```

This example illustrates the schema only. Supply one daily total per directional lane and category. Use completed UTC calendar dates (YYYY-MM-DD from 1900), consistent hub names and actual observed demand. Aggregate upstream and check that capacity limits did not censor demand. Omitting a date preserves a gap. A zero records an observed day without demand. Duplicate keys, invalid rows and unreadable files disable forecasting without falling back to demo values. The service trusts the source labels. Any synthetic row in the historical slice marks the entire result synthetic.

## HTTP

POST /api/v1/demand/forecast accepts JSON. The first four fields are required. Names are trimmed, case sensitive and 1–150 characters. Kilograms must be finite numbers between 0 and 1 billion inclusive.

```json
{
  "originHub": "Anakapalli",
  "destinationHub": "Hyderabad",
  "cargoCategory": "general",
  "predictionDate": "2025-07-30",
  "confirmedCargoKg": 6000,
  "availableLeasedCapacityKg": 7000,
  "securedSpotCapacityKg": 500
}
```

GET /api/v1/demand/model/metrics?originHub=Anakapalli&destinationHub=Hyderabad&cargoCategory=general&predictionDate=2025-07-30

GET requires those four query parameters. Both endpoints return direct JSON with the lane, date, generatedAtIso, status, isSynthetic, provenance (start, end, count, sources), warnings, selectedModel and performance. On success partitions contains train, validation and test, each with start, end and count of usable target observations. Performance is indexed by seasonalNaive, movingAverage7 and ridge, each containing validation and test objects with maeKg, rmseKg and wapePercent. GET excludes predictedDemandKg, forecastRange and scenario.

Abbreviated POST result from the synthetic example, rounded for display:

```json
{
  "status": "success",
  "isSynthetic": true,
  "selectedModel": "ridge",
  "predictedDemandKg": 7137.85,
  "forecastRange": {"lowerKg": 2045.76, "upperKg": 7907.51, "validationCount": 28},
  "scenario": {
    "demand": {
      "confirmedCargoKg": 6000,
      "forecastLaneDemandKg": 7137.85,
      "unconfirmedForecastRemainderKg": 1137.85,
      "scope": "lane_specific",
      "isSynthetic": true,
      "disclaimer": "Planning scenario only. Only confirmed cargo may be allocated."
    },
    "potentialCapacityShortageKg": 137.85,
    "additionalSpotCapacityRequiredKg": 0
  }
}
```

HTTP 400 indicates invalid input. HTTP 200 with status insufficient_data includes reason and null metrics and prediction fields where applicable. Reasons are history_unavailable, unknown_lane_or_category, requires_completed_prior_day, insufficient_history, incomplete_recent_history and insufficient_complete_windows. Synthetic status is null when no eligible observations exist. Never display an unavailable forecast as zero.

## Planning and voice integration

Send confirmed kg for this lane, day and category to obtain scenario. Omission yields null scenario. The raw prediction remains independent of bookings. Planning total is max(confirmed, prediction). Remainder is planning total less confirmed. The potential shortage is the positive part of total less available leased kg. Additional spot kg also subtracts already secured spot capacity. Supply total usable capacities before subtracting bookings. Missing capacity inputs yield null for dependent values. Explicit zero means none secured.

Use scenario.demand with [PlanningRequest](OPTIMIZATION_API.md) only when positive confirmed kg matches the shipment and scope exactly. Never copy lane totals across multiple shipments or turn the remainder into a load. Capacity estimates ignore vehicle indivisibility, driver duty, route restrictions and deadlines. They do not prove fleet feasibility. Voice clients should state the date, lane, synthetic status and limitations aloud, and distinguish secured loads from the forecast. No voice changes are required by the backend.

## Method and limitations

Only dates before prediction and before the current UTC day are eligible. Use today with completed history through yesterday or replay a historical cutoff. No recursive forecasts. Each target needs 28 consecutive prior dates. A gap excludes that date and affected subsequent windows. Features are lag 1, 7 and 14 kg, trailing 7 and 28 day means and six weekday indicators with Sunday as reference.

- Seasonal naïve predicts the value seven calendar days earlier.
- Moving average predicts the mean of the previous seven observations.
- Ridge minimizes squared error plus the sum of squared coefficients with unit penalty. Training-only column standardization, unpenalized intercept and nonnegative clipping are applied. Constant columns use scale one.

The last 28 calendar days before prediction are held out, the preceding 28 are validation, and earlier usable targets train the models. Require at least 84 observations and 28/14/14 usable train/validation/test targets. Compare all models by validation MAE, breaking ties in the order listed. Score fixed training fits on held-out data using actual prior-day history for each one-step prediction. After evaluation, refit selected ridge on all usable prior targets for serving. Historical replay assumes observations were available at day close. No publication or revision timestamps are modeled.

MAE averages absolute errors. RMSE is the square root of mean squared error. WAPE is 100 times total absolute error divided by total actual kg, null for a zero denominator. At least 20 validation residuals support a descriptive range using nearest-rank 10th and 90th percentiles of actual minus prediction added to the forecast, floored at zero. Otherwise forecastRange is null. Selection uses the same validation sample, so coverage is uncalibrated.

### Measured synthetic replay for Anakapalli → Hyderabad on 2025-07-30

126 training targets (Jan 29–Jun 3), 28 validation (Jun 4–Jul 1), 28 held out (Jul 2–29). All dates in 2025.

| Model | Validation MAE kg | Validation RMSE kg | Validation WAPE % | Test MAE kg | Test RMSE kg | Test WAPE % |
|---|---:|---:|---:|---:|---:|---:|
| Seasonal naïve | 1823.46 | 3042.79 | 22.94 | 1325.54 | 3386.07 | 15.07 |
| Moving average | 2525.78 | 3107.27 | 31.77 | 2699.70 | 4041.01 | 30.69 |
| Ridge | 1240.08 | 2150.24 | 15.60 | 1412.07 | 2898.18 | 16.05 |

Ridge won validation MAE. Seasonal naïve had lower held-out MAE. These results describe this synthetic snapshot only.
