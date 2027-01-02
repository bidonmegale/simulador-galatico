# Galaxy Simulator

Explore a Via Láctea, altere as órbitas de planetas e acompanhe o que acontece depois de uma colisão. O simulador roda em português, direto no navegador e sem conexão com a internet.

[Manual do jogo](docs/manual/README.md) · [Documentação](docs/README.md) · [Roadmap](docs/roadmap.md)

![Vista da Via Láctea no simulador](docs/images/via-lactea.webp)

## Como jogar

[Jogue online no GitHub Pages](https://bidonmegale.github.io/simulador-galatico/) ou siga os passos abaixo para jogar offline.

1. Abra **`index.html`** com dois cliques. Mantenha a pasta `static/` ao lado do arquivo. No Linux, você também pode executar `./run.sh`.
2. Na **Galáxia**, procure o Sol ou um dos 4.784 sistemas extrasolares do catálogo e clique em **Explorar**.
3. Abra o **Laboratório Planetário** para planetas e luas ou o **Laboratório Estelar** para estrelas. Em seguida, escolha **Experimentos**.

Para ver uma companheira no céu, explore **Gamma Cephei**, selecione **gam Cep b** e abra o Observatório. Para abrir **Sirius A e B**, escolha **Filtros → Sistema estelar → Duplo** e clique em **Explorar Sirius**. Veja como [cadastrar pares e trios em lote](docs/tecnica/arquitetura.md#cadastro-de-pares-e-trios).

Para explorar **Gliese 667**, procure `GJ 667 C` e aproxime a câmera da estrela C. Os planetas b e c aparecem com o par A+B ao fundo.

Para conhecer [Alfa Centauri](docs/manual/README.md#alfa-centauri), procure o nome na Galáxia, selecione uma das três estrelas e clique em **Explorar Alfa Centauri**. Aproxime o zoom sobre Próxima ou selecione a estrela e clique em **Ver planetas** para acompanhar b e d com o par A+B ao fundo.

O jogo completo precisa de WebGL. Se aparecer o aviso de vídeo, confira a aceleração gráfica do navegador. Planetas, luas e anéis ficam iluminados por inteiro, sem sombras, em qualquer orientação.

| Ação | Controle |
| --- | --- |
| Girar e aproximar | Arraste a cena e use a roda do mouse ou a pinça |
| Pausar ou continuar | `Espaço` fora dos diálogos |
| Voltar à visão geral | `H` |
| Retomar uma experiência | Use **Salvar** antes de fechar a aba e **Abrir** para carregar o JSON em pausa |

## Três experiências para começar

- **Colisão de mundos** — Na Terra, abra **Gênese · colisões de mundos**. Escolha a Lua, ajuste a velocidade para 12 km/s e o ângulo para 25°. Use **Lançar em modo cinema** e acompanhe o destino dos detritos. [Ver a sequência](docs/images/genese.html).
- **Laboratório Estelar** — Abra [Evolução estelar](docs/manual/README.md#evolução-estelar) para acelerar a vida do Sol ou de Proxima Centauri e acompanhar o fluxo nos planetas. Selecione o Sol e compare a troca instantânea com o [colapso em buraco negro](docs/images/colapso-estelar.png) de mesma massa. Abra [Energia e temperatura](docs/manual/README.md#energia-e-temperatura), escolha a Terra e avance **+30 dias**. Observe o resfriamento com o planeta todo iluminado. Use **Desfazer experimento** para testar um Sol mais quente, adicionar um [buraco negro em órbita](docs/manual/README.md#buracos-negros-e-captura-de-matéria) ou [provocar uma supernova](docs/manual/README.md#provocar-supernova).
- **Terraformação** — Escolha Marte, altere a atmosfera e avance o tempo para observar as mudanças no clima. [Conhecer os parâmetros ambientais](docs/manual/README.md#ambiente-e-terraformação).

Em **Experimentos → [Sistema binário e múltiplo](docs/manual/README.md#sistema-binário)**, escolha uma estrela, uma estrela de nêutrons ou um buraco negro como companheira do Sol. Confira a previsão de órbita, escape, colisão ou captura de massa. Use **Adicionar companheira** para montar um [sistema múltiplo](docs/manual/README.md#sistemas-múltiplos). Acompanhe as órbitas, compare a contribuição de cada estrela para o aquecimento da Terra e teste uma colisão reversível. Observe como a velocidade lateral muda o formato das [correntes de matéria](docs/manual/README.md#buracos-negros-e-captura-de-matéria) perto de um buraco negro. [Prévia no computador](docs/images/sistema-multiplo.png) · [Celular](docs/images/sistema-multiplo-mobile.png).

Em **Experimentos → Gênese · colisão estelar**, escolha [Dois sóis ou Anã marrom](docs/manual/README.md#dois-sóis-e-anã-marrom). Assista aos [dois encontros em 20 segundos](docs/images/encontros-estelares.mp4) ou compare o [aquecimento do Sol](docs/images/ana-marrom-mobile.png) com uma passagem sem contato. A companheira que passa ao lado continua no sistema, com gravidade e luz próprias.

![Controles do Laboratório Estelar](docs/images/laboratorio-estelar.png)

Depois de uma supernova, clique em **Acompanhar mundos** e avance **+15 min**. Compare [a chegada da luz e da matéria](docs/images/chegadas-estelares.png) aos planetas. Em **Efeitos**, observe a água, a atmosfera, a órbita e a população. Abra o [Histórico](docs/manual/README.md#efeitos-e-histórico-dos-mundos) para comparar os valores de cada evento, inclusive após salvar e reabrir.

[Ver a curva da Terra](docs/images/temperatura-estelar.png) · [Ver no celular](docs/images/temperatura-estelar-mobile.png) · [Captura de matéria](docs/images/acrecao-estelar.png) · [Acreção no celular](docs/images/acrecao-estelar-mobile.png) · [Explosão](docs/images/supernova.mp4) · [Controles](docs/manual/README.md#laboratório-estelar)

## Desenvolvimento

O [workflow de qualidade](.github/workflows/check.yml) executa os testes unitários em pushes e pull requests. Após os testes, um push na `main` gera e publica a [edição portátil no GitHub Pages](docs/tecnica/arquitetura.md#publicação-no-github-pages). A pasta `dist/` fica fora do Git.

Use Node.js 24 e npm. Para preparar um ambiente novo e verificar a instalação, execute na raiz do projeto

```sh
npm ci
npm run build
npm test
```

| Comando | Resultado |
| --- | --- |
| `npm run build -- --portable` | Gera `dist/index.html` para jogar em outro computador com um único arquivo |
| `npm run check` | Verifica estilo, código sem uso, tipos e testes |
| `npm run test:browser` | Testa as duas edições no navegador somente a [pedido explícito do usuário](AGENTS.md#testes-no-navegador) |
| `npm run benchmark -- resultado.json` | Mede o desempenho dos cenários de referência |

A edição portátil usa WebP sem perdas e requer um navegador com suporte a `DecompressionStream` para gzip. A montagem mostra a economia por mapa e o tamanho do HTML. Consulte o [plano de redução do download](docs/planos/reducao-do-download.md) para ver as medições.

Edite o JavaScript em [src/](src/), os dados em [data/](data/) e a estrutura e os estilos em [static/index.html](static/index.html) e [static/style.css](static/style.css). A montagem gera os scripts de `static/` e o HTML da raiz.

Consulte o [guia de arquitetura](docs/tecnica/arquitetura.md), as [instruções do projeto](AGENTS.md) e o [plano do Laboratório Estelar](docs/planos/laboratorio-estelar.md).

## Dados e limites

O simulador usa órbitas e ambientes aproximados para experimentação. O catálogo inclui 455 luas e 6.330 corpos planetários extrasolares, entre eles a reconstrução hipotética de J1407b. Consulte as [fontes e limitações](docs/manual/README.md#dados-e-referências) e os [critérios de seleção](docs/astronomia/catalogo-expandido.md).

Os dados adaptados de [HYG v4.1](https://github.com/astronexus/HYG-Database), de David Nash / Astronomy Nexus, seguem a licença [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). O [manual](docs/manual/README.md#fontes-e-atribuição-do-catálogo-estelar) descreve as adaptações e os créditos.
