# Atualização do índice

## Código do simulador

Para `/graphify . --update` depois de alterar fontes, testes ou ferramentas, execute `graphify update .` na raiz. A atualização é incremental e usa a extração estrutural. Confira a mudança com `python3 -IB tools/consultar-grafo.py def NOME` ou `outline ARQUIVO`. Informe o resultado e eventuais avisos. Evite imprimir o relatório.

O arquivo `.graphifyignore` mantém pacotes gerados, cópias, dados e dependências fora do índice de código. Não exclua `static/index.html` nem os shaders em `src/`. Confira uma definição de cada um após a atualização.

### JavaScript embutido e GLSL

O Graphify 0.9.136 classifica HTML como documento. A atualização incremental pode reutilizar os nós existentes. Na primeira construção ou ao alterar esses trechos, verifique as localizações e complete a extração antes de publicar o índice.

- Em `static/index.html`, extraia o conteúdo dos scripts inline como JavaScript, preservando as quebras de linha externas. Mapeie os nós e as relações de volta ao caminho HTML original.
- Em `src/`, inclua as definições GLSL nos literais de shader com arquivo, linha original, rótulo `nome() [GLSL]` e relação `contains` com o arquivo. Preserve os nós JavaScript.
- Não force a gravação de um índice que perdeu nós sem entender a causa. Confira os símbolos afetados no código e no grafo.

## Outras operações

- Para `--cluster-only`, execute `graphify cluster-only .`. O comando refaz os agrupamentos e as saídas a partir do grafo existente.
- Para atualizações com extração semântica ou um corpus externo, use o [procedimento completo](atualizacao-avancada.md). As etapas numeradas estão no guia de [construção](construcao.md).
