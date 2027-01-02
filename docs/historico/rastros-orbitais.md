# Rastros orbitais em alta velocidade

O objetivo era manter segmentos curtos a 365 dias/s sem alterar a evolução física nem ultrapassar 180 pontos por corpo. Antes, uma espera de 150 ms entre registros podia deixar 54,75 dias simulados sem amostras.

- [x] Aproveitar as posições dos passos da reprodução contínua na [vista geral](../manual/README.md#navegação-e-tempo).
- [x] Ajustar a coleta ao deslocamento e à distância ao Sol conforme o [guia técnico](../tecnica/arquitetura.md#rastros-orbitais).
- [x] Verificar a geometria, o limite do histórico, o calendário e a pausa em [Node](../../tests/ui-earth.cjs).

Em quatro intervalos de 150 ms, o relógio avançou 219 dias. No fim do ensaio, Mercúrio conservou 125 pontos e a Terra, 146. O maior ângulo entre posições consecutivas em relação à origem foi de 2,90° e 1,67°, respectivamente. São medidas desse cenário, sem garantia de um ângulo máximo em outros encontros ou órbitas. A vista das luas mantém a coleta anterior.

Concluído sem etapas pendentes. As 59 suítes de `node tests/run.cjs` passaram. A verificação de tipos e o ESLint dos arquivos alterados passaram. O usuário testou a mudança no jogo e confirmou a melhora visual.
