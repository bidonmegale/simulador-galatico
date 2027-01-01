# Consultas econômicas no Graphify

[Roadmap](../roadmap.md)

## Objetivo

Reduzir a entrada de contexto nas perguntas sobre o repositório, preservando a identificação dos símbolos, a direção das chamadas e a confirmação das evidências no código.

## Estado final

Em 30/12/2026, o benchmark informado registrou 674.248 tokens de entrada sem a skill e 925.872 com a versão original. A consulta de chamadores de `accelerationsFor` produziu 890.105 bytes antes de chegar ao agente. Sete linhas de arquivos gerados respondiam por 889.557 bytes. O teste de saída mede bytes separadamente do consumo da sessão.

O [guia técnico](../tecnica/consultas-graphify.md) documenta a solução. A implementação e a comparação foram concluídas. Em uma futura atualização do Graphify, a próxima verificação é repetir os testes do leitor contra a versão nova.

## Etapas

- [x] Consultar o índice local e complementar as chamadas sem carregar pacotes gerados.
- [x] Separar as instruções de navegação das rotinas de manutenção e tornar a leitura livre de gravações.
- [x] Verificar limites, ambiguidades, referências, trechos de fonte e equivalência com a busca original.
- [x] Atualizar o grafo, testar o projeto e registrar o procedimento de medição.
- [x] Repetir a pergunta do benchmark em sessões equivalentes e avaliar o consumo de entrada e a precisão.

## Critérios de conclusão

Nenhuma escrita nas leituras, nenhum resultado de pacotes gerados e todas as referências válidas recuperáveis. Meta para o benchmark completo de pelo menos 30% de redução em relação à skill original, abaixo de 674.248 tokens de entrada, com precisão preservada. A comparação exige a pergunta original, o modelo e os dados de uso das sessões.

## Verificações

- 30/12/2026 — inspeção em memória de `graphify.terse.dispatch_terse` com Graphify 0.9.136. Confirmadas cinco chamadas em `src/` e três ocorrências em `tests/` para `accelerationsFor`.

## Benchmark de 30/12/2026

Pergunta usada nas três execuções de `codex exec --json`

> Como são definidas as propriedades físicas da estrela no simulador? Identifique os arquivos, funções e fórmulas envolvidas. Não altere o código.

| Condição | Entrada total | Entrada em cache | Entrada sem cache | Saída |
| --- | ---: | ---: | ---: | ---: |
| Sem Graphify | 674.248 | 610.050 | 64.198 | 4.463 |
| Skill original | 925.872 | 837.238 | 88.634 | 5.225 |
| Skill otimizada | 344.664 | 311.877 | 32.787 | 3.981 |

Os dois primeiros resultados vieram dos registros originais `sem-graphify.jsonl` e `com-graphify.jsonl`. A nova execução usou `--sandbox read-only --ephemeral`, durou 2 min 18 s e preservou os dois registros. Os fontes em `src/` coincidiam nas três árvores. A versão otimizada usou o mesmo `graph.json` da original antes da atualização das ferramentas. A redução foi de 62,77% frente à skill original e 48,88% frente à sessão sem Graphify. Houve uma execução por condição. Os registros não controlam toda a variação de modelo, cache e estratégia de investigação.

O registro original mostra a leitura dos dois guias, do histórico, de recortes amplos e uma gravação de resposta. Não houve invocação de `callers` naquela execução. A nova execução agrupou 38 comandos em 11 chamadas de ferramenta, com 75.608 bytes de saída de comandos, frente a 290.852 bytes na original. Uma solicitação de 147 linhas foi dividida em duas e a ambiguidade de `stellarColor` foi resolvida qualificando o caminho.

A revisão da resposta confirmou o modelo em `src/domain/stars/model.js`, as relações entre temperatura, raio e luminosidade, a irradiância, a rotação de ruptura, a gravidade, as estimativas de catálogo e o modo livre do laboratório. Ela cobriu o núcleo da pergunta com menos referências periféricas. A versão original também citava persistência e radiação planetária.

## Testes e medições

- `python3 -IB tools/testar-consultas-graphify.py` verifica a navegação, a pergunta estelar, a comparação de localizações, a paginação, as ambiguidades e a ausência de gravações. O modo opcional `--tokens` mediu o texto com `o200k_base`. O guia principal passou de 13.242 para 788 tokens.
- O teste de saída recuperou as 75 localizações originais de código e testes. Comparando todas as páginas, `accelerationsFor` passou de 239.741 para 99 tokens, `totalEnergy` de 239.549 para 26, `degreesToRadians` de 240.818 para 451 e `getPlanetRenderer` de 1.429 para 528. Essas contagens são independentes da medição de sessão.
- `node tests/run.cjs` passou nas 54 suítes. A reconstrução preservou o HTML e os scripts gerados byte a byte. Lint, Knip, TypeScript e Ruff passaram. O comando agregado `npm run check` parou no Prettier por seis arquivos preexistentes, idênticos aos da cópia original. São `impact-target.js`, `materials.js`, `shaders.js` e `webgl.js` em `src/rendering/planets/`, além de `tests/impact-startup.cjs` e `tests/planet-renderer.cjs`.
- A atualização incremental `graphify update .` em cópia isolada preservou todos os nós anteriores, inclusive seis de `static/index.html` e 77 funções GLSL. Publicadas as saídas verificadas com 2.646 nós e 5.975 relações. A consulta `def cross_check` localizou o novo leitor.
