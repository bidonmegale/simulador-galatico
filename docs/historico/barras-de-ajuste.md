# Barras de ajuste

Objetivo — permitir configurar o jogo por arraste e preservar os campos para valores exatos.

Concluído em 01/01/2027. Nenhuma etapa pendente.

## Etapas e critérios de conclusão

- [x] Conferir que os 57 campos numéricos do HTML têm barras, sem duplicar as do Laboratório Estelar.
- [x] Testar a escala em ambos os sentidos, inclusive coordenadas negativas, zero e distâncias em quilômetros ao criar luas.
- [x] Manter margem para ajustes independentes em corpos comuns, reutilizar a curva estelar para companheiras e repartir os 100% do meteoro. Conferir a volta ao ponto de partida no mesmo arraste.
- [x] Reconstruir o jogo e passar na suíte completa em Node.

## Verificação

O [teste dos controles](../../tests/numeric-controls.cjs) simula eventos em Node e lê os campos de [static/index.html](../../static/index.html). A regra de compensação é uma escolha de jogabilidade descrita no [guia técnico](../tecnica/arquitetura.md#barras-de-ajuste). O [manual](../manual/README.md#barras-de-ajuste) apresenta os controles. Não houve teste em navegador.

A montagem com `node build_offline.cjs` foi conferida por `node tests/run.cjs`. As 59 suítes passaram, incluindo a comparação da versão portátil com os arquivos locais. Também passaram `npm run typecheck`, `npm run lint` e a verificação do Prettier 3 nos arquivos editados.

## Barra de tempo adaptativo em 02/01/2027

Objetivo concluído. A barra da vista orbital indica a velocidade efetiva sem aceitar ajustes enquanto o modo adaptativo está ligado. Nenhuma etapa pendente.

- [x] Mostrar a frenagem e a recuperação mesmo abaixo do mínimo manual de 0,1 dia/s. A escala logarítmica vai de zero ao teto atual.
- [x] Restaurar o ajuste manual ao desligar a adaptação, preservando o teto e a pausa.

A verificação em `tests/ui-earth.cjs` passou com a interface simulada em Node. Veja [Navegação e tempo](../manual/README.md#navegação-e-tempo).
