function score(rows, predict) {
  const residuals = rows.map(({x,y}) => y - predict(x));
  const absolute = residuals.reduce((a,e) => a + Math.abs(e), 0);
  const total = rows.reduce((a,r) => a + r.y, 0);
  return { residuals, metrics: {
    maeKg: absolute / rows.length,
    rmseKg: Math.sqrt(residuals.reduce((a,e) => a + e * e, 0) / rows.length),
    wapePercent: total === 0 ? null : 100 * absolute / total,
  }};
}

function empiricalRange(prediction, residuals) {
  if (residuals.length < 20) return null;
  const sorted = residuals.slice().sort((a,b) => a - b);
  const endpoint = q => Math.max(0, prediction + sorted[Math.ceil(q * sorted.length) - 1]);
  return { lowerKg: endpoint(0.1), upperKg: endpoint(0.9), validationCount: sorted.length };
}

module.exports = { score, empiricalRange };
