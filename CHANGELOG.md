# Histórico de versões

## 0.1.1

- Rejeita caracteres de controle Unicode e controles explícitos de direção
  também nos nomes de cliente, projeto, itens e etapas; preserva texto RTL comum,
  acentos e emojis válidos.
- Trata observações como texto, impedindo que marcadores de lista, títulos,
  separadores ou tachado criem estruturas Markdown imprevistas.
- Usa diretamente o total em centavos da calculadora na montagem da proposta,
  sem conversão intermediária para reais; avisa no Markdown quando taxas ou despesas exibidas foram arredondadas antes da apresentação.
- Verifica o pacote local reproduzível e a execução da CLI extraída, sem
  dependências de execução.

## 0.1.0

- Calculadora e CLI local para propostas Markdown, validade, resumos e etapas.
