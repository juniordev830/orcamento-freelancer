#!/usr/bin/env node
import { constants } from 'node:fs';
import { open, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { calculateInstallments } from '../dist/calculator.js';
import { createProposal, isProposalExpired } from '../dist/proposal.js';
import { proposalMarkdown } from '../dist/formatter.js';

const HELP = [
  'Gerador de orçamento — Node.js / TypeScript:',
  '  npm run build',
  '  node cli/proposal.mjs CAMINHO-DA-PROPOSTA.json [SAIDA.md]',
  '  node cli/proposal.mjs --check CAMINHO-DA-PROPOSTA.json',
  '  node cli/proposal.mjs --resumo-json CAMINHO-DA-PROPOSTA.json',
  '  node cli/proposal.mjs --etapas-json CAMINHO-DA-PROPOSTA.json',
  '  node cli/proposal.mjs --validade AAAA-MM-DD CAMINHO-DA-PROPOSTA.json',
  '  node cli/proposal.mjs --parcelas N CAMINHO-DA-PROPOSTA.json',
  '',
  'Sem SAIDA.md, o resultado vai para a saída padrão.',
  'Arquivos de saída existentes nunca são sobrescritos.',
  'Use - no lugar do caminho para ler o JSON da entrada padrão.',
  '--check valida o JSON e os valores sem gerar Markdown.',
  '--resumo-json imprime somente os totais em centavos.',
  '--etapas-json mostra o rateio das etapas da proposta em centavos, sem títulos.',
  '--validade informa a situação da proposta na data fornecida, em JSON.',
].join('\n');

const MAX_INPUT_BYTES = 256_000;

async function readStdin() {
  const buffer = Buffer.alloc(MAX_INPUT_BYTES);
  let size = 0;
  for await (const chunk of process.stdin) {
    if (chunk.length > MAX_INPUT_BYTES - size) {
      throw new RangeError('entrada padrão maior que 256 KB');
    }
    chunk.copy(buffer, size);
    size += chunk.length;
  }
  return buffer.subarray(0, size);
}

async function readProposalFile(sourceFile) {
  const file = await open(sourceFile, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
  const invalidFile = () => new RangeError('arquivo de entrada inválido ou maior que 256 KB');
  try {
    const info = await file.stat();
    if (!info.isFile() || info.size > MAX_INPUT_BYTES) throw invalidFile();

    // Limita a leitura mesmo se o arquivo crescer após a verificação inicial.
    const buffer = Buffer.alloc(MAX_INPUT_BYTES + 1);
    let size = 0;
    while (size < buffer.length) {
      const { bytesRead } = await file.read(buffer, size, buffer.length - size, size);
      if (bytesRead === 0) break;
      size += bytesRead;
    }
    if (size > MAX_INPUT_BYTES) throw invalidFile();
    return buffer.subarray(0, size);
  } finally {
    await file.close();
  }
}

async function readProposal(sourceFile) {
  const data = await (sourceFile === '-' ? readStdin() : readProposalFile(sourceFile));
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch (error) {
    if (error instanceof TypeError) throw new SyntaxError('a proposta precisa estar em UTF-8 válido');
    throw error;
  }

  let input;
  try {
    input = JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) throw new SyntaxError('a proposta precisa ser um JSON válido');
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

function reportError(error) {
  console.error('Erro: ' + error.message);
  process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const checkOnly = args[0] === '--check';
  const summaryOnly = args[0] === '--resumo-json';
  const stagesOnly = args[0] === '--etapas-json';
  const knownOption = checkOnly || summaryOnly || stagesOnly ||
    ['--parcelas', '--validade', '--help'].includes(args[0]);
  if (args[0]?.startsWith('--') && !knownOption) {
    console.error('Opção desconhecida. Use --help para consultar os comandos.');
    process.exitCode = 2;
  } else if (args[0] === '--parcelas' && args.length === 3) {
    (async () => {
      if (!/^(?:[1-9]\d{0,2})$/.test(args[1]) || Number(args[1]) > 120) {
        throw new RangeError('informe um número inteiro de 1 a 120 para as parcelas');
      }
      const proposal = await readProposal(args[2]);
      const totalCentavos = proposal.totalCents;
      // The proposal's bounded cent values round-trip through reais exactly to cents.
      const parcelasCentavos = calculateInstallments(totalCentavos / 100, Number(args[1]));
      console.log(JSON.stringify({ totalCentavos, parcelasCentavos }, null, 2));
    })().catch(reportError);
  } else if (args[0] === '--validade' && args.length === 3) {
    const [, dataConsulta, source] = args;
    readProposal(source).then((proposal) => {
      const vencida = isProposalExpired(proposal, dataConsulta);
      const situacao = vencida ? 'vencida' : dataConsulta < proposal.issuedOn ? 'nao-emitida' : 'valida';
      console.log(JSON.stringify({
        dataConsulta,
        emissao: proposal.issuedOn,
        vencimento: proposal.expiresOn,
        situacao,
      }, null, 2));
    }).catch(reportError);
  } else if (args[0] === '--parcelas' || args[0] === '--validade' ||
      args.length < 1 || args.length > 2 || args[0] === '--help' ||
      ((checkOnly || summaryOnly || stagesOnly) && args.length !== 2)) {
    console.log(HELP);
    if (args[0] !== '--help') process.exitCode = 2;
  } else {
    const command = summaryOnly
      ? readProposal(args[1]).then((proposal) => console.log(JSON.stringify({
        subtotalCentavos: proposal.subtotalCents,
        descontoCentavos: proposal.discountCents,
        reservaCentavos: proposal.contingencyCents,
        totalCentavos: proposal.totalCents,
      }, null, 2)))
      : stagesOnly
      ? readProposal(args[1]).then((proposal) => console.log(JSON.stringify({
        totalCentavos: proposal.totalCents,
        etapas: proposal.stages.map((stage, index) => ({
          ordem: index + 1,
          percentual: stage.percentage,
          valorCentavos: stage.amountCents,
        })),
      }, null, 2)))
      : checkOnly
      ? readProposal(args[1]).then(() => console.log('Proposta válida.'))
      : generate(args[0], args[1]);
    command.catch(reportError);
  }
}
