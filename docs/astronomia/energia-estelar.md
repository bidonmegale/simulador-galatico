# Energia estelar e temperatura dos mundos

[Como experimentar](../manual/README.md#energia-e-temperatura) · [Implementação e testes](../tecnica/arquitetura.md#energia-e-temperatura-dos-mundos) · [Unidades e constantes](../tecnica/unidades.md)

## Ajustes da sequência principal

A [tabela da bancada](../../data/sequencia-principal.json) guarda massa solar, raio solar e temperatura efetiva em kelvin, nessa ordem. Os pontos vêm da [sequência de estrelas anãs de Eric Mamajek](https://www.pas.rochester.edu/~emamajek/EEM_dwarf_UBVIJHK_colors_Teff.txt), de M9 V a O3 V, com o Sol fixado em 1 M☉, 1 R☉ e 5.772 K. A [interpolação](../tecnica/arquitetura.md#ajustes-estelares) compara estrelas típicas. Uma estrela individual pode apresentar outros valores por causa da composição e da idade. Para acompanhar a expansão e o resfriamento de uma gigante, use a evolução estelar.

A classificação das estrelas alteradas estima a família espectral pela temperatura efetiva e usa a massa e o raio para distinguir estrelas expandidas. Na sequência principal, o jogo usa limites arredondados entre M, K, G, F, A, B e O em 3.900, 5.300, 6.000, 7.400, 10.000 e 30.000 K. Essa aproximação não mede linhas espectrais, composição ou idade. A [remoção do envelope](buracos-negros.md#alimentação-contínua) identifica os núcleos expostos separadamente.

## Quanta energia chega

Uma fonte de luminosidade `L` em watts distribui a potência sobre uma esfera de área `4πr²`. À distância `r` em metros, o fluxo que atravessa uma área perpendicular aos raios é `F = L / (4πr²)`, em W/m². Com uma luminosidade solar a 1 UA, o jogo obtém cerca de 1.361 W/m², valor de referência para a [irradiância solar total descrita pela NASA](https://science.nasa.gov/svs/solar-variability-and-total-solar-irradiance-tsi/).

O painel soma as contribuições de todas as fontes presentes. Para cada uma, soma também `F × Δt` a cada intervalo de `Δt` segundos. Um fluxo constante de 1.000 W/m² durante um dia equivale a **86,4 MJ/m²**. Esse valor mede a energia incidente por área. Parte dela é refletida e o mundo também perde energia por emissão térmica.

A bancada estima a luminosidade de uma estrela em unidades solares por `(R/R☉)² × (T/5.772 K)⁴`. Para estrelas de nêutrons, pulsares e magnetares sem luminosidade informada, usa um emissor térmico ilustrativo com raio de 12 km e temperatura de 1 milhão de kelvin. Um [buraco negro](buracos-negros.md#acreção-e-luz) contribui com zero mesmo quando há um disco visível. O jogo ainda não calcula a radiação da acreção ou dos feixes. A troca de fonte altera o fluxo contínuo simultaneamente em todos os mundos. A luz e a matéria da supernova e da [quilonova](quilonova.md) têm tempos de viagem próprios. A quilonova pode iluminar os mundos mesmo após a formação de um buraco negro.

## Quanto o mundo absorve

A área que intercepta a luz é a de um disco, `πR²`, e a superfície do mundo mede `4πR²`. Para albedo `A`, a média absorvida na esfera é `F × (1 − A) / 4`. A [explicação do balanço energético da Terra pela NASA](https://science.nasa.gov/earth/earth-observatory/climate-and-earths-energy-budget/) apresenta essa geometria e o papel da reflexão. Com 1.361 W/m² e albedo 0,30, o resultado fica próximo de 238 W/m².

No modelo rochoso, espelhos e para-sol ajustam o fluxo antes dessa média. O calor interno dos gigantes entra à parte. O equilíbrio estimado depende também das hipóteses do [modelo de clima](../manual/README.md#ambiente-e-terraformação), como efeito estufa e profundidade óptica. A inércia térmica faz a temperatura se aproximar do equilíbrio com o passar do tempo. Por isso, quando o Sol some, o fluxo pode zerar enquanto a Terra ainda está a 15 °C.

## Como interpretar a curva

Nos avanços em dias o motor usa as distâncias simuladas. Nos saltos em anos, para uma órbita elíptica em torno da fonte principal, usa a média temporal `L / (4πa²√(1 − e²))`, com semieixo maior `a` e excentricidade `e`. A [equação 7 de Giant Planets: Good Neighbors for Habitable Worlds?](https://iopscience.iop.org/article/10.3847/1538-4357/aaaf72) mostra a dependência da média orbital em relação à excentricidade. As luas recebem a média da órbita do planeta e as outras fontes são amostradas ao longo do salto. O valor instantâneo do painel pode diferir dessa média.

As curvas são estimativas educativas. Um salto longo pode omitir variações rápidas, inclusive de fontes secundárias. A curva usa as últimas amostras disponíveis e a energia acumulada cobre a medição inteira. A iluminação do desenho permanece uniforme em qualquer orientação, mesmo com fluxo zero.

## Evolução estelar

A [introdução da NASA à vida das estrelas](https://science.nasa.gov/universe/stars/) explica como a massa influencia a duração da sequência principal e as fases seguintes. O simulador usa um percurso didático próprio. Ele assume que a estrela atual está na sequência principal, sem estimar a idade observada, a composição ou a perda de massa.

Para massa M em massas solares, a primeira parte dura max(3, 5000 × M⁻²·⁵) milhões de anos. O controle reserva os últimos 30% para mostrar mais lentamente uma fase com um décimo dessa duração. Abaixo de 0,35 M☉ o modelo explora a hipótese de uma anã azul. Para massas maiores mostra expansão até gigante ou, a partir de 8 M☉, supergigante vermelha. Os fatores de raio e temperatura são ilustrativos. A luminosidade segue a mesma relação de corpo negro da bancada. O percurso termina antes da formação de um remanescente.

## Sistemas binários

As estrelas orbitam o baricentro comum. Para separação `r`, a velocidade circular relativa é `√(G (M₁ + M₂) / r)`. O período estimado é `2π√(a³ / (G (M₁ + M₂)))`, onde `a` é o semieixo maior da órbita relativa. A [NASA explica o baricentro e as leis de Kepler](https://science.nasa.gov/learn/basics-of-space-flight/chapter3-3/). A [dedução da ETH Zürich](https://ethz.ch/content/dam/ethz/special-interest/phys/particle-physics/quanz-group-dam/documents-old-s-and-p/Courses/ExtrasolarPlantesFS2019/exop2019_v2.pdf#page=20) relaciona as massas aos semieixos individuais.

O [laboratório](../manual/README.md#sistema-binário) soma os fluxos de A e B pelas distâncias a cada estrela. Nos saltos em anos de um par criado na bancada, as duas posições são amostradas em 100 intervalos. Isso substitui a média de uma única fonte descrita acima. A órbita planetária nesse salto usa a estrela mais próxima quando o planeta está a menos da metade da separação dela. No exterior usa a massa combinada no baricentro. Essa aproximação pode omitir encontros, instabilidades e ciclos térmicos rápidos.

Na colisão dirigida, a velocidade relativa inicial aponta para o centro do par e tem o módulo da velocidade de escape mútua. A [fusão](#colisões-estelares-e-anãs-marrons) segue as mesmas regras da Gênese.

## Colisões estelares e anãs marrons

Uma anã marrom pode ter diâmetro próximo ao de Júpiter e dezenas de vezes sua massa. Ela não sustenta a fusão de hidrogênio como o Sol. A NASA apresenta uma [comparação dos tamanhos](https://science.nasa.gov/photojournal/brown-dwarf-comparison/) e descreve a [emissão no infravermelho](https://science.nasa.gov/mission/webb/science-overview/science-explainers/what-makes-brown-dwarfs-unique/). Os [perfis da bancada](../../data/perfis-binarios.json) são exemplos ilustrativos. A faixa de 0,012 a 0,08 M☉ serve à validação do perfil de anã marrom. A classificação das estrelas do catálogo permanece intacta.

Na [Gênese](../manual/README.md#dois-sóis-e-anã-marrom), o movimento relativo começa a seis vezes a soma dos raios. A folga positiva fixa o periastro e mantém os dois corpos. Com folga zero, a energia do contato é `E = μv²/2`, onde `μ = M₁M₂/(M₁+M₂)` é a massa reduzida e `v` é a velocidade relativa ao toque das superfícies. O recuo conserva o momento linear. A animação comprime o tempo e ignora perturbações de outros corpos durante o voo.

O [modelo de fusão](../../src/domain/stars/merger.js) soma massas e volumes. Para duas estrelas, também soma luminosidades. Duas cópias do Sol produzem 2 M☉, cerca de 1,26 R☉ e 2 L☉. A relação entre luminosidade, área e temperatura dá cerca de 6.115 K. O clarão e o plasma pertencem ao filme. A ejeção de massa de uma [supernova](../manual/README.md#provocar-supernova) depende de um disparo separado.

Quando há uma anã marrom, o jogo acrescenta à potência combinada uma fração `min(0,5, 2E/U)`, com `U = GM²/R` para a massa e o raio combinados em unidades SI. A razão compara a energia do choque a uma escala gravitacional. O multiplicador 2 e o teto de 50% são escolhas ilustrativas. A luminosidade total tem o limite de 10⁸ L☉. O ganho permanece no cenário até outra intervenção. Se a área emissora crescer muito, a temperatura efetiva pode cair mesmo com a potência adicional.

O modelo simplificado não prevê a evolução interna, a duração do aquecimento, a perda de gás ou a rotação após o choque. [Cabezón e colaboradores](https://arxiv.org/abs/2210.17363) estudaram a absorção de anãs marrons por uma estrela semelhante ao Sol com simulações hidrodinâmicas, incluindo perda de massa e mudanças de rotação. Os parâmetros de aquecimento do jogo são independentes desse estudo.

## Sistemas múltiplos

Ao [adicionar uma estrela](../manual/README.md#sistemas-múltiplos), o jogo usa [coordenadas de Jacobi, como no exemplo do REBOUND](https://rebound.hanno-rein.de/ipython_examples/OrbitalElements/). A órbita de C é medida em relação ao baricentro de A e B. A de D usa o de A, B e C. A velocidade circular sugerida considera a massa conjunta do grupo interno e da nova estrela. Essas condições iniciais preservam o movimento relativo das estrelas anteriores.

No avanço em dias, cada estrela exerce atração sobre todas as outras. As curvas e os períodos exibidos estimam órbitas de dois corpos naquele instante. As perturbações podem mudar os períodos e até desfazer o sistema. A luz recebida por um mundo é a soma dos fluxos calculados à distância de cada fonte.

Nos saltos em anos, cada órbita relativa avança separadamente durante cada um dos 100 intervalos. Para escolher a referência de um planeta, o jogo aplica o critério da metade da separação de fora para dentro. Essa aproximação pode perder encontros, trocas de companheiras e variações rápidas do fluxo. Para observá-los, use o relógio normal ou os avanços em dias.

## Frentes e consequências

A [quilonova](quilonova.md#chegada-aos-mundos) deposita luz ao longo de dias e envia duas frentes de matéria. Cada uma afeta os mundos de acordo com sua massa e sua velocidade.

Na supernova, o jogo fixa a distância de cada mundo e estima o tempo de viagem por distância dividida pela velocidade. A luz viaja a [299.792,458 km/s segundo o NIST](https://physics.nist.gov/cuu/Constants/Value/c.html). Para o material, adota-se 10.000 km/s como escala ilustrativa, comparável à expansão descrita pela [NASA para o remanescente de Kepler](https://science.nasa.gov/image-detail/hubble-chandra-spitzer-keplersupernova-stsci-01evvevecr9dws054b3whd9pkk/). A 1 UA, os tempos são cerca de 8 min 19 s e 4 h 9 min. A frente ignora desaceleração, movimento posterior do alvo e diferenças de direção.

A massa ejetada se distribui por uma esfera de área `4πd²`. A energia cinética por área corresponde à metade da massa por área multiplicada pelo quadrado da velocidade. O pulso de luz equivale a 1% dessa energia. O modelo reparte a energia interceptada pela superfície e usa pequenas frações para [aquecer e remover gases](../../src/domain/planets/stellar-surface.js). Esses fatores são escolhas de jogo. A energia dos pulsos fica no histórico, separada da medição contínua.

O modelo simplifica a água em gelo, líquido e vapor, com referências de 273,16 K e 647,096 K para o ponto triplo e o crítico da [IAPWS](https://iapws.org/public/documents/3pv80/FundGuide26.pdf#page=5). Acima do ponto crítico, o inventário da fase gasosa inclui o fluido supercrítico. O jogo aproxima a fusão de silicatos entre 1.400 e 2.000 K. Depois de resfriar, a superfície conserva as marcas da fusão.

O escape usa o custo gravitacional `GM/R` por kg de gás ou vapor. No fluxo contínuo, o jogo usa até 8% da parcela absorvida acima de 400 W/m², com ativação gradual de 400 a 1.200 K. A perda total fica limitada a 5% da massa inicial do ambiente. O jogo dispensa um espectro de alta energia e a hidrodinâmica. [Salz e colaboradores](https://www.aanda.org/articles/aa/pdf/2016/01/aa27042-15.pdf#page=1) discutem os limites das estimativas de escape por balanço de energia.

Os anéis se dispersam com uma coluna de pelo menos 10.000 kg/m². Uma lua elegível se fragmenta quando 0,01% da energia cinética interceptada alcança a energia de ligação de uma esfera uniforme, `3GM²/(5R)`. O desenho comprime o raio do cinturão para caber no enquadramento e usa a distância orbital original para estimar o período. Os detritos permanecem agrupados. A classificação de mundo errante usa energia orbital específica positiva em relação ao centro, com tolerância numérica. Uma intervenção posterior pode religar a órbita. Habitabilidade, resistência de habitats e extinção seguem regras do jogo.
