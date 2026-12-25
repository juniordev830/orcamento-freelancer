# Engenharia reversa e estudo — Orçamento Freelancer

## Objetivo e fluxo

Cálculo e geração de propostas comerciais locais. O núcleo converte itens, valores e percentuais em totais e parcelas. A CLI usa o formatador para gerar a apresentação, sem misturar o cálculo com Markdown.

**Tecnologias identificadas** · TypeScript, JavaScript, Node.js.

**Revisão de referência** · versão 0.1.1.

## Mapa do código

| Caminho | Papel de leitura | Símbolos selecionados |
| --- | --- | --- |
| [cli/proposal.mjs](../cli/proposal.mjs) | Implementação | `generate` |
| [src/calculator.ts](../src/calculator.ts) | Implementação | `BudgetLine`, `Decimal`, `toDecimal`, `add`, `multiply`, `roundToCents`, `roundMoneyToCents`, `calculateBudget` |
| [src/formatter.ts](../src/formatter.ts) | Implementação | `moneyBRL`, `markdownText`, `proposalMarkdown` |
| [src/proposal.ts](../src/proposal.ts) | Implementação | `PaymentStageInput`, `ProposalInput`, `ProposalItem`, `PaymentStage`, `Proposal`, `calendarDay`, `percentageToBasisPoints`, `requireName`, `createProposal` |
| [src/text.ts](../src/text.ts) | Validação de texto | `hasIncompleteUnicode`, `hasUnsafeControls` |

## Configuração e referências

Ambiente e dependências: [package.json](../package.json).

Referências existentes: [docs/GUIA_DE_VALIDACAO.md](GUIA_DE_VALIDACAO.md).

## Roteiro de estudo e desenvolvimento

1. Comece pelo fluxo descrito acima e localize seus pontos de entrada no mapa. Acompanhe uma entrada válida até a transformação ou a resposta.
2. Abra um teste relacionado ao fluxo e descreva qual regra ele protege. Compare o tratamento esperado para entradas válidas, inválidas e nos limites.
3. Ao adicionar uma regra, determine qual módulo controla o dado e cubra o caso nesse nível. Em seguida, confira o efeito no comando, na API ou na interface de entrada.

**Pergunta de entrevista**

Como preservaria a soma das parcelas quando o total em centavos não é divisível pela quantidade?

## Testes versionados

Arquivos para começar a leitura dos cenários de teste: [test/calculator.test.ts](../test/calculator.test.ts), [test/formatter.test.ts](../test/formatter.test.ts), [test/precision.test.ts](../test/precision.test.ts), [test/proposal.test.ts](../test/proposal.test.ts).

Os comandos e versões de runtime usados no CI ficam em [.github/workflows/ci.yml](../.github/workflows/ci.yml).

[Voltar ao README](../README.md).
