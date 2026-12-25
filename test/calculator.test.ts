import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateBudget, calculateBudgetCents, roundMoneyToCents } from '../src/calculator.js';

test('calculates line items and discount', () => {
  assert.equal(calculateBudget([
    { description: 'Desenvolvimento', hours: 10, hourlyRate: 80 },
    { description: 'Deslocamento', hours: 2, hourlyRate: 50, expenses: 20 },
  ], 10), 828);
});

test('rejects invalid budget values', () => {
  assert.throws(() => calculateBudget([{ description: '', hours: 1, hourlyRate: 10 }]), RangeError);
  assert.throws(() => calculateBudget([{ description: 'Dev', hours: -1, hourlyRate: 10 }]), RangeError);
});

test('rounds half a cent up after multiplying hours by the hourly rate', () => {
  assert.equal(calculateBudget([{ description: 'Dev', hours: 0.3, hourlyRate: 3.35 }]), 1.01);
  assert.equal(calculateBudget([{ description: 'Dev', hours: 1, hourlyRate: 10.075 }]), 10.08);
});

test('rounds only after all expenses and the discount have been applied', () => {
  const lines = [
    { description: 'Dev', hours: 1, hourlyRate: 1.115 },
    { description: 'Expense', hours: 0, hourlyRate: 0, expenses: 0.01 },
  ];
  assert.equal(calculateBudget(lines, 10), 1.01);
  assert.equal(calculateBudget(lines.reverse(), 10), 1.01);
  assert.equal(calculateBudget(lines, 100), 0);
});

test('handles scientific notation, finite large totals, and overflow', () => {
  assert.equal(calculateBudget([{ description: 'Dev', hours: 1e-8, hourlyRate: 1e8 }]), 1);
  assert.equal(calculateBudget([{ description: 'Dev', hours: 1, hourlyRate: 1e308 }]), 1e308);
  assert.throws(
    () => calculateBudget([{ description: 'Dev', hours: 2, hourlyRate: 1e308 }]),
    RangeError,
  );
});

test('roundMoneyToCents rejects values beyond exact integer-cent precision', () => {
  assert.equal(roundMoneyToCents(0.015), 2);
  assert.equal(roundMoneyToCents(123.45), 12345);
  assert.throws(() => roundMoneyToCents(1e15), RangeError);
});

test('calculateBudget validates collection and line shapes consistently', () => {
  assert.throws(() => calculateBudget(null as unknown as []), RangeError);
  assert.throws(() => calculateBudget([null] as unknown as []), RangeError);
  assert.throws(() => calculateBudget([{ description: 5, hours: 1, hourlyRate: 10 }] as unknown as []), RangeError);
  assert.throws(() => calculateBudget(Array(10_001).fill({ description: 'Dev', hours: 1, hourlyRate: 1 })), RangeError);
});

test('rejects invisible direction controls in financial descriptions', () => {
  const item = { description: 'Dev', hours: 2, hourlyRate: 100 };
  for (const description of ['\u202EDev', 'Dev\u2066', 'Dev\u007F']) {
    assert.throws(() => calculateBudget([{ ...item, description }]), RangeError);
  }
  assert.equal(calculateBudget([{ ...item, description: 'Revisão de código' }]), 200);
});

test('rejects control characters or overly long item descriptions', () => {
  const line = { description: 'Dev', hours: 2, hourlyRate: 50 };
  assert.equal(calculateBudget([line]), 100);
  assert.throws(() => calculateBudget([{ ...line, description: 'A\nB' }]), RangeError);
  assert.throws(() => calculateBudget([{ ...line, description: 'A'.repeat(161) }]), RangeError);
  assert.equal(calculateBudget([{ ...line, description: 'A'.repeat(160) }]), 100);
});

test('rejects an array with a missing item instead of pricing an empty budget', () => {
  const lines = new Array<{ description: string; hours: number; hourlyRate: number }>(1);
  assert.throws(() => calculateBudget(lines), /invalid budget line/u);
  assert.equal(calculateBudget([]), 0);
});

test('exposes exact integer cents without a conversion to reais', () => {
  assert.equal(calculateBudgetCents([{ description: 'Dev', hours: 1, hourlyRate: 10.075 }]), 1008);
  const atLimit = [{ description: 'Dev', hours: 1, hourlyRate: 90071992547409.9, expenses: 0.01 }];
  assert.equal(calculateBudgetCents(atLimit), Number.MAX_SAFE_INTEGER);
  assert.throws(() => calculateBudgetCents([{ ...atLimit[0], expenses: 0.02 }]), /safe integer cents/);
  assert.equal(calculateBudgetCents(atLimit, 100), 0);
});

test('expenses may be omitted or zero, but explicit null is not a number', () => {
  const line = { description: 'Revisão', hours: 1, hourlyRate: 50 };
  assert.equal(calculateBudgetCents([line]), 5000);
  assert.equal(calculateBudgetCents([{ ...line, expenses: 0 }]), 5000);
  assert.throws(() => calculateBudgetCents([
    { ...line, expenses: null as unknown as number },
  ]), /invalid budget line/);
});

test('rejects incomplete Unicode and C1 or bidi controls in descriptions', () => {
  for (const description of ['Fictício\uD800', 'Fictício\u009b', 'Fictício\u200e', 'Fictício\u061c',
    'Fictício\u2028Outro']) {
    assert.throws(() => calculateBudget([{ description, hours: 1, hourlyRate: 10 }]), RangeError);
  }
  assert.equal(calculateBudget([{ description: 'Revisão 👩‍💻 العربية', hours: 1, hourlyRate: 10 }]), 10);
});
