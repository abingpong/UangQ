import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateAmountExpression, splitAmount } from '../lib/calculator.ts';

test('evaluates Indonesian Rupiah arithmetic expressions safely', () => {
  assert.equal(evaluateAmountExpression('25.000 + 15.000'), 40_000);
  assert.equal(evaluateAmountExpression('100.000 - 25.500'), 74_500);
  assert.equal(evaluateAmountExpression('15.000 × 3'), 45_000);
  assert.equal(evaluateAmountExpression('150.000 ÷ 3'), 50_000);
  assert.equal(evaluateAmountExpression('10.000 + 5.000 * 2'), 20_000);
  assert.equal(evaluateAmountExpression('50000'), 50_000);
});

test('rejects invalid expressions, zero, negative results, and division by zero', () => {
  assert.equal(evaluateAmountExpression(''), null);
  assert.equal(evaluateAmountExpression('10.000 ÷ 0'), null);
  assert.equal(evaluateAmountExpression('5.000 - 10.000'), null);
  assert.equal(evaluateAmountExpression('10.000 +'), null);
  assert.equal(evaluateAmountExpression('abc + 1000'), null);
});

test('splits bill amounts cleanly and formats with thousand dots', () => {
  assert.equal(splitAmount('150.000', 3), '50.000');
  assert.equal(splitAmount('50.000 + 25.000', 2), '37.500');
  assert.equal(splitAmount('0', 2), '');
});
