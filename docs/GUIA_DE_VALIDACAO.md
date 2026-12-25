# Roteiro de manutenção — Orçamento Freelancer

## O que o código faz

Calculadora e CLI local de propostas Markdown, com resumo e etapas em JSON, validade e parcelamento. Não inclui interface gráfica nem PDF.

## Arquivos de referência

`src/calculator.ts`, `src/proposal.ts`, `src/formatter.ts`, `src/text.ts`, `cli/proposal.mjs`, `test/`, `package.json` e `tsconfig.json`.

## Executar verificações

`npm ci`, `npm audit --audit-level=high`, `npm test`, `npm run build`, `node --test test/cli.test.mjs`, `npm run verify:package`.

Use ambiente local e dados fictícios. O CI complementa, mas não substitui a inspeção do comportamento e das entradas de fronteira.

## Testes que não podem regredir

Cobrir horas negativas, taxas inválidas, valores de desconto, custos variáveis, arredondamento monetário e orçamento de zero horas.

## Próxima melhoria útil

Separar cálculo de geração de proposta em PDF/HTML; versionar cenários de preço fictícios e regras comerciais antes de criar UI; não confundir esse plano com o funcionamento da CLI.

### Antes de abrir PR

- [ ] Teste ou exemplo reproduzível para a alteração.
- [ ] README atualizado se o comando ou escopo mudou.
- [ ] Dados privados e segredos fora do controle de versão.
- [ ] Revisão em branch, sem merge automático.

## Medição local sintética (25/12/2026)

Node.js 24.24.0, Linux, 20 aquecimentos e 200 medições de
`createProposal` + `proposalMarkdown` por tamanho, num processo, sem rede
nem I/O, desconto/reserva e três etapas; todas as parcelas conferidas.
Tempos em milissegundos, p50 e p95, não são SLA:

| Itens | p50 (ms) | p95 (ms) |
| ---: | ---: | ---: |
| 1 | 0,044 | 0,089 |
| 10 | 0,135 | 0,231 |
| 100 (limite) | 1,053 | 1,328 |

Em cada cenário foram usados dados fictícios e as mesmas regras de cálculo.
A inicialização da CLI e a escrita em disco não entram na medição.

## Dependências, privacidade e distribuição

O runtime usa apenas Node.js e JavaScript compilado. TypeScript e tsx/esbuild
são ferramentas de desenvolvimento; não entram no TGZ. O `npm audit` deve
ser executado no checkout com o lockfile. A licença autoral ainda não está
definida, portanto não publique o pacote no npm nem o redistribua
comercialmente. Use só dados fictícios nos testes e diretórios privados ao
gerar propostas reais. A CLI não transmite dados nem executa pagamentos.
