// Center the response and standardize columns on the training fold only.
// Unit L2 penalty makes the Gram matrix positive definite even for constant lanes.
function fitRidge(rows) {
  const n = rows.length;
  const p = rows[0].x.length;
  const avg = fn => rows.reduce((sum,r) => sum + fn(r), 0) / n;
  const intercept = avg(r => r.y);
  const means = rows[0].x.map((_,j) => avg(r => r.x[j]));
  const scales = means.map((m,j) => Math.sqrt(avg(r => (r.x[j] - m) ** 2)) || 1);
  const transform = x => x.map((v,j) => (v - means[j]) / scales[j]);
  const gram = Array.from({length:p}, (_,i) => Array.from({length:p}, (_,j) => Number(i === j)));
  const rhs = Array(p).fill(0);
  for (const {x,y} of rows) {
    const z = transform(x);
    for (let i = 0; i < p; i++) {
      rhs[i] += z[i] * (y - intercept);
      for (let j = 0; j < p; j++) gram[i][j] += z[i] * z[j];
    }
  }
  // Gaussian elimination without pivoting on the positive definite system.
  for (let i = 0; i < p; i++) {
    for (let j = i + 1; j < p; j++) {
      const ratio = gram[j][i] / gram[i][i];
      for (let k = i; k < p; k++) gram[j][k] -= ratio * gram[i][k];
      rhs[j] -= ratio * rhs[i];
    }
  }
  for (let i = p - 1; i >= 0; i--) {
    for (let j = i + 1; j < p; j++) rhs[i] -= gram[i][j] * rhs[j];
    rhs[i] /= gram[i][i];
  }
  return x => Math.max(0, transform(x).reduce((sum,v,j) => sum + v * rhs[j], intercept));
}

module.exports = { fitRidge };
