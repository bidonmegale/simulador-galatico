# Entrada atmosférica de meteoros

Objetivo concluído em 01/01/2027. Tornar a entrada visível sem dar a impressão de que o jogo travou. A primeira versão reservava três segundos ao reduzir a velocidade da simulação. A versão seguinte exibia uma segunda trajetória após o contato físico. O salto de posição e velocidade levou à adoção de uma única projeção durante o voo.

- [x] Manter a velocidade do relógio durante a aproximação.
- [x] Acender o meteoro durante o voo e iniciar o clarão no contato, sem repetir a queda.
- [x] Conferir o deslocamento uniforme durante a ignição e a origem do rastro na rocha com e sem WebGL, a ausência de brilho no vácuo e o relógio na interface simulada.

Testes em Node com `ui-earth.cjs`, `impact-cinema.cjs`, `meteor-target.cjs`, `repeated-meteors.cjs` e `impact-comparison.cjs`. A próxima verificação opcional é a revisão visual no navegador quando solicitada. Consulte o [manual](../manual/README.md) e as [limitações da animação](../tecnica/arquitetura.md#entrada-atmosférica).
