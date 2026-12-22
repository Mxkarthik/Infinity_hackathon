// Inputs are JSON numbers. Interpret their shortest decimal spelling exactly,
// including exponent notation. BigInt intermediates avoid binary rounding of
// rates, division results and half-paise ties. Public paise are safe integers.
function nonnegative(value) {
  if (!Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER) {
    throw new RangeError("Expected a finite nonnegative value in safe range");
  }
  return value;
}

function positive(value) {
  if (nonnegative(value) === 0) throw new RangeError("Expected a positive divisor");
  return value;
}

function integer(value) {
  if (!Number.isSafeInteger(value)) throw new RangeError("Expected a safe integer");
  return value;
}

function decimal(value) {
  nonnegative(Math.abs(value));
  const [mantissa, exponent = "0"] = value.toString().split("e");
  const [whole, fraction = ""] = mantissa.split(".");
  const scale = fraction.length - Number(exponent);
  return [BigInt(whole + fraction) * 10n ** BigInt(Math.max(0, -scale)),
    10n ** BigInt(Math.max(0, scale))];
}

// Round a*b*scale/divisor once to the nearest integer, ties away from zero.
// The first factor may be signed (e.g. a contribution).
function roundedRatio(a, b, divisor, scale = 1) {
  if (!Number.isFinite(a)) throw new RangeError("Invalid numerator");
  const [x, dx] = decimal(a);
  const [y, dy] = decimal(nonnegative(b));
  const [z, dz] = decimal(positive(divisor));
  const n = x * y * dz * BigInt(integer(positive(scale)));
  const d = dx * dy * z;
  const magnitude = ((n < 0n ? -n : n) + d / 2n) / d;
  return integer(Number(n < 0n ? -magnitude : magnitude));
}

function inrToPaise(amountInr, currency = "INR") {
  if (currency !== "INR") throw new RangeError("Only INR is supported");
  return roundedRatio(amountInr, 100, 1);
}

// Reject amounts whose paise would be lost in a numeric INR response.
function paiseToInr(amountPaise) {
  const inr = integer(amountPaise) / 100;
  if (inrToPaise(inr) !== amountPaise) throw new RangeError("INR conversion loses precision");
  return inr;
}

module.exports = { nonnegative, positive, integer, roundedRatio, inrToPaise, paiseToInr };
