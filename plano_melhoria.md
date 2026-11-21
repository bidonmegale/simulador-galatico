# Plano de melhoria dos impactos de meteoros e planetas no Órbita

**Objetivo.** Tornar a direção de chegada, o material do alvo e a gravidade reconhecíveis pela evolução do impacto, da aproximação até a cicatriz ou o disco de detritos. Para o detalhe visual, a meta de uma ordem de grandeza é resolver estruturas com **um décimo do tamanho linear** da menor estrutura distinguível e estável no close de referência, mantendo câmera, resolução e orçamento de tempo por quadro. A medição desse ganho está pendente.

**Primeira entrega concluída.** O botão **Impactos** abre quatro sequências sincronizadas em pares. Cada par usa o mesmo ponto de contato, velocidade e câmera. A barra de reprodução permite parar em 0 s e acompanhar o destino do material. [Como abrir o comparador](README.md#comparar-impactos-frontais-e-rasantes).

## 1. Registrar a geometria e estabelecer a referência

- [x] Registrar a velocidade relativa de chegada e a normal de contato de cada nova colisão. Usar a componente tangencial para orientar a ejeção e guardar a direção dos depósitos com a cratera. Manter a leitura de cenários antigos. [Motor de colisões](static/collisions.js) · [Teste de persistência](tests/impact-comparison.cjs).
- [x] Criar as quatro cenas de referência e salvar capturas com enquadramentos equivalentes. O par **Meteoro → Lua** usa uma rocha de 10 km a 20 km/s, com incidências de 0° e 65°. O par **Lua → Terra** usa 12 km/s e as mesmas incidências. Os ângulos são medidos a partir da perpendicular à superfície. [Comparação lunar](previews/comparacao-meteoro-lua.png) · [Comparação planetária](previews/comparacao-lua-terra.png).
- [ ] **Gravar as sequências de referência** e medir, no close lunar, a menor estrutura que continua distinguível ao pausar, reproduzir e girar o globo. Registrar a escala em metros, o enquadramento, a resolução, o aparelho e o tempo por quadro para repetir a medida na etapa 4.
- [ ] Completar o registro pré-contato com massa, raio e composição disponível dos dois corpos e material atingido. Testar dois impactos de sentidos opostos no mesmo alvo e verificar a orientação das duas cicatrizes após girar, salvar e reabrir.

## 2. Diferenciar meteoros por atmosfera e superfície

- [x] Implementar jatos de poeira e rocha, spray e vapor sobre a água, plumas em gigantes gasosos e cortina balística no vácuo. Na comparação lunar, mostrar a aproximação do corpo e orientar fragmentos e depósitos pelo ângulo de chegada. [Prévia por material](previews/impactos-cinematograficos.svg).
- [ ] Fazer a intensidade e a extensão do rastro de entrada responderem à densidade atmosférica local e à velocidade. Aplicar o comportamento lunar sem cauda atmosférica também aos lançamentos livres.
- [ ] Ligar escavação e deposição na rocha, representar abertura e colapso da cavidade no oceano e acompanhar a perturbação em profundidade nas nuvens dos gigantes.
- [ ] Repetir o mesmo lançamento em continente, oceano, Lua e Júpiter. Verificar se a sequência de movimentos permite reconhecer cada material com os rótulos ocultos.

## 3. Ligar o contato planetário ao destino dos detritos

- [x] Usar a incidência na deformação do remanescente, no avanço da frente de fusão, na forma da pluma e na distribuição inicial dos detritos. O comparador mostra essas diferenças entre o choque frontal e o rasante. [Renderizador](static/planet-renderer.js).
- [ ] Calcular separadamente o material que recai, entra em órbita ou escapa. Hoje a trajetória visual dos pacotes converge para órbitas prescritas. Acompanhar uma faixa de material desde o contato até seu destino e conferir o balanço de massa e momento dos três grupos.
- [ ] Acrescentar o regime rasante com dois corpos sobreviventes e testar suas trajetórias e massas após a separação. As duas cenas planetárias da primeira entrega usam fusão ao contato.

## 4. Aumentar o detalhe local em 10×

- [ ] Criar uma região de alta resolução presa ao ponto de contato. Representar borda da cratera, depósitos descontínuos, blocos e canais de fusão que esfriam.
- [ ] Fazer a transição entre esses detalhes e a cicatriz vista de órbita. Testar aproximação, rotação e afastamento para detectar cintilação, deslocamento ou desaparecimento abrupto.
- [ ] Repetir a medição da etapa 1 e registrar o ganho observado. Usar a razão entre o menor detalhe estável anterior e o novo para verificar a meta de 10×.

## 5. Validar cada versão jogável

- [x] Reconstruir o HTML offline da primeira entrega e verificar as quatro cenas no Chrome, inclusive em dimensões de celular. Validar pausa, controle de tempo, encontros com o mesmo ponto e velocidade, conservação de massa e compatibilidade dos arquivos salvos. Passaram 37 suítes JavaScript e os testes gráficos de meteoros e contato planetário.
- [ ] Medir tempos de quadro durante aproximação, contato e dispersão nos aparelhos de referência. As metas iniciais são 60 quadros/s no desktop e 30 no celular. Registrar também os quadros mais lentos durante o contato.
- [ ] Comparar a sequência lunar com o clarão, a cortina e a cratera observados no LCROSS. Usar o DART como referência para a evolução de detritos em um corpo pequeno e as simulações de NASA e Durham para o fluxo de material em impactos planetários. [LCROSS](https://scicolloq.gsfc.nasa.gov/Colaprete.html) · [DART](https://science.nasa.gov/missions/hubble/hubble-captures-movie-of-dart-asteroid-impact-debris/) · [Simulações de impactos planetários](https://www.nasa.gov/solar-system/collision-may-have-formed-the-moon-in-mere-hours-simulations-reveal/).

**Regra para todas as etapas.** Manter planetas, luas e anéis inteiramente iluminados em qualquer orientação, em todas as vistas, inclusive na alternativa sem WebGL. Preservar as cores próprias dos materiais e das crateras, sem terminador solar, hemisférios escurecidos ou sombras projetadas. A cada alteração de renderização, reconstruir `Abrir Orbita.html`, executar os testes pertinentes e atualizar o README e as prévias. [Instruções do projeto](AGENTS.md).
