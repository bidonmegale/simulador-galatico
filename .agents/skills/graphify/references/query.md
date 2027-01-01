# Consultas avançadas

Para perguntas sem símbolo conhecido, use primeiro `find` com termos curtos do domínio. O comando pontua os rótulos localmente. Use um termo que apareceu nos resultados para delimitar a travessia. Evite expandir a pergunta pelo vocabulário inteiro.

Execute um dos comandos na raiz do projeto.

```bash
python3 -IB tools/consultar-grafo.py query "stellar energy" --depth 1 --budget 500
python3 -IB tools/consultar-grafo.py path integrate accelerationsFor
python3 -IB tools/consultar-grafo.py explain accelerationsFor
```

- `query` explora os vizinhos nos dois sentidos. A busca em largura é o padrão. Use `--dfs` para seguir uma ramificação específica ou `--depth 2` se faltar uma conexão. O orçamento de tokens é aproximado.
- `path` procura o menor caminho orientado entre dois nós, inclusive por relações de importação. Para demonstrar uma cadeia de chamadas use `chain`.
- `explain` ancora a busca em um único nó. Em caso de ambiguidade, identifique o arquivo ou o identificador correto antes de prosseguir.
- A paginação limita a saída mesmo quando a biblioteca excede o orçamento solicitado. `…` sinaliza linha abreviada. Consulte a próxima página apenas se necessário. Uma busca truncada ou sem resultado não prova ausência.
- Diferencie relações extraídas, inferidas e ambíguas. Confira os trechos que sustentam a conclusão. Para perguntas sobre implementações paralelas, busque uma característica distintiva nos fontes do subsistema.

Se o pacote Python do Graphify não estiver disponível, filtre `nodes` e `links` de `graphify-out/graph.json` em memória por rótulo ou ID. Imprima só as localizações correspondentes. Preserve `also_seen` e a direção de `_src` e `_tgt` quando presentes. Não despeje o índice no contexto.

As rotinas de leitura usam a biblioteca diretamente. A CLI de `query`, `path` e `explain` pode gravar `cache/last_query_stamp`.
