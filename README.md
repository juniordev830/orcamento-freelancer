# Orçamento Freelancer

**Navegação** · [Funcionalidades nesta branch](#funcionalidades-nesta-branch) · [Instalar e testar](#instalar-e-testar) · [Gerar uma proposta](#gerar-uma-proposta) · [Código e estudo](docs/ENGENHARIA_REVERSA.md)

Ferramenta local em **TypeScript e Node.js 20+** para gerar propostas de serviços com itens, descontos, reserva financeira, parcelas e prazo de validade.

## Funcionalidades nesta branch

- Calcula preços por horas, taxa/hora e despesas por item.
- Gera uma proposta com identificação, cliente, projeto, data de emissão e vencimento.
- Valida nomes, datas, valores, limites e porcentagens de até duas casas decimais.
- Aplica desconto e reserva de contingência configuráveis. A reserva **não** é um tributo.
- Divide o total em até 10 etapas de pagamento, com alocação exata dos centavos.
- Exporta a proposta em **Markdown**, com caracteres especiais escapados.
- Inclui testes automatizados e uma CLI que evita sobrescrever propostas existentes.

Na calculadora `calculateBudget`, o desconto é aplicado ao subtotal de horas e despesas. O arredondamento para centavos ocorre uma vez, no total final, com meio centavo arredondado para cima. Para integrar a calculadora a outro sistema sem converter de reais, use `calculateBudgetCents(linhas, desconto)`: devolve um inteiro exato ou rejeita totais acima do limite seguro de inteiros do JavaScript.

<!-- mapa-arquitetura: referencia-2026-12-17 -->
## Mapa da arquitetura

```mermaid
flowchart TD
    subgraph MAPA["Fluxo do projeto"]
        subgraph Entrada["Entrada e saída"]
            CLI("Linha de comando<br/>proposal.mjs")
        end
        subgraph Dominio["Domínio da proposta"]
            P("Validação da proposta<br/>proposal.ts")
            C("Cálculo monetário<br/>calculator.ts")
        end
        subgraph Apresentacao["Apresentação"]
            M("Formatação Markdown<br/>formatter.ts")
        end
        CLI -->|"valida e monta"| P
        P -->|"calcula itens e total"| C
        CLI -->|"confere parcelas"| C
        CLI -->|"formata na exportação"| M
        M -->|"converte valores"| C
    end
    classDef blue fill:#f0f4ff,stroke:#5975a2,color:#17243b
    classDef green fill:#effbf4,stroke:#537b66,color:#17243b
    classDef peach fill:#fff6eb,stroke:#95664c,color:#17243b
    class CLI blue
    class P,C green
    class M peach
    style Entrada fill:#dce7fa,stroke:#5975a2,color:#17243b,rx:12px,ry:12px
    style Dominio fill:#dceee5,stroke:#537b66,color:#17243b,rx:12px,ry:12px
    style Apresentacao fill:#f5e6d9,stroke:#95664c,color:#17243b,rx:12px,ry:12px
    style MAPA fill:#e4e8fb,stroke:#9b8cba,color:#232642
```

- **Entrada e saída:** a [CLI](cli/proposal.mjs) lê JSON de arquivo ou da entrada padrão. No modo `--check`, valida sem gerar Markdown; na exportação, escreve no terminal ou cria um arquivo novo.
- **Domínio:** [proposal.ts](src/proposal.ts) valida e monta a proposta; [calculator.ts](src/calculator.ts) centraliza o cálculo monetário e das parcelas.
- **Apresentação:** [formatter.ts](src/formatter.ts) transforma a proposta em Markdown e reutiliza a conversão monetária da calculadora. Não é responsável por gravar arquivos.

## Instalar e testar

```bash
npm ci
npm test
npm run build
node --test test/cli.test.mjs
```

## Gerar uma proposta

Com o JSON de exemplo (contém apenas informações fictícias):

```bash
npm run demo
npm run build
node cli/proposal.mjs examples/proposta-exemplo.json
node cli/proposal.mjs examples/proposta-exemplo.json minha-proposta.md
node cli/proposal.mjs --check examples/proposta-exemplo.json
```
O arquivo de entrada precisa ser JSON em UTF-8 (com ou sem BOM), com até 256.000 bytes.
Use `-` no lugar do caminho para ler o JSON da entrada padrão, por exemplo:
`cat examples/proposta-exemplo.json | node cli/proposal.mjs --check -`.
O mesmo limite e as mesmas validações valem para o arquivo e a entrada padrão.
Para abrir um arquivo literalmente chamado `-`, informe `./-`.
Se o nome do arquivo começar com `--`, use um caminho como `./--proposta.json` para não confundi-lo com uma opção.
Textos com caracteres Unicode incompletos são recusados, inclusive quando escritos como escapes JSON. Acentos e emojis válidos são preservados no Markdown.

Use `--check` para validar a proposta, inclusive os valores e as etapas de pagamento, sem imprimir ou gravar o Markdown.

Sem um arquivo de saída, o conteúdo Markdown é exibido no terminal. Quando um nome de saída é fornecido, a CLI cria um arquivo novo e **não sobrescreve** um arquivo existente.

Para criar sua própria proposta, copie o JSON de exemplo para um arquivo privado, ajuste os valores e execute a CLI passando esse caminho. Evite versionar dados verdadeiros de clientes.

## Regras financeiras

- Valor de cada item: horas × valor/hora + despesas, com arredondamento para centavos. Omita `expenses` quando não houver despesa ou use `0`; se fornecido, o valor deve ser numérico (`null` não é aceito).
- Na API `createProposal`, os itens retornados contêm somente descrição, horas, valor/hora, despesas (se informadas) e total calculado em centavos. Campos extras, como anotações internas inseridas pelo sistema de origem, não são repassados ao serializar a proposta.
- Subtotal: soma dos itens arredondados.
- Desconto: percentual sobre o subtotal.
- Contingência: percentual sobre o subtotal depois do desconto.
- Etapas de pagamento: os percentuais devem somar exatamente **100%**.
- A divisão utiliza o método dos maiores restos com **aritmética inteira exata**, sem arredondamentos intermediários de ponto flutuante, para que a soma das parcelas seja exatamente igual ao total, inclusive em valores altos. Em empates, vence a etapa cadastrada primeiro.
- O prazo informado é em dias corridos, de 1 a 365 dias. Datas usam o formato AAAA-MM-DD.

**Atenção:** isso não calcula impostos brasileiros, não emite notas fiscais e não substitui contrato ou aconselhamento contábil. A implementação atual **não exporta PDF**; o Markdown gerado pode ser convertido posteriormente em ferramentas apropriadas.

## Estrutura

- `src/calculator.ts`: função inicial de cálculo (API preservada).
- `src/proposal.ts`: validação, orçamento detalhado, validade e rateio das parcelas.
- `src/formatter.ts`: valores em reais e formatação Markdown.
- `cli/proposal.mjs`: ferramenta de linha de comando.
- `examples/proposta-exemplo.json`: exemplo com dados fictícios.
- `test/*.test.ts`: testes para regras financeiras, validações, vencimento e saída.

## Privacidade

Execute localmente e mantenha contratos, valores de clientes e dados confidenciais fora do GitHub público. O gerador não transmite informações para serviços externos.

## Licença

Ainda não definida.

## Documentação para manutenção

O [guia de validação](docs/GUIA_DE_VALIDACAO.md) contém testes de regressão, pontos críticos e critérios para revisar a próxima alteração.
A função utilitária `roundMoneyToCents` recusa valores cuja conversão para centavos ultrapasse a precisão inteira exata do JavaScript; a calculadora básica também valida a estrutura da lista e dos itens antes de iniciar operações monetárias.
Descrições da calculadora básica aceitam até 160 caracteres não vazios e rejeitam controles como tabulação e quebra de linha; o mesmo limite já é aplicado às descrições de itens de propostas completas.

## Código e roteiro de estudo

Como preservaria a soma das parcelas quando o total em centavos não é divisível pela quantidade? O [guia de engenharia reversa](docs/ENGENHARIA_REVERSA.md) reúne o mapa dos módulos e uma pergunta técnica baseada no projeto.

Mantido por [João Junior](https://github.com/juniordev830).

## Parcelamento sem juros

A função `calculateInstallments(total, count)`, em [src/calculator.ts](src/calculator.ts), arredonda o total uma vez e devolve entre 1 e 120 parcelas em centavos inteiros. Por exemplo, R$ 100 em três parcelas produz `[3334, 3333, 3333]`: os centavos restantes vão para as primeiras parcelas. Se houver menos centavos que parcelas, algumas serão zero. A função não altera o formato das propostas nem a CLI.

## Simular parcelas no terminal

Use `node cli/proposal.mjs --parcelas 3 examples/proposta-exemplo.json`
para ver o total e as parcelas em centavos. A simulação não altera o JSON,
não grava Markdown e não muda as etapas de pagamento da proposta. Veja a
[especificação](docs/specs/simulacao-parcelas-cli.md).

## Consultar o resumo em JSON

Use `node cli/proposal.mjs --resumo-json examples/proposta-exemplo.json` para
obter o subtotal, o desconto, a reserva e o total em centavos inteiros.
O comando valida a proposta, imprime apenas esses quatro valores na saída
padrão e não grava arquivos nem inclui nomes de clientes ou observações.

## Consultar a validade de uma proposta

Use `node cli/proposal.mjs --validade 2026-12-01 examples/proposta-exemplo.json`
para consultar a situação em uma data explícita (AAAA-MM-DD). A saída JSON
inclui somente a data consultada, a emissão, o vencimento e a situação:
`nao-emitida` antes da emissão, `valida` da emissão ao vencimento (inclusive)
ou `vencida` depois. Todas as situações retornam código de saída 0; dados
inválidos são tratados como erro. O comando não inclui informações do cliente
e não grava arquivos.

## Conferir o rateio das etapas de pagamento

Use `node cli/proposal.mjs --etapas-json examples/proposta-exemplo.json` para
consultar o total e as etapas da proposta na ordem original. Cada etapa mostra
sua posição, o percentual de pagamento e o valor em centavos inteiros; a soma
dos valores corresponde exatamente ao total.

Ao contrário de `--parcelas`, este comando usa os percentuais da proposta,
não uma divisão em partes iguais. A saída vai para o terminal, sem gravar
arquivos nem incluir cliente, título de etapa ou observações.
