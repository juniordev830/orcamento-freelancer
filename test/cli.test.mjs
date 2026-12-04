import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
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
