import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calendarDay, percentageToBasisPoints, createPaymentPlan,
  createProposal, isProposalExpired, type ProposalInput,
} from '../src/proposal.js';

const demo: ProposalInput = {
  id: 'GX-123',
  client: 'Cliente de Teste',
  project: 'Website de Exemplo',
  issuedOn: '2026-11-07',
  validDays: 30,
  lines: [
    { description: 'Desenvolvimento', hours: 10, hourlyRate: 80 },
    { description: 'Suporte', hours: 2, hourlyRate: 50, expenses: 20 },
  ],
  discountPct: 10,
  contingencyPct: 5,
  paymentStages: [
    { title: 'Início', percentage: 30 },
    { title: 'Entrega', percentage: 70 },
  ],
  notes: 'Contrato sujeito a aceite.',
};

test('accepts leap-day dates and rejects impossible calendar dates', () => {
  assert.equal(calendarDay('2024-02-29').toISOString(), '2024-02-29T00:00:00.000Z');
  for (const invalid of ['2026-02-29', '2026-04-31', '2026-1-1', 'bad']) {
    assert.throws(() => calendarDay(invalid), RangeError);
  }
});

test('rejects extra percentage digits even when almost equal to whole basis points', () => {
  for (const invalid of [0.000000001, 0.289999999, 10.000000001, 99.999999999]) {
    assert.throws(() => percentageToBasisPoints(invalid), /at most two decimal places/);
  }
  assert.equal(percentageToBasisPoints(0.29), 29);
  assert.equal(percentageToBasisPoints(57.29), 5729);
  assert.throws(() => createProposal({ ...demo, discountPct: 10.000000001 }), /discountPct/);
  assert.throws(() => createProposal({ ...demo, contingencyPct: 0.000000001 }), /contingencyPct/);
  assert.throws(() => createPaymentPlan(100, [
    { title: 'Início', percentage: 49.999999999 },
    { title: 'Entrega', percentage: 50.000000001 },
  ]), /stage percentage/);
});

test('enforces precise percentage inputs', () => {
  assert.equal(percentageToBasisPoints(12.34), 1234);
  assert.equal(percentageToBasisPoints(100), 10000);
  for (const invalid of [-1, 101, 2.345, Infinity, NaN]) {
    assert.throws(() => percentageToBasisPoints(invalid), RangeError);
  }
});

test('allocates every cent exactly to payment stages', () => {
  const plan = createPaymentPlan(101, [
    { title: 'A', percentage: 33.33 },
    { title: 'B', percentage: 33.33 },
    { title: 'C', percentage: 33.34 },
  ]);
  assert.deepEqual(plan.map(stage => stage.amountCents), [34, 33, 34]);
  assert.equal(plan.reduce((s, stage) => s + stage.amountCents, 0), 101);
  const oneCent = createPaymentPlan(1, [
    { title: 'Início', percentage: 50 },
    { title: 'Entrega', percentage: 50 },
  ]);
  assert.deepEqual(oneCent.map(stage => stage.amountCents), [1, 0]);
});

test('rejects invalid payment stage splits', () => {
  assert.throws(() => createPaymentPlan(100, []), RangeError);
  assert.throws(() => createPaymentPlan(100, [
    { title: 'Início', percentage: 30 },
    { title: 'Entrega', percentage: 60 },
  ]), /100/);
  assert.throws(() => createPaymentPlan(100, [
    { title: '', percentage: 100 },
  ]), RangeError);
  assert.throws(() => createPaymentPlan(-1, [
    { title: 'Total', percentage: 100 },
  ]), RangeError);
});

test('creates detailed, discounted proposals with exact totals', () => {
  const result = createProposal(demo);
  assert.equal(result.issuedOn, '2026-11-07');
  assert.equal(result.expiresOn, '2026-12-07');
  assert.equal(result.items.length, 2);
  assert.equal(result.items[0].totalCents, 80000);
  assert.equal(result.items[1].totalCents, 12000);
  assert.equal(result.subtotalCents, 92000);
  assert.equal(result.discountCents, 9200);
  assert.equal(result.contingencyCents, 4140);
  assert.equal(result.totalCents, 86940);
  assert.equal(result.stages[0].amountCents, 26082);
  assert.equal(result.stages[1].amountCents, 60858);
});

test('default installments are balanced and preserve the exact total', () => {
  const result = createProposal({
    ...demo,
    discountPct: 0,
    contingencyPct: 0,
    paymentStages: undefined,
  });
  assert.equal(result.stages.length, 2);
  assert.deepEqual(result.stages.map(stage => stage.percentage), [50, 50]);
  assert.equal(result.stages[0].amountCents + result.stages[1].amountCents, result.totalCents);
});

test('does not modify the proposal input', () => {
  const source = structuredClone(demo);
  createProposal(demo);
  assert.deepEqual(demo, source);
});

test('rejects invalid customer, project, budget and validity data', () => {
  const invalid: ProposalInput[] = [
    { ...demo, id: 'spaces not allowed' },
    { ...demo, client: '   ' },
    { ...demo, project: '\nInjected' },
    { ...demo, issuedOn: '2026-02-30' },
    { ...demo, validDays: 0 },
    { ...demo, validDays: 366 },
    { ...demo, lines: [] },
    { ...demo, discountPct: 100.01 },
    { ...demo, contingencyPct: 12.345 },
    { ...demo, lines: [{ description: 'Dev', hours: -1, hourlyRate: 1 }] },
    { ...demo, lines: [{ description: 'Dev', hours: 2, hourlyRate: Infinity }] },
  ];
  for (const input of invalid) assert.throws(() => createProposal(input));
});

test('rejects invisible bidi controls in notes while preserving normal paragraphs', () => {
  for (const notes of ['\u202eReverse', 'A\u2066B', 'Invalid\u007f']) {
    assert.throws(() => createProposal({ ...demo, notes }), RangeError);
  }
  assert.equal(createProposal({ ...demo, notes: 'Entrega\nAprovação' }).notes, 'Entrega\nAprovação');
});

test('detects expiry only after the last valid day', () => {
  const proposal = createProposal(demo);
  assert.equal(isProposalExpired(proposal, '2026-12-07'), false);
  assert.equal(isProposalExpired(proposal, '2026-12-08'), true);
  assert.throws(() => isProposalExpired(proposal, '2026-02-30'), RangeError);
});

test('keeps the last representable expiration date and rejects larger years', () => {
  const proposal = createProposal({ ...demo, issuedOn: '9999-12-30', validDays: 1 });
  assert.equal(proposal.expiresOn, '9999-12-31');
  assert.equal(isProposalExpired(proposal, '9999-12-31'), false);
  assert.throws(() => createProposal({
    ...demo, issuedOn: '9999-12-30', validDays: 2,
  }), /expiration date/);
});

test('zero discount and contingency still yield a well-defined proposal', () => {
  const proposal = createProposal({
    ...demo,
    lines: [{ description: 'Auditoria', hours: 0, hourlyRate: 0 }],
    discountPct: 0,
    contingencyPct: 0,
    paymentStages: [{ title: 'Única', percentage: 100 }],
  });
  assert.equal(proposal.totalCents, 0);
  assert.equal(proposal.stages[0].amountCents, 0);
});

test('rejects gaps in the budget item and payment stage arrays', () => {
  const lines = new Array<ProposalInput['lines'][number]>(2);
  lines[1] = demo.lines[1];
  assert.throws(() => createProposal({ ...demo, lines }), /budget item/u);
  const onlyGap = new Array<ProposalInput['lines'][number]>(1);
  assert.throws(() => createProposal({ ...demo, lines: onlyGap }), /budget item/u);
  const stages = [{ title: 'Entrega', percentage: 100 }];
  stages.length = 2;
  assert.throws(() => createPaymentPlan(100, stages), /invalid payment stage/u);
});

test('proposal items do not carry private or unknown input metadata into serialization', () => {
  const line = { description: ' Revisão ', hours: 2, hourlyRate: 40, expenses: 5,
    internalNote: 'somente para uso interno', totalCents: 1 };
  const proposal = createProposal({ ...demo, lines: [line] });
  assert.deepEqual(JSON.parse(JSON.stringify(proposal)).items, [
    { description: 'Revisão', hours: 2, hourlyRate: 40, expenses: 5, totalCents: 8500 },
  ]);
  assert.equal(line.internalNote, 'somente para uso interno');
});

test('rejects direction and terminal controls in all proposal text fields', () => {
  for (const unsafe of ['Texto\u202e123', 'Texto\u2066ABC', 'Texto\u009b1', 'Texto\u200eABC',
    'Texto\u061cABC', 'Texto\u2028Outro', 'Texto\u007fABC']) {
    for (const input of [
      { ...demo, client: unsafe },
      { ...demo, project: unsafe },
      { ...demo, lines: [{ ...demo.lines[0], description: unsafe }] },
      { ...demo, paymentStages: [{ title: unsafe, percentage: 100 }] },
      { ...demo, notes: unsafe },
    ]) assert.throws(() => createProposal(input), RangeError);
  }
  const safe = 'Revisão 👩‍💻 — Português — العربية';
  assert.equal(createProposal({ ...demo, client: safe, notes: safe + '\nNova linha\tOK' }).client, safe);
  assert.equal(createProposal({ ...demo, notes: safe + '\nNova linha\tOK' }).notes,
    safe + '\nNova linha\tOK');
});
