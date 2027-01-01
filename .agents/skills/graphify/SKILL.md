---
name: graphify
description: "Use o índice Graphify para localizar símbolos, relações e testes do projeto. Consulte trechos curtos dos fontes para confirmar o comportamento."
---

# Graphify

## Perguntas sobre o projeto

Na raiz, use `python3 -IB tools/consultar-grafo.py COMANDO ALVO`. O comando lê
`graphify-out/graph.json` em memória. **Escolha uma operação** conforme a pergunta.

| Informação necessária | Comando e argumentos |
| --- | --- |
| Definição | `def NOME` |
| Chamadores diretos | `callers NOME` |
| Funções chamadas | `callees NOME` |
| Cadeia de chamadas | `chain ORIGEM DESTINO` |
| Importadores ou testes | `importers ARQUIVO` ou `tests NOME` |
| Símbolos de um arquivo | `outline ARQUIVO` |
| Nome desconhecido | `find "termo outro"` |
| Trecho a partir de uma linha | `read ARQUIVO:LINHA --limit 20` |

- Prefira o símbolo exato. Para homônimos use `Arquivo.js:Nome` ou `Classe.metodo`.
  Se a pergunta estiver em português, tente poucos termos do código em inglês
  com `find`. Selecione entre os cinco candidatos exibidos.
- Para localizar um símbolo, a definição com arquivo e linha costuma bastar.
  Para explicar comportamento, abra só o trecho indicado. Confirme chamadas
  dinâmicas, ambiguidades e inferências nos fontes antes de afirmá-las.
- Agrupe leituras curtas e independentes quando já souber os destinos. Evite
  inventários iniciais, arquivos completos e revalidações sem uma dúvida concreta.
  Em JSON grande, selecione só os campos envolvidos.
- `callers` já confere chamadas literais com `rg`. Linhas marcadas `[texto, verificar]`
  são pistas. Evite repetir a busca. Use `rg -n -m 5 -M 180` em um caminho
  específico para configurações, eventos, símbolos ausentes ou índice desatualizado.
- Por padrão são dez itens, um salto e 200 caracteres por linha. Para uma lacuna
  concreta, use `--offset N`, `--limit N` ou `--width N`. Para listar tudo, percorra
  as páginas necessárias. Nunca trate um corte como lista completa.
- **Pare ao reunir evidência suficiente.** Cite arquivo e linha. Evite releituras,
  varreduras do repositório, saídas brutas de `graphify callers` e a leitura de
  JSON, relatórios, vocabulários ou arquivos gerados inteiros.
- Leitura não grava estado. Pule detecção, atualização, reflexão, histórico e
  persistência. Não carregue outras referências para consultas simples.

## Somente quando necessário

- Para uma questão transversal sem resposta pelas operações acima ou pedido
  explícito de `query`, `path` ou `explain`, consulte [buscas avançadas](references/query.md).
- Para `/graphify . --update` após mudanças no código ou `--cluster-only`,
  consulte [atualização](references/update.md). Se faltar o índice, siga
  [construção](references/construcao.md), também para um caminho ou URL explícito.
- Para `--help` ou `-h`, mostre [uso](references/uso.md) e encerre.
  Abra apenas a referência solicitada para [exportar](references/exports.md),
  [adicionar ou monitorar](references/add-watch.md), [hooks](references/hooks.md)
  ou [salvar aprendizados](references/memoria.md).
