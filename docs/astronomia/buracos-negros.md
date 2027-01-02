# Buracos negros no Laboratório Estelar

[Como experimentar](../manual/README.md#buracos-negros-e-captura-de-matéria) · [Implementação e testes](../tecnica/arquitetura.md#encontros-e-acreção)

## Gravidade e horizonte

O experimento permite trocar uma estrela por um buraco negro de mesma massa, inclusive o Sol. É uma hipótese de jogo. Na gravidade newtoniana, a aceleração a uma mesma distância do centro permanece igual. A [NASA descreve essa experiência mental](https://science.nasa.gov/universe/black-holes/) e explica por que as órbitas dos planetas seriam preservadas.

Adotamos o raio de Schwarzschild `Rₛ = 2GM/c²` para um buraco negro sem rotação, como nas [notas de astronomia da Universidade de Maryland](https://pages.astro.umd.edu/~rmushotz/ASTR480/Black_Holes_lec_1.pdf#page=14). Com as [constantes do jogo](../../src/core/physics/units.js), uma massa solar corresponde a cerca de 2,953 km. A imagem amplia o horizonte para que ele seja visível. O raio do disco aparente fica fora do cálculo de captura.

## Encontro e ruptura

Chamamos de periastro a menor distância entre os centros na trajetória que o par seguiria sem interagir com as superfícies. Para uma vítima de massa `m` e raio `R`, o jogo estima o raio de maré por `Rₜ = R (M/m)^(1/3)`, em que `M` é a massa gravitacional do buraco negro. [Coughlin e Nixon](https://arxiv.org/abs/2209.03982) discutem a escala clássica e a importância da estrutura interna da estrela. Aqui a mesma estimativa se estende a planetas e outros corpos para fins didáticos. Resistência do material, rotação e densidade interna podem mudar substancialmente o resultado real.

- Se o periastro alcança a soma dos raios físicos, o jogo registra captura integral.
- Se só alcança o raio de maré, há ruptura. A variação aproximada do potencial gravitacional ao longo de um raio da vítima fornece a escala `Δε = GM R/Rₜ²`. A [revisão sobre rupturas por marés](https://arxiv.org/pdf/1801.10180#page=7) apresenta a hipótese de atribuir uma energia a cada parcela do corpo na ruptura.
- No jogo, a massa se distribui uniformemente em energia específica entre `ε − Δε` e `ε + Δε`, onde `ε = v²/2 − G(M + m)/r` é a energia orbital relativa por unidade de massa reduzida. A parcela com energia negativa permanece ligada. Se a velocidade de entrada coincide com a de escape, a regra dá metade da massa para cada destino. A matéria livre sai do balanço do sistema com a velocidade do baricentro. Os fragmentos visíveis representam esse saldo em conjunto.
- Acima dos dois limites, o par continua a trajetória. Velocidade inferior à de escape produz uma órbita ligada. Uma trajetória parabólica ou hiperbólica permite a saída do par. Outros corpos ainda podem perturbar a órbita.

## Alimentação contínua

O momento angular da matéria transferida influencia o raio de circularização, como na [discussão de acreção em sistemas binários](https://ntrs.nasa.gov/api/citations/19980232021/downloads/19980232021.pdf#page=34). O jogo estende a estimativa do lóbulo a mundos rochosos e gasosos. Essa aproximação ignora a resistência das rochas e a estrutura interna. A [representação da corrente](../tecnica/arquitetura.md#encontros-e-acreção) ilustra a dissipação sem resolver choques, viscosidade, magnetismo ou temperatura do plasma.

O jogo adota como referência um [vento solar](https://sites.astro.caltech.edu/~lah/review/winds-and-magnetospheres_owocki.pdf#page=10) de 400 km/s e 10⁻¹⁴ massas solares por ano, escalado pela massa da doadora. Só a parcela capturada entra no balanço. Quando a estrela preenche o [lóbulo de Roche pela aproximação de Eggleton](https://academic.oup.com/mnras/article/507/2/2659/6346551), o fluxo cresce com o quadrado do excesso relativo de raio. A referência para a taxa é a massa dividida pelo [tempo térmico de Kelvin–Helmholtz](https://www.astro.ru.nl/~sluys/Binaries/files/BinaryEvolutionNutshell.pdf#page=6), cerca de 31 milhões de anos para o Sol. O fator quadrático, limitado a um, é uma aproximação do jogo. A evolução de [binárias com buraco negro e doadora de baixa massa](https://arxiv.org/abs/0806.2235) depende também da perda de momento angular. O modelo não resolve esse transporte, a estrutura atmosférica, a fase de envelope comum ou a ejeção de gás do disco. Transbordamentos profundos podem ser muito mais rápidos na natureza.

A remoção do envelope de uma gigante pode deixar [um núcleo de hélio em evolução para anã branca ou uma subanã quente](https://iopscience.iop.org/article/10.1088/1538-3873/128/966/082001/meta). Em estrelas massivas, uma [estrela despojada](https://iopscience.iop.org/article/10.3847/1538-4357/abbda5) pode sofrer colapso mais tarde. A presença de hidrogênio e hélio influencia o [tipo de supernova](https://iopscience.iop.org/article/10.3847/1538-4357/ac7ffe). O painel apresenta possibilidades. A perda de massa por si só não determina o momento da ignição ou do colapso.

O [destino das estrelas](https://science.nasa.gov/universe/stars/types/) varia com a massa e a evolução do núcleo. Uma estrela massiva pode deixar uma estrela de nêutrons ou um buraco negro. A [supernova tipo Ia por acreção](https://science.nasa.gov/svs/type-ia-supernova/) envolve uma anã branca que recebe matéria e sofre uma explosão termonuclear. No experimento com buraco negro, a estrela fornece matéria e o buraco negro a recebe. Essa configuração não reproduz o canal de tipo Ia.

## Acreção e luz

A [descrição da NASA sobre o disco e a lente gravitacional](https://science.nasa.gov/universe/black-holes/anatomy/) orienta a representação. Um buraco negro isolado aparece com imagens distorcidas das estrelas de fundo. A matéria ligada forma uma faixa luminosa que passa diante da silhueta e arcos que representam a luz do lado distante. O desenho usa uma projeção ilustrativa, sem traçar geodésicas. No [cálculo da energia recebida pelos mundos](energia-estelar.md), o buraco negro e o disco contribuem com zero. Outras fontes presentes continuam emitindo.

Para tornar o consumo observável, o jogo envia 90% da parte capturada de uma estrela para um fluxo de retorno e 10% para o disco. Outras vítimas materiais alimentam o disco diretamente. O retorno tem tempo característico de 10 dias e a drenagem, de 60 dias. Essas proporções e durações são escolhas de jogabilidade. A massa ligada já participa da gravidade central. Só a porção incorporada ao buraco negro define o raio do horizonte.

## Dois buracos negros

O jogo aproxima a fusão pelo toque dos horizontes. Soma as massas, conserva o momento linear e reúne o gás que já existia. O modelo dispensa rotação, emissão de ondas gravitacionais e recuo por radiação. Na natureza essas perdas importam, como mostra a [detecção GW150914 pelo LIGO](https://ligo.org/science-summaries/GW150914/). Uma passagem sem contato no simulador pode continuar ligada por várias voltas.
