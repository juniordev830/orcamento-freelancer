import { roundMoneyToCents } from './calculator.js';
import { hasIncompleteUnicode, hasUnsafeControls } from './text.js';
import type { Proposal } from './proposal.js';

const currency = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
});

const escapedEntities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
};

export function moneyBRL(cents: number): string {
  if (!Number.isSafeInteger(cents) || cents < 0) {
    throw new RangeError('monetary amount must be a non-negative integer');
  }
  // Keep the cent digits exact even when reais cannot represent them as a float.
  const amount = BigInt(cents);
  const centDigits = (amount % 100n).toString().padStart(2, '0');
  return currency.formatToParts(amount / 100n)
    .map((part) => part.type === 'fraction' ? centDigits : part.value)
    .join('');
}

export function markdownText(value: string): string {
  if (typeof value !== 'string') throw new TypeError('Markdown text must be a string');
  if (hasIncompleteUnicode(value) || hasUnsafeControls(value, true)) {
    throw new RangeError('Markdown text contains unsafe characters');
  }
  // Escape HTML and Markdown special characters in untrusted text fields.
  const escaped = value
    .replace(/[&<>]/g, (ch) => escapedEntities[ch])
    .replace(/[\r\n\t]+/g, ' ')
    .trimStart()
    .replace(/[\\|*_!~[\]]/g, '\\$&')
    // The notes field occupies a whole line: stop headings, list markers,
    // horizontal rules and indentation from creating new Markdown blocks.
    .replace(/^[#=+-]/, '\\$&')
    .replace(/^(\d{1,9})([.)])(?=\s|$)/, '$1\\$2');
  return escaped.replace(
    new RegExp(String.fromCharCode(96), 'g'),
    String.fromCharCode(92, 96),
  );
}

export function proposalMarkdown(proposal: Proposal): string {
  const lines: string[] = [
    '# Proposta de Serviços — ' + markdownText(proposal.id),
    '',
    '**Cliente:** ' + markdownText(proposal.client),
    '**Projeto:** ' + markdownText(proposal.project),
    '**Emissão:** ' + proposal.issuedOn,
    '**Válida até:** ' + proposal.expiresOn,
    '',
    '## Itens do orçamento',
    '',
    '| Serviço | Horas | Valor/hora | Despesas | Total |',
    '| --- | ---: | ---: | ---: | ---: |',
  ];

  for (const item of proposal.items) {
    lines.push([
      '| ' + markdownText(item.description),
      String(item.hours),
      moneyBRL(roundMoneyToCents(item.hourlyRate)),
      moneyBRL(roundMoneyToCents(item.expenses ?? 0)),
      moneyBRL(item.totalCents) + ' |',
    ].join(' | '));
  }

  if (proposal.items.some((item) =>
    roundMoneyToCents(item.hourlyRate) / 100 !== item.hourlyRate ||
    roundMoneyToCents(item.expenses ?? 0) / 100 !== (item.expenses ?? 0),
  )) {
    lines.push('', 'Taxas e despesas são exibidas arredondadas; o total de cada item usa os valores originais antes do arredondamento.');
  }

  lines.push(
    '',
    '## Resumo financeiro',
    '',
    '| Categoria | Valor |',
    '| --- | ---: |',
    '| Subtotal | ' + moneyBRL(proposal.subtotalCents) + ' |',
    '| Desconto (' + proposal.discountPct + '%) | ' + moneyBRL(proposal.discountCents) + ' |',
    '| Reserva (' + proposal.contingencyPct + '%) | ' + moneyBRL(proposal.contingencyCents) + ' |',
    '| **Total** | **' + moneyBRL(proposal.totalCents) + '** |',
    '',
    '## Etapas de pagamento',
    '',
    '| Etapa | Percentual | Valor |',
    '| --- | ---: | ---: |',
  );

  for (const stage of proposal.stages) {
    lines.push(
      '| ' + markdownText(stage.title) + ' | ' + stage.percentage + '% | ' +
      moneyBRL(stage.amountCents) + ' |',
    );
  }

  if (proposal.notes.trim()) {
    lines.push('', '## Observações', '', markdownText(proposal.notes));
  }
  lines.push(
    '',
    '---',
    '',
    'Documento gerado localmente a partir de dados fornecidos pelo usuário.',
    'Não constitui nota fiscal, contrato assinado ou cálculo de tributos legais.',
    '',
  );
  return lines.join('\n');
}
