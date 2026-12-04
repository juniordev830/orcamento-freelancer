#!/usr/bin/env node
import { readFile, stat, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createProposal } from '../dist/proposal.js';
import { proposalMarkdown } from '../dist/formatter.js';

const HELP = [
  'Gerador de orçamento — Node.js / TypeScript:',
  '  npm run build',
  '  node cli/proposal.mjs CAMINHO-DA-PROPOSTA.json [SAIDA.md]',
  '  node cli/proposal.mjs --check CAMINHO-DA-PROPOSTA.json',
  '',
  'Sem SAIDA.md, o resultado vai para a saída padrão.',
  'Arquivos de saída existentes nunca são sobrescritos.',
  '--check valida o JSON e os valores sem gerar Markdown.',
].join('\n');

async function readProposal(sourceFile) {
  const info = await stat(sourceFile);
  if (!info.isFile() || info.size > 256_000) {
    throw new RangeError('arquivo de entrada inválido ou maior que 256 KB');
  }

  let input;
  try {
    const text = await readFile(sourceFile, 'utf8');
    input = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new SyntaxError('a proposta precisa ser um JSON válido');
    }
    throw error;
  }

  return createProposal(input);
}

export async function generate(sourceFile, destinationFile) {
  const proposal = await readProposal(sourceFile);
  const markdown = proposalMarkdown(proposal);
  if (destinationFile) {
    // wx avoids overwriting an existing proposal by accident.
    await writeFile(destinationFile, markdown, {
      encoding: 'utf8',
      flag: 'wx',
      mode: 0o600,
    });
  } else {
    process.stdout.write(markdown);
  }
  return { id: proposal.id, totalCents: proposal.totalCents };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const checkOnly = args[0] === '--check';
  if (args.length < 1 || args.length > 2 || args[0] === '--help' ||
      (checkOnly && args.length !== 2)) {
    console.log(HELP);
    if (args[0] !== '--help') process.exitCode = 2;
  } else {
    const command = checkOnly
      ? readProposal(args[1]).then(() => console.log('Proposta válida.'))
      : generate(args[0], args[1]);
    command.catch((error) => {
      console.error('Erro: ' + error.message);
      process.exitCode = 1;
    });
  }
}
