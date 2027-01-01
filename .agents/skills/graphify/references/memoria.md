# Memória opcional

Somente se o usuário pedir para registrar ou revisar aprendizados, use a operação correspondente. Não execute estas operações durante a navegação normal.

- Para registrar uma conclusão solicitada, use `graphify save-result --question "..." --answer "..." --type query --nodes NOME --outcome useful`. Registre apenas o conteúdo autorizado. Para caminhos e explicações, os tipos são `path_query` e `explain`.
- Para um caminho improdutivo, use `--outcome dead_end`. Para corrigir uma resposta, use `--outcome corrected --correction "..."`.
- Para atualizar as lições, execute `graphify reflect --if-stale`. Para consultar lições existentes, localize apenas a entrada solicitada em `graphify-out/reflections/LESSONS.md`.
