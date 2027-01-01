# Consultar o Graphify

[Índice da documentação](../README.md) · [Skill do projeto](../../.agents/skills/graphify/SKILL.md)

O [leitor local](../../tools/consultar-grafo.py) usa o grafo como índice. O terminal imprime localizações curtas e, quando solicitado, linhas do arquivo original. O jogo continua independente do Python.

## Uso

Na raiz, use Python 3.10 ou mais recente, Graphify e ripgrep (`rg`). A versão verificada do pacote `graphifyy` foi a 0.9.136. O leitor usa o pacote no ambiente do Python ou no ambiente isolado do executável `graphify` instalado com uv ou pipx.

Escolha a consulta que responde à pergunta. Para localizar a fórmula de temperatura efetiva de uma estrela, por exemplo, comece pelo símbolo ou procure candidatos se o nome for desconhecido.

```bash
python3 -IB tools/consultar-grafo.py find "star stellar"
python3 -IB tools/consultar-grafo.py def stellarValues
```

Use a localização retornada para ler somente a fórmula e as linhas necessárias para entender as unidades.

```bash
python3 -IB tools/consultar-grafo.py read src/domain/stars/model.js:29 --limit 10
```

A [lista de operações](../../.agents/skills/graphify/SKILL.md) inclui chamadas, importações, testes e caminhos. As [buscas avançadas](../../.agents/skills/graphify/references/query.md) ficam reservadas para dúvidas que exigem explorar relações entre módulos.

## Limites e interpretação

- O padrão é de cinco candidatos em `find`, vinte linhas em `read` e dez resultados nas demais consultas. Use `--offset` para continuar a partir do ponto indicado. A reticência final marca uma linha abreviada. Use `--width` para ampliar os 200 caracteres iniciais.
- `callers` e `tests` combinam o grafo com uma busca literal restrita. As linhas marcadas com `[texto, verificar]` podem incluir homônimos ou comentários. Confira os fontes antes de concluir que são chamadas. A ausência de uma aresta não descarta eventos, aliases ou chamadas dinâmicas.
- `--depth` começa em um salto. Em `callers`, a verificação textual cobre o alvo inicial. Os níveis seguintes usam as relações do grafo. `query` e `explain` usam um orçamento inicial de 500 tokens estimados. O leitor também pagina a resposta quando o Graphify ultrapassa o orçamento ao incluir arestas. A aproximação de três caracteres por token não mede o custo da sessão.
- Se `rg` falhar, o leitor avisa que a cobertura ficou restrita ao índice. Para nomes ambíguos, use `arquivo:Nome` ou `Classe.metodo`. Para dados e documentação fora do índice, filtre os campos ou as linhas relevantes diretamente.

## Implementação e manutenção

A [configuração do corpus](../../.graphifyignore) serve tanto à indexação quanto à conferência com `rg`. Ela exclui os pacotes de `static/*.js`, o HTML gerado na raiz, dependências e cópias de distribuição. O JavaScript de `static/index.html` e os shaders em `src/` permanecem consultáveis. O leitor reconhece localizações repetidas em `also_seen` e agrupa funções aninhadas que compartilham uma linha.

A leitura usa as funções em memória do Graphify. Ela dispensa o arquivo de vocabulário, reflexão, gravação de respostas e o marcador `cache/last_query_stamp`. A CLI global continua com o comportamento de fábrica. Para atualizar o índice após mudanças, siga o [guia de atualização](../../.agents/skills/graphify/references/update.md).

Algumas funções Python de `graphify.terse` e `graphify.serve` são internas. Ao atualizar a dependência, verifique as interfaces e execute os testes da ferramenta. A opção `--tokens` é opcional e requer `tiktoken` com a tabela `o200k_base` no ambiente de medição.

```bash
python3 -IB tools/testar-consultas-graphify.py
```

Os [testes](../../tools/testar-consultas-graphify.py) comparam localizações da CLI original com as do leitor, incluindo a paginação, a cobertura de testes e a ausência de escritas. Para avaliar uma sessão inteira, use o campo `usage.input_tokens` de `turn.completed` no JSONL do Codex. A parcela `cached_input_tokens` já está incluída nesse total. Compare também a exatidão dos arquivos, funções, fórmulas e unidades citados.
