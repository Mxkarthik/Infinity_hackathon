function shift(date, days) {
  return new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);
}

// Require every calendar day in the lookback. A recorded zero is usable.
function features(history, date) {
  const prior = [];
  for (let i = 1; i <= 28; i++) {
    const observation = history.get(shift(date, -i));
    if (!observation) return null;
    prior.push(observation.actualDemandKg);
  }
  const mean = n => prior.slice(0,n).reduce((sum,x) => sum + x, 0) / n;
  const weekday = new Date(date).getUTCDay();
  // Sunday is the reference category.
  const weekdays = Array.from({length:6}, (_,i) => Number(weekday === i + 1));
  return [prior[0], prior[6], prior[13], mean(7), mean(28), ...weekdays];
}

module.exports = { features, shift };
