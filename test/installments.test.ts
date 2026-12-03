import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateInstallments, roundMoneyToCents } from '../src/calculator.js';

test('reparte os centavos restantes nas primeiras parcelas', () => {
  assert.deepEqual(calculateInstallments(100, 3), [3334, 3333, 3333]);
  assert.deepEqual(calculateInstallments(0.02, 3), [1, 1, 0]);
  assert.deepEqual(calculateInstallments(10.075, 2), [504, 504]);
});

test('preserva a soma em centavos nos dois limites de quantidade', () => {
  const total = 90_071_992_547_409.9;
  for (const count of [1, 7, 120]) {
    const parcelas = calculateInstallments(total, count);
    assert.equal(parcelas.length, count);
    assert.ok(parcelas.every(Number.isSafeInteger));
    assert.equal(parcelas.reduce((sum, cents) => sum + cents, 0), roundMoneyToCents(total));
    assert.ok(parcelas[0] - parcelas[count - 1] <= 1);
  }
});

test('rejeita quantidades e totais inválidos', () => {
  for (const count of [0, 1.5, 121, Infinity]) {
    assert.throws(() => calculateInstallments(100, count), RangeError);
  }
  for (const total of [-1, NaN, Infinity, 1e15]) {
    assert.throws(() => calculateInstallments(total, 2), RangeError);
  }
});
