const test = require("node:test");
const assert = require("node:assert/strict");
const { createRequestBudget } = require("../src/shared/requestBudget");

test("request budgets are isolated by key, expire, and fail closed at capacity", () => {
  let time = 0;
  const budget = createRequestBudget({ maxKeys: 2, now: () => time });
  assert.equal(budget.consume("guest-a", 1, 1000).allowed, true);
  assert.deepEqual(budget.consume("guest-a", 1, 1000), {
    allowed: false,
    retryAfterSeconds: 1,
  });
  assert.equal(budget.consume("guest-b", 1, 1000).allowed, true);
  assert.equal(budget.consume("guest-c", 1, 1000).allowed, false);
  time = 1000;
  assert.equal(budget.consume("guest-c", 1, 1000).allowed, true);
});
