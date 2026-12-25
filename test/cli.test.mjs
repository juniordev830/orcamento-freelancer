import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../cli/proposal.mjs', import.meta.url));
const fixture = fileURLToPath(new URL('../examples/proposta-exemplo.json', import.meta.url));
const run = (args, cwd) => spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8' });

test('checks the proposal without generating Markdown or changing input', () => {
  const dir = mkdtempSync(join(tmpdir(), 'proposal-check-'));
  const original = readFileSync(fixture, 'utf8');
  writeFileSync(join(dir, 'entrada.json'), '\uFEFF' + original);
  const result = run(['--check', 'entrada.json'], dir);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  assert.match(result.stdout, /^Proposta válida\.\s*$/u);
  assert.deepEqual(readdirSync(dir), ['entrada.json']);
  assert.equal(readFileSync(join(dir, 'entrada.json'), 'utf8'), '\uFEFF' + original);
});

test('reports JSON, validation and file size errors without output', () => {
  const dir = mkdtempSync(join(tmpdir(), 'proposal-check-'));
  for (const [data, message] of [
    ['{', /JSON válido/u],
    ['{}', /proposal id/u],
    [' '.repeat(256_001), /256 KB/u],
  ]) {
    writeFileSync(join(dir, 'entrada.json'), data);
    const result = run(['--check', 'entrada.json'], dir);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, message);
    assert.deepEqual(readdirSync(dir), ['entrada.json']);
  }
});

test('rejects missing source or extra arguments for --check', () => {
  const dir = mkdtempSync(join(tmpdir(), 'proposal-check-'));
  for (const args of [['--check'], ['--check', fixture, 'saida.md']]) {
    const result = run(args, dir);
    assert.equal(result.status, 2);
    assert.match(result.stdout, /--check/);
    assert.deepEqual(readdirSync(dir), []);
  }
});

test('ordinary generation writes once and keeps the existing proposal', () => {
  const dir = mkdtempSync(join(tmpdir(), 'proposal-check-'));
  const path = join(dir, 'saida.md');
  const first = run([fixture, 'saida.md'], dir);
  assert.equal(first.status, 0, first.stderr);
  const markdown = readFileSync(path, 'utf8');
  assert.match(markdown, /Proposta de Serviços/u);
  const second = run([fixture, 'saida.md'], dir);
  assert.equal(second.status, 1);
  assert.equal(readFileSync(path, 'utf8'), markdown);
});

test('refuses malformed UTF-8 instead of changing proposal text', () => {
  const dir = mkdtempSync(join(tmpdir(), 'proposal-check-'));
  const original = readFileSync(fixture, 'utf8');
  const split = original.indexOf('Exemplo');
  assert.notEqual(split, -1);
  writeFileSync(join(dir, 'entrada.json'), Buffer.concat([
    Buffer.from(original.slice(0, split)), Buffer.from([0xff]),
    Buffer.from(original.slice(split)),
  ]));
  for (const args of [['--check', 'entrada.json'], ['entrada.json', 'saida.md']]) {
    const result = run(args, dir);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /UTF-8 válido/u);
    assert.deepEqual(readdirSync(dir), ['entrada.json']);
  }
});

test('accepts a valid proposal occupying exactly 256000 bytes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'proposal-check-'));
  const original = readFileSync(fixture);
  writeFileSync(join(dir, 'entrada.json'), Buffer.concat([
    original, Buffer.alloc(256_000 - original.length, 0x20),
  ]));
  const result = run(['--check', 'entrada.json'], dir);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^Proposta válida/u);
});

test('simulates exact installments without changing the proposal', () => {
  const dir = mkdtempSync(join(tmpdir(), 'proposal-installments-'));
  const input = JSON.parse(readFileSync(fixture, 'utf8'));
  Object.assign(input, {
    lines: [{ description: 'Exemplo', hours: 1, hourlyRate: 100.01 }],
    discountPct: 0, contingencyPct: 0,
  });
  const original = JSON.stringify(input);
  writeFileSync(join(dir, 'entrada.json'), original);
  const result = run(['--parcelas', '3', 'entrada.json'], dir);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { totalCentavos: 10001, parcelasCentavos: [3334, 3334, 3333] });
  assert.deepEqual(readdirSync(dir), ['entrada.json']);
  assert.equal(readFileSync(join(dir, 'entrada.json'), 'utf8'), original);
});

test('declines non-integer or out-of-range installment counts', () => {
  const dir = mkdtempSync(join(tmpdir(), 'proposal-installments-'));
  for (const count of ['0', '121', '3.5', '1e2', '-1']) {
    const result = run(['--parcelas', count, fixture], dir);
    assert.equal(result.status, 1, count);
    assert.match(result.stderr, /1 a 120/u);
    assert.equal(result.stdout, '');
  }
  assert.deepEqual(readdirSync(dir), []);
});

test('only returns an installment simulation for a valid proposal', () => {
  const dir = mkdtempSync(join(tmpdir(), 'proposal-installments-'));
  writeFileSync(join(dir, 'entrada.json'), '{}');
  const result = run(['--parcelas', '3', 'entrada.json'], dir);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /proposal id/u);
  assert.equal(result.stdout, '');
});

test('reports only reconciled cent totals as JSON without changing the proposal', () => {
  const dir = mkdtempSync(join(tmpdir(), 'proposal-summary-'));
  const input = JSON.parse(readFileSync(fixture, 'utf8'));
  Object.assign(input, {
    lines: [
      { description: 'Primeiro item', hours: 1, hourlyRate: 10.005 },
      { description: 'Segundo item', hours: 0, hourlyRate: 0, expenses: 0.005 },
    ],
    discountPct: 12.5, contingencyPct: 2.5,
  });
  const original = JSON.stringify(input);
  writeFileSync(join(dir, 'entrada.json'), original);
  const result = run(['--resumo-json', 'entrada.json'], dir);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  assert.deepEqual(JSON.parse(result.stdout), {
    subtotalCentavos: 1002, descontoCentavos: 125, reservaCentavos: 22, totalCentavos: 899,
  });
  const sim = run(['--parcelas', '3', 'entrada.json'], dir);
  assert.equal(sim.status, 0, sim.stderr);
  assert.deepEqual(JSON.parse(sim.stdout), { totalCentavos: 899, parcelasCentavos: [300, 300, 299] });
  assert.deepEqual(readdirSync(dir), ['entrada.json']);
  assert.equal(readFileSync(join(dir, 'entrada.json'), 'utf8'), original);
});

test('rejects invalid input and extra arguments in JSON summary mode', () => {
  const dir = mkdtempSync(join(tmpdir(), 'proposal-summary-'));
  writeFileSync(join(dir, 'entrada.json'), '{}');
  const invalid = run(['--resumo-json', 'entrada.json'], dir);
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /proposal id/u);
  assert.equal(invalid.stdout, '');
  for (const args of [['--resumo-json'], ['--resumo-json', fixture, 'saida.json']]) {
    const result = run(args, dir);
    assert.equal(result.status, 2);
    assert.match(result.stdout, /--resumo-json/);
  }
  assert.deepEqual(readdirSync(dir), ['entrada.json']);
});

test('reports proposal validity on an explicit calendar date without disclosing the proposal', () => {
  const dir = mkdtempSync(join(tmpdir(), 'proposal-validity-'));
  const input = JSON.parse(readFileSync(fixture, 'utf8'));
  Object.assign(input, { issuedOn: '2028-02-28', validDays: 1 });
  const original = JSON.stringify(input);
  writeFileSync(join(dir, 'entrada.json'), original);
  for (const [dataConsulta, situacao] of [
    ['2028-02-27', 'nao-emitida'],
    ['2028-02-28', 'valida'],
    ['2028-02-29', 'valida'],
    ['2028-03-01', 'vencida'],
  ]) {
    const result = run(['--validade', dataConsulta, 'entrada.json'], dir);
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.equal(result.stderr, '');
    assert.deepEqual(JSON.parse(result.stdout), {
      dataConsulta, emissao: '2028-02-28', vencimento: '2028-02-29', situacao,
    });
  }
  assert.equal(readFileSync(join(dir, 'entrada.json'), 'utf8'), original);
  assert.deepEqual(readdirSync(dir), ['entrada.json']);
});

test('validity command rejects impossible dates, invalid proposals and wrong arity', () => {
  const dir = mkdtempSync(join(tmpdir(), 'proposal-validity-'));
  writeFileSync(join(dir, 'invalida.json'), '{}');
  for (const args of [['--validade'], ['--validade', '2028-02-29'], ['--validade', '2028-02-29', fixture, 'saida.json']]) {
    const result = run(args, dir);
    assert.equal(result.status, 2);
    assert.match(result.stdout, /--validade/);
  }
  const badDate = run(['--validade', '2027-02-29', fixture], dir);
  assert.equal(badDate.status, 1);
  assert.equal(badDate.stdout, '');
  assert.match(badDate.stderr, /invalid calendar date/);
  const badInput = run(['--validade', '2028-02-29', 'invalida.json'], dir);
  assert.equal(badInput.status, 1);
  assert.equal(badInput.stdout, '');
  assert.match(badInput.stderr, /proposal id/);
  assert.deepEqual(readdirSync(dir), ['invalida.json']);
});

test('Markdown and JSON agree to the cent near the proposal limit', () => {
  const dir = mkdtempSync(join(tmpdir(), 'proposal-centavos-'));
  const input = JSON.parse(readFileSync(fixture, 'utf8'));
  input.lines = [{ description: 'Serviço fictício', hours: 1000, hourlyRate: 999999.99, expenses: 9.99 }];
  input.discountPct = 0;
  input.contingencyPct = 0;
  writeFileSync(join(dir, 'entrada.json'), JSON.stringify(input));

  const json = run(['--resumo-json', 'entrada.json'], dir);
  assert.equal(json.status, 0, json.stderr);
  assert.equal(JSON.parse(json.stdout).totalCentavos, 99_999_999_999);

  const markdown = run(['entrada.json'], dir);
  assert.equal(markdown.status, 0, markdown.stderr);
  assert.match(markdown.stdout, /\| \*\*Total\*\* \| \*\*R\$\s+999\.999\.999,99\*\* \|/u);
});

test('exports the actual weighted payment stages without client or stage text', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'proposal-stages-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const input = JSON.parse(readFileSync(fixture, 'utf8'));
  Object.assign(input, {
    lines: [{ description: 'Serviço fictício', hours: 1, hourlyRate: 100.01 }],
    discountPct: 0, contingencyPct: 0,
    paymentStages: [
      { title: 'Condição interna', percentage: 20.25 },
      { title: 'Entrega fictícia', percentage: 79.75 },
    ],
  });
  const original = JSON.stringify(input);
  writeFileSync(join(dir, 'entrada.json'), original);
  const result = run(['--etapas-json', 'entrada.json'], dir);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  assert.deepEqual(JSON.parse(result.stdout), {
    totalCentavos: 10001,
    etapas: [
      { ordem: 1, percentual: 20.25, valorCentavos: 2025 },
      { ordem: 2, percentual: 79.75, valorCentavos: 7976 },
    ],
  });
  assert.deepEqual(readdirSync(dir), ['entrada.json']);
  assert.equal(readFileSync(join(dir, 'entrada.json'), 'utf8'), original);

  delete input.paymentStages;
  writeFileSync(join(dir, 'entrada.json'), JSON.stringify(input));
  const defaults = run(['--etapas-json', 'entrada.json'], dir);
  assert.equal(defaults.status, 0, defaults.stderr);
  assert.deepEqual(JSON.parse(defaults.stdout).etapas, [
    { ordem: 1, percentual: 50, valorCentavos: 5001 },
    { ordem: 2, percentual: 50, valorCentavos: 5000 },
  ]);
});

test('refuses invalid payment plans and extra arguments in stages mode', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'proposal-stages-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const input = JSON.parse(readFileSync(fixture, 'utf8'));
  input.paymentStages = [{ title: 'Fictícia', percentage: 99 }];
  writeFileSync(join(dir, 'entrada.json'), JSON.stringify(input));
  const result = run(['--etapas-json', 'entrada.json'], dir);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /percentages must add up to 100/u);
  for (const args of [['--etapas-json'], ['--etapas-json', fixture, 'saida.json']]) {
    const usage = run(args, dir);
    assert.equal(usage.status, 2);
    assert.match(usage.stdout, /--etapas-json/u);
  }
  assert.deepEqual(readdirSync(dir), ['entrada.json']);
});

test('rejects lone Unicode surrogates escaped in otherwise valid JSON', () => {
  const dir = mkdtempSync(join(tmpdir(), 'proposal-unicode-'));
  const source = join(dir, 'entrada.json');
  try {
    const original = JSON.parse(readFileSync(fixture, 'utf8'));
    const invalid = [
      { ...original, client: 'Cliente fictício \uD83D' },
      { ...original, notes: '\uDC00 observação' },
      { ...original, lines: [{ ...original.lines[0], description: 'Etapa \uD83D' }] },
      { ...original, paymentStages: [{ title: 'Entrega \uDC00', percentage: 100 }] },
    ];
    for (const proposal of invalid) {
      const json = JSON.stringify(proposal);
      writeFileSync(source, json);
      for (const args of [['--check', source], [source, 'saida.md']]) {
        const result = run(args, dir);
        assert.equal(result.status, 1);
        assert.equal(result.stdout, '');
        assert.match(result.stderr, /incomplete Unicode/u);
      }
      assert.deepEqual(readdirSync(dir), ['entrada.json']);
      assert.equal(readFileSync(source, 'utf8'), json);
    }
    writeFileSync(source, JSON.stringify({ ...original, client: 'Cliente fictício 🚀', notes: 'Revisão 📋' }));
    const generated = run([source, 'saida.md'], dir);
    assert.equal(generated.status, 0, generated.stderr);
    assert.match(readFileSync(join(dir, 'saida.md'), 'utf8'), /Cliente fictício 🚀[\s\S]*Revisão 📋/u);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('reads piped proposals with the same output and byte limit as files', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'proposal-stdin-'));
  const original = readFileSync(fixture);
  const pipe = (args, input) => spawnSync(process.execPath, [cli, ...args],
    { cwd, input, encoding: 'utf8', timeout: 5000 });
  try {
    for (const command of [[], ['--check'], ['--resumo-json'], ['--validade', '2026-12-01']]) {
      const expected = run([...command, fixture], cwd);
      const received = pipe([...command, '-'], original);
      assert.equal(expected.status, 0, expected.stderr);
      assert.equal(received.status, 0, received.stderr);
      assert.equal(received.stdout, expected.stdout);
    }
    const exact = Buffer.concat([original, Buffer.alloc(256_000 - original.length, 32)]);
    assert.equal(pipe(['--check', '-'], exact).status, 0);
    const tooLarge = pipe(['--check', '-'], Buffer.concat([exact, Buffer.from(' ')]));
    assert.equal(tooLarge.status, 1, tooLarge.stderr);
    assert.equal(tooLarge.stdout, '');
    assert.match(tooLarge.stderr, /256 KB/u);
    const brokenUtf8 = pipe(['-', 'saida.md'], Buffer.from([0xff]));
    assert.equal(brokenUtf8.status, 1);
    assert.match(brokenUtf8.stderr, /UTF-8 válido/u);
    assert.deepEqual(readdirSync(cwd), []);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test('rejects an unknown option even if it matches an existing proposal filename', () => {
  const dir = mkdtempSync(join(tmpdir(), 'proposal-unknown-option-'));
  try {
    writeFileSync(join(dir, '--resumo-jsno'), readFileSync(fixture));
    const typo = run(['--resumo-jsno', 'saida.md'], dir);
    assert.equal(typo.status, 2);
    assert.equal(typo.stdout, '');
    assert.match(typo.stderr, /Opção desconhecida/u);
    assert.deepEqual(readdirSync(dir), ['--resumo-jsno']);
    const explicit = run(['./--resumo-jsno', 'saida.md'], dir);
    assert.equal(explicit.status, 0, explicit.stderr);
    assert.match(readFileSync(join(dir, 'saida.md'), 'utf8'), /Proposta de Serviços/u);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('refuses explicit null expenses without generating a proposal', () => {
  const proposal = JSON.parse(readFileSync(fixture, 'utf8'));
  proposal.lines[0].expenses = null;
  const result = spawnSync(process.execPath, [cli, '--resumo-json', '-'], {
    input: JSON.stringify(proposal), encoding: 'utf8', timeout: 10_000,
  });
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /invalid hours, hourly rate or expenses/u);
});

test('rejects invisible controls before exporting and preserves input on error', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'proposal-controls-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const original = JSON.parse(readFileSync(fixture, 'utf8'));
  const input = join(dir, 'entrada.json');
  for (const invalid of [
    { ...original, client: 'Empresa fictícia\u202e123' },
    { ...original, project: 'Projeto fictício\u009b' },
    { ...original, paymentStages: [{ title: 'Entrega\u200e', percentage: 100 }] },
    { ...original, notes: 'Observação\u2028Invisível' },
  ]) {
    const bytes = JSON.stringify(invalid);
    writeFileSync(input, bytes);
    const result = run([input, 'saida.md'], dir);
    assert.equal(result.status, 1, result.stderr);
    assert.equal(result.stdout, '');
    assert.doesNotMatch(result.stderr, /fictícia|fictício|Invisível/u);
    assert.deepEqual(readdirSync(dir), ['entrada.json']);
    assert.equal(readFileSync(input, 'utf8'), bytes);
  }
  const valid = { ...original, notes: '# Total fictício' };
  writeFileSync(input, JSON.stringify(valid));
  const result = run([input, 'saida.md'], dir);
  assert.equal(result.status, 0, result.stderr);
  assert.match(readFileSync(join(dir, 'saida.md'), 'utf8'), /## Observações\n\n\\# Total fictício/u);
});
