# Como o Galaxy Simulator funciona

O jogo é composto por módulos JavaScript. [O montador](../../tools/browser-sources.cjs) segue as importações de cada entrada e gera scripts clássicos independentes. Isso permite abrir o HTML pelo sistema de arquivos e carregar as texturas depois da galáxia.

O [guia de unidades](unidades.md) registra as conversões entre o estado orbital, os modelos em SI e a interface.

## Rastros orbitais

Durante a reprodução contínua, o [integrador](../../src/application/integration.js) expõe os corpos dinâmicos ao fim de cada passo. O [controlador](../../src/ui/app/simulation.js) copia a posição quando o deslocamento desde a última amostra alcança 2,5% da distância atual ao Sol. Em órbita circular, isso corresponde a cerca de 1,4° mais a fração percorrida até o fim do passo. O critério também registra deslocamentos radiais.

A coleta adicional vale na vista geral com órbitas visíveis. A coleta periódica continua ativa para movimentos lentos e para as luas do catálogo, que recebem posições em outro ritmo. Ambas usam o mesmo histórico de até 180 pontos por corpo, fora do cenário salvo. Saltos de tempo e avanços da bancada dispensam o observador.

## Barras de ajuste

O [controlador numérico](../../src/ui/app/numeric-controls.js) cria barras sem nome de formulário. Os campos originais continuam alimentando os comandos, a validação e as prévias. A escala usa os limites do campo ou do comando, com transformação logarítmica para intervalos amplos e seno hiperbólico inverso para coordenadas com sinal. Os limites acompanham as unidades das luas e da reprodução. A espessura da camada global usa a massa por metro calculada pelo laboratório.

Os [ajustes de corpos e materiais](../../src/domain/planets/adjustments.js) partem dos valores do início do arraste. A margem de densidade vai de 1/16 a 16 vezes a terrestre, respeitando os limites de cada campo. É uma escolha de jogabilidade. A criação de remanescentes compactos dispensa essa margem e mudar o raio de um corpo sem massa preserva a massa zero. Para companheiras estelares, a referência é o perfil escolhido. Os [testes](../../tests/numeric-controls.cjs) cobrem escalas, eventos e compensações em Node.

## Ajustes estelares

As [barras da bancada](../../src/domain/stars/adjustments.js) usam escalas logarítmicas individuais. O modelo interpola o raio e a temperatura em escala logarítmica entre pontos da [sequência principal](../astronomia/energia-estelar.md#ajustes-da-sequência-principal). O [modelo estelar](../../src/domain/stars/model.js) calcula a luminosidade pela mesma relação usada ao aplicar o experimento. A estrela atual entra na curva como referência fixa. Para manter a correspondência entre as quatro barras, ficam de fora os pontos que inverteriam o sentido de alguma delas. Isso pode limitar o movimento para estrelas fora da sequência principal.

As margens são escolhas de jogabilidade. Para uma dada massa, o raio pode variar entre o valor típico dividido por 1,6 e o valor típico multiplicado por 1,6. A temperatura usa o fator 1,25. Ao arrastar raio ou temperatura, a massa só muda quando o valor pedido sai da faixa. A luminosidade segue R²T⁴. Sua barra prioriza alterar a temperatura e só ajusta o raio quando necessário. Cada movimento parte dos valores do início do arraste. A digitação permite explorar combinações fora das margens.

## Texturas da edição portátil

O [montador dos mapas](../../tools/portable-maps.cjs) compara os formatos sem perdas e confere os pixels decodificados. O [codificador](../../tools/encode-image.cjs) guarda o arquivo escolhido em um bloco de texto inerte por mapa. Cada par de bytes UTF-8 representa 13 ou 14 bits do arquivo. O alfabeto exclui `<`, que poderia iniciar o fechamento da tag, e quebras de linha, que o HTML poderia normalizar. O atributo `data-size` indica quantos bytes recuperar, sem o preenchimento final.

O [carregador](../../src/infrastructure/browser/planet-textures.js) chama o [decodificador](../../src/infrastructure/browser/portable-image.js) apenas quando a cena pede o mapa detalhado. O WebGL recebe uma URL local de `Blob`, liberada quando a imagem carrega ou falha. A edição da raiz continua lendo os scripts locais. Para conferir a equivalência das imagens, consulte o [teste da edição portátil](../../tests/standalone.cjs).

## Acompanhar uma colisão

1. [O painel do laboratório](../../src/ui/laboratory/collision-controls.js) coleta o alvo, o projétil, a velocidade e o ângulo. Envia a ação `collision-launch` pela função `api` que recebeu ao ser criado.
2. [O controlador da simulação](../../src/ui/app/simulation.js) coloca o pedido na fila. [LocalSimulation.request](../../src/application/simulation.js) escolhe o comando. [launchCollision](../../src/application/commands/launch-collision.js) valida o pedido e prepara os corpos.
3. A cada passo, `LocalSimulation.advance` chama [integrate](../../src/application/integration.js), que combina [acelerações gravitacionais](../../src/core/physics/gravity.js) e [regras de colisão](../../src/domain/collisions/fusion.js). O cálculo de [contact](../../src/domain/collisions/contact.js) encontra o instante do encontro dentro do passo. A simulação atualiza o ambiente até esse instante antes de aplicar os efeitos.
4. [O laboratório](../../src/domain/planets/impacts.js) calcula as consequências físicas. [O renderizador](../../src/rendering/planets/impact-playback.js) interpreta os eventos para desenhar a colisão. [O relatório](../../src/ui/laboratory/impact-report.js) apresenta o resultado.

Para ajustar o momento do contato, comece por `contact` e `tests/collisions.cjs`. Para mudar a apresentação, consulte `impact-playback.js`, `impact-overlay.js` e `tests/impact-cinema.cjs`. Planetas, luas e anéis permanecem iluminados por inteiro em todas as vistas.

## Encontros de estrelas na Gênese

1. Os [atalhos da bancada](../../src/ui/app/stellar-scenarios.js) carregam os [perfis das companheiras](../../data/perfis-binarios.json) usados pelo sistema binário. O comando `stellar-launch` aceita uma nova `companion` com massa e raio solares ou os campos originais de projétil com massa terrestre e raio em km. Os dois formatos compartilham a [mira](../../src/domain/stars/encounter.js), a validação da trajetória e o cálculo do recuo.
2. `predictEncounter` produz o estado do centro após a passagem ou o primeiro contato. A [fusão](../../src/domain/stars/merger.js) é a mesma usada pelo [motor de colisões](../../src/domain/collisions/fusion.js). Se o raio crescer, [predictExpansion](../../src/domain/stars/model.js) verifica os corpos alcançados e incorpora o momento e a massa dos corpos dinâmicos. O relatório separa a massa do projétil das demais capturas. Uma supernova armada parte da massa resultante.
3. O [filme](../../src/ui/app/stellar-merger.js) projeta a órbita relativa em torno do baricentro e desenha as mesmas superfícies da [vista binária](../../src/ui/app/binary-view.js). O [controle de reprodução](../../src/ui/app/stellar-player.js) envia o [comando](../../src/application/commands/stellar.js) uma vez no contato ou na saída da passagem. Quando há supernova, o comando conjunto ocorre no clarão. Repetir, girar ou ampliar a cena preserva o relógio e o estado físico.
4. Uma companheira que segue viagem conserva o identificador gerado por `newCompanion`, a luminosidade e a marca `binary_companion`. O perfil de anã marrom usa `kind: 'star'` para participar da gravidade e do fluxo, com `brown_dwarf: true` para identificar o corpo subestelar. A marca não depende do nome. O [leitor do cenário](../../src/infrastructure/persistence/scenario.js) aceita arquivos anteriores sem essa marca ou sem o resumo opcional `encounter.stellar`.

Consulte os [limites físicos](../astronomia/energia-estelar.md#colisões-estelares-e-anãs-marrons), os [testes do motor](../../tests/stellar-encounters.cjs) e os [testes no Chrome](../../tests/stellar-encounters-browser.cjs).

## Quilonova

O ensaio **Quilonova · fusão estelar** saiu de **Experimentos** porque substituía a estrela em estudo por um par hipotético. O painel `#kilo-action` permanece oculto no [HTML](../../static/index.html). O [teste de navegador](../../tests/kilonova-browser.cjs) o exibe para verificar a sequência. Colisões em órbita livre e cenários salvos continuam usando o mesmo modelo.

Para reaproveitar a sequência em um encontro da estrela selecionada com uma companheira, use as massas dos dois corpos e a posição do contato. Se o motor já registrou a colisão, reproduza apenas a animação. Disparar o comando de fusão novamente duplicaria a emissão.

**Registro do protótipo** — [prévia](../images/quilonova.png) · [celular](../images/quilonova-mobile.png) · [filme](../images/quilonova.mp4) · [emissão azul](../images/quilonova-azul.png) · [emissão vermelha](../images/quilonova-vermelha.png) · [chegadas](../images/chegadas-quilonova.png)

1. O [controle da bancada](../../src/ui/app/kilonova.js) chama [predictKilonova](../../src/domain/stars/kilonova.js) com o [perfil binário](../../data/perfis-binarios.json) ou as massas editadas. A prévia usa uma cópia do centro. No contato, aos cinco segundos de filme, o [reprodutor](../../src/ui/app/stellar-player.js) dispara `kilonova` uma única vez. [mergeNeutronStars](../../src/application/commands/stellar.js) conserva o cenário anterior à primeira intervenção e registra a data da emissão. A [leitura do arquivo](../../src/infrastructure/persistence/scenario.js) recalcula o saldo e a classe do remanescente.
2. Em órbita livre, [closestBinary](../../src/domain/stars/binary.js) pode isolar um par de estrelas de nêutrons para a propagação kepleriana. Quando o periastro alcança a soma dos raios, os passos curtos e a [detecção de contato](../../src/domain/collisions/fusion.js) localizam a fusão. O remanescente recebe a velocidade do baricentro. A [integração](../../src/application/integration.js) registra a emissão no local do impacto, sem criar um experimento ou substituir uma restauração anterior.
3. [trackStellarWorlds](../../src/domain/planets/stellar-energy.js) fixa a distância de cada mundo à origem. A [frente](../../src/domain/stars/front.js) com `kind: 'kilonova'` passa pelos estados 0 a 3, correspondentes à espera, início da luz, chegada rápida e chegada lenta. Os registros de supernova mantêm o formato original e acabam na etapa 2. A [validação](../../src/domain/planets/stellar-validation.js) recalcula todas as chegadas. O carregamento não cria novas emissões.
4. A [evolução térmica](../../src/domain/planets/stellar-evolution.js) integra a [curva retardada](../../src/domain/stars/kilonova-light.js) em cada subintervalo. A média da luz soma-se ao fluxo das estrelas. A integral alimenta `stellar_effects.kilonova_j_m2`, separada de `radiation_j_m2` e `matter_j_m2`. Várias emissões podem coincidir. A luz continua depois da passagem da matéria e da troca da estrela. O passo térmico também encurta quando uma superfície quente perde rapidamente o vapor restante.
5. A [composição do quadro](../../src/ui/app/kilonova-frame.js) separa o relógio da apresentação, o tempo da [espiral](../../src/ui/app/kilonova-orbit.js) e a idade física da emissão. A [nuvem](../../src/ui/app/kilonova-ejecta.js) usa correntes tridimensionais com sementes fixas. A câmera projeta o volume em quatro resoluções, acumula a densidade antes de aplicar a cor e desenha filamentos na resolução da tela. O Canvas 2D serve às duas vistas e à alternativa sem WebGL.

[Hipóteses físicas](../astronomia/quilonova.md) · [Testes de domínio, persistência e worker](../../tests/kilonova.cjs) · [Interação e amostragem de quadros no Chrome](../../tests/kilonova-browser.cjs)

## Desenho da supernova

O [controle da supernova](../../src/ui/app/supernova.js) envia o comando uma vez no clarão, aos três segundos após o início da instabilidade. A [composição dos quadros](../../src/ui/app/supernova-frame.js) usa o tempo da sequência para projetar a [luz e as partículas](../../src/ui/app/supernova-light.js). Assim, uma pausa ou repetição conserva as trajetórias mesmo quando a taxa de quadros varia.

O [gerador de gás](../../src/ui/app/supernova-gas.js) usa ruído com semente fixa para criar três texturas em Canvas 2D durante a instabilidade. A onda, a camada externa e os filamentos internos compartilham os mesmos redemoinhos e se expandem em ritmos diferentes. As texturas ficam em memória para reutilização com ou sem WebGL. O [balanço de massa](../../src/domain/stars/supernova.js) independe dessas escalas visuais.

## Encontros e acreção

A [trajetória da corrente](../../src/domain/stars/stream-orbit.js) parte da superfície com a velocidade relativa da doadora. O integrador de Verlet acompanha uma parcela de referência no campo newtoniano do receptor. Após o primeiro periastro de uma trajetória ligada, o momento angular específico determina a escala do anel. O desenho aproxima a dissipação por uma contração exponencial. O rastro externo usa a trajetória reversa a partir da face distante. A [projeção](../../src/ui/app/feeding-view.js) compartilha o relógio da simulação e usa a câmera de cada vista. As partículas amostram essas curvas a cada quadro, sem gravidade própria ou histórico individual.

A [seleção das correntes](../../src/ui/app/feeding-scene.js) é comum à órbita e à bancada. A prévia de criação usa apenas os componentes propostos. Na reprodução de saltos, a [interpolação](../../src/application/time-playback.js) obtém posição e velocidade da mesma amostra orbital. Perto da circularidade, a espiral começa após cerca de meia volta para evitar que a direção incerta do periastro cause saltos. Após a ruptura, a posição relativa e a velocidade de entrada são reconstruídas a partir do evento salvo. A cauda residual desaparece em três períodos locais sem transferir massa novamente.

A [transferência planetária](../../src/domain/stars/stellar-feeding.js) usa o excesso relativo de raio sobre o lóbulo ao quadrado por tempo dinâmico local. A taxa é ilustrativa e o raio varia com a massa elevada a 0,27 para todos os planetas e luas. O motor credita a parcela ao disco e transfere o momento linear ao receptor. O cálculo de ruptura trabalha com a massa restante. A geometria da corrente não altera esse balanço. Os saltos longos amostram a posição instantânea e podem perder uma passagem breve.

1. A [bancada de buracos negros](../../src/ui/app/black-hole-lab.js) e a supernova compartilham o [controle de reprodução](../../src/ui/app/stellar-player.js). A troca direta e o último quadro do colapso enviam o mesmo comando `stellar`. O comando `black-hole-encounter` continua disponível para compatibilidade com integrações anteriores.
2. A [prévia orbital](../../src/domain/stars/stellar-pair.js) compara o periastro de cada par real com a soma dos raios e o limite de ruptura. Uma passagem aberta em afastamento só conta dentro do limite. A estimativa usa a energia específica atual e a mesma função `massTransfer` empregada na integração. A detecção de contato usa o estado na travessia. A bancada recalcula os avisos durante a evolução, pois os demais corpos perturbam as órbitas.
3. A [acreção](../../src/domain/stars/accretion.js) é compartilhada com os [contatos em órbita livre](../../src/domain/collisions/fusion.js). A massa gravitacional inclui a oferta ligada desde o encontro. O campo opcional `accretion` registra a origem, o instante inicial em dias e as massas em trânsito e no disco em M☉. O modelo resolve analiticamente o retorno e a drenagem, atualiza o horizonte em passos e saltos e incorpora o resíduo ao fim de 1.200 dias. Novas capturas e edições de massa partem da oferta restante. O [leitor de cenários](../../src/infrastructure/persistence/scenario.js) valida esse saldo e o último relatório em `stellar_experiment.blackHole`. O campo `before` preserva o estado anterior ao primeiro experimento.
4. Para um [par de buracos negros](../../src/domain/stars/binary.js) sem contato previsto, a [integração](../../src/application/integration.js) aplica dois meios impulsos externos ao redor da propagação kepleriana do par. A [solução orbital](../../src/core/physics/conics.js) usa variável universal perto da parábola para evitar a perda de precisão em excentricidade próxima de um. O segmento reto entre as posições inicial e final pode cruzar a região de captura mesmo quando a órbita curva passa por fora. Por isso o teste varrido ignora apenas o par propagado nesse passo. Se o periastro alcançar os horizontes, o motor reduz o passo e resolve o contato varrido. Em sistemas com mais de dois buracos negros, apenas o par de menor tempo dinâmico recebe essa propagação especial.
5. O [desenho da lente e do disco](../../src/ui/app/black-hole-light.js) recebe a massa no disco para calcular brilho e extensão aparente. O observatório e a vista orbital consultam a mesma oferta no mesmo tempo simulado. Os cálculos de captura usam as [escalas físicas](../astronomia/buracos-negros.md).

Use [os testes de dinâmica e persistência](../../tests/black-hole.cjs) para conferir os limites, o saldo de massa, os encontros repetidos e a restauração. O [teste no Chrome](../../tests/black-hole-browser.cjs), chamado por `node tests/browser.cjs`, compara os resultados instantâneo e cinematográfico e amostra os pixels da lente e do plasma durante o colapso.

## Evolução estelar

[A sequência de fases](../../src/domain/stars/aging.js) calcula as razões de raio e temperatura entre a fase aplicada e a escolhida. A prévia e o comando `stellar` usam `predictAging` e passam pelos mesmos limites de `predictExperiment`. A expansão resolve contatos nas posições atuais. O motor registra a nova exposição dos mundos sem integrar órbitas por milhões de anos.

O campo opcional `stellar_experiment.progress` guarda a porcentagem aplicada. Cenários sem esse campo começam em zero. O controle pode recuar na prévia até o valor salvo. A restauração completa usa o mesmo estado inicial dos outros experimentos. Os [testes estelares](../../tests/stellar.cjs) comparam o avanço direto e a retomada.

A [alimentação contínua](../../src/domain/stars/stellar-feeding.js) usa a separação instantânea nos passos e saltos. Cada doadora alimenta o receptor de maior taxa. O disco acumula até frações inferiores à precisão das massas gravitacionais. O cenário preserva o resíduo em `pending` e o total recebido em `fed`.

A [resposta da doadora](../../src/domain/stars/donor.js) usa a [escala térmica](../astronomia/buracos-negros.md#alimentação-contínua) e limita cada salto pela massa disponível até o desprendimento do lóbulo instantâneo. Na sequência principal, o raio e a luminosidade variam como potências da razão entre massas. A temperatura resulta da luminosidade e da área. Como o catálogo não fornece o interior estelar, o jogo trata como gigante uma estrela com raio de pelo menos `4 M^0,8` em unidades solares. O cenário guarda a massa de início do transbordamento em `giant_initial_mass`. A luminosidade permanece constante durante a remoção do envelope. Abaixo de 2 M☉ iniciais, o núcleo representa 40% da massa até 0,4 M☉. Nas demais gigantes representa 30%. Ao atingir esse limite, a fotosfera passa diretamente a um estado quente representativo. As frações, os raios e as temperaturas são ilustrativos. Edições físicas e fusões reiniciam essa classificação.

O teto acumulado de `MAX_SCENARIO_DAYS` é compartilhado pelos saltos, pelo cenário salvo e pelas datas de impactos, detritos e sistemas da galáxia. Em 1 bilhão de anos julianos, a resolução de um número de 64 bits em dias é cerca de 5,27 segundos. O limite por salto continua em 10 milhões de anos. O [teste de saltos](../../tests/million-years.cjs) confere a reabertura no teto e a rejeição do salto seguinte.

## Cadastro de pares e trios

Para cadastrar vários grupos com um marcador por sistema, copie o registro de [Sirius](../astronomia/catalogo-expandido.md#sirius) na lista `multiple_systems` do [catálogo](../../data/star_catalog.json). Cada objeto descreve um sistema.

1. Use em `star_id` o ID estável de uma entrada de `stars`. Para uma estrela nova, inclua também a posição e os dados do marcador em `stars`. Confira a identificação física antes de vincular o grupo. Preencha `name`, `note`, `source_url` e `epoch_year` em anos julianos.
2. Em `components`, informe A e B com nome, cor hexadecimal, massa, raio e luminosidade em unidades solares. Para um trio acrescente C no mesmo formato.
3. Em `inner_ab`, use o período em anos, a excentricidade, o ano do periastro e os três ângulos em graus conforme Sirius. Para um trio, acrescente `outer_ab_c` no mesmo formato, relativo ao baricentro de A+B. Use a mesma referência para as duas órbitas. O [motor](../../src/domain/stars/centauri.js) calcula semieixos, posições e velocidades.
4. Rode `node tools/validar-multiplos.cjs` para conferir o lote e `node build_offline.cjs` para publicar os dados no jogo local. A montagem também valida o lote. A busca, o filtro e a entrada no sistema usam o cadastro automaticamente.

Para pares com planetas em A, use [Gamma Cephei](../astronomia/catalogo-expandido.md#gamma-cephei) como modelo. Defina `"planet_host": "A"` e use o mesmo `star_id` em `multiple_systems` e `planetary_systems`. O [validador](../../tools/validar-multiplos.cjs) confere a massa, o raio e a luminosidade de A nos dois registros. A simulação calcula primeiro o baricentro de A e seus planetas. A órbita do par inclui essa massa total. O simulador gira e desloca posições e velocidades do grupo local em conjunto, mantendo os IDs planetários e a órbita relativa. O destino conta uma vez no mapa.

Para trios com planetas em C, use `"planet_host": "C"` como em [Gliese 667](../astronomia/catalogo-expandido.md#gliese-667). Repita em C as propriedades da hospedeira e inclua `outer_ab_c`. O sistema local de C e seus planetas é transladado em conjunto. A vista usa o baricentro desse grupo para traçar a órbita externa. Na visão geral sem escala real, a ampliação do par é permitida quando a razão entre os apoastros externo e interno chega a dez. A câmera acompanha C ao aproximar o zoom e projeta A e B no céu conforme a distância. O marcador galáctico preserva a posição e a classe espectral de C.

Sem `planet_host`, o formato aceita pares e trios hierárquicos sem planetas cadastrados. O validador rejeita marcadores repetidos, ausentes ou vinculados a Alfa Centauri. Ele não comprova associação gravitacional nem estabilidade a longo prazo. Alfa Centauri mantém o formato histórico com três marcadores e planetas de C.

## Sistemas binários

O [modelo do par](../../src/domain/stars/stellar-pair.js) serve à prévia e ao [comando de criação](../../src/application/commands/stellar-binary.js). O baricentro recebe os vetores originais da estrela central. Cada componente recebe uma fração da separação e da velocidade relativa proporcional à massa da outra. A companheira, inclusive quando é um buraco negro ou uma estrela de nêutrons, entra como corpo dinâmico com `binary_companion: true`. Essa marca preserva o comportamento de arquivos antigos que já tinham várias fontes de radiação. Os [perfis iniciais](../../data/perfis-binarios.json) são exemplos editáveis.

A [integração](../../src/application/integration.js) reutiliza a propagação kepleriana do par entre dois meios impulsos externos. A gravidade de cada estrela atua separadamente nos planetas. Se o periastro atingir o limite de contato ou de ruptura por marés, o motor retoma a integração adaptativa com contato varrido. A representação do [par e das trajetórias](../../src/ui/app/binary-view.js) compartilha o mesmo estado com a vista orbital. Os [limites dos saltos em anos](../astronomia/energia-estelar.md#sistemas-binários) também valem na reprodução e no worker.

O [relógio adaptativo](../../src/ui/app/clock.js) usa as órbitas de Jacobi de `stellarSystem` para limitar os dias simulados por segundo real. Para cada órbita, considera o menor valor entre o período osculante e o tempo de uma volta à velocidade angular instantânea. Divide esse valor por 24 segundos e pondera o limite pela visibilidade na câmera orbital. Na bancada ao vivo, aplica o limite integral sem depender do zoom da vista orbital. A prévia não acrescenta corpos ao cálculo.

Em Alfa Centauri, a [vista do trio](../../src/ui/app/centauri.js) usa a posição e a velocidade do baricentro de Próxima e seus planetas para traçar a elipse externa. Assim, o movimento reflexo de Próxima não altera o tamanho aparente da elipse a cada órbita planetária. A integração mantém os cinco corpos separados. Na visão geral, o relógio considera a ampliação visual do par A+B e mede o tamanho das órbitas de b e d em relação a Próxima. Os planetas só reduzem o ritmo quando suas órbitas ficam visíveis.

Os dois controles de velocidade compartilham uma escala logarítmica de 0,1 a 1.000 dias/s. Para cenários com até oito corpos, a reprodução permite um lote de 1.600 passos por 30 dias solicitados, até cinco lotes em 150 ms. O limite evita trabalho ilimitado em órbitas curtas. O avanço pode ficar abaixo do solicitado quando o orçamento de passos se esgota.

O comando `stellar-binary-impact` grava um ponto de restauração em `stellar_experiment.beforeBinaryImpact`, sem experimento aninhado. O [leitor](../../src/infrastructure/persistence/scenario.js) verifica o sistema, a data e a existência das duas estrelas antes de aceitar o estado. O primeiro `stellar-undo` consome essa cópia e o seguinte usa `before`. Os testes cobrem [dinâmica e persistência](../../tests/stellar-binary.cjs) e [interação no Chrome](../../tests/stellar-binary-browser.cjs).

### Sistemas múltiplos

O comando `stellar-binary` pode ser repetido. `stellarSystem` ordena a primária e as companheiras marcadas pelo número de inclusão. `predictBinary` aplica o mesmo deslocamento e a mesma variação de velocidade às estrelas anteriores. Isso preserva seus vetores relativos, o movimento do baricentro e o estado dos planetas e luas. A validação inclui os contatos, os limites de uma fusão e o espaço para corpos dinâmicos. O identificador da nova fonte leva em conta o histórico de exposição dos mundos.

Na [integração em dias](../../src/application/integration.js), o [par de menor tempo dinâmico](../../src/domain/stars/binary.js) é escolhido pela menor razão entre o cubo da distância e a soma das massas. Apenas a força mútua desse par é tratada na propagação kepleriana. Os demais pares participam da soma direta das acelerações. Com três ou mais estrelas, o passo limita a fase circular desse par a cerca de 0,05 radiano, sujeito ao limite numérico do integrador.

A [bancada](../../src/ui/app/stellar-binary.js) usa a ordem de inclusão para escolher a órbita exibida e o período dos botões. O foco deixa intactos o cálculo das forças e a soma dos fluxos. Os [saltos em anos](../../src/application/time-jump.js) resolvem as órbitas de fora para dentro com [baricentros intermediários](../astronomia/energia-estelar.md#sistemas-múltiplos). Esses pontos existem apenas durante o cálculo. O [teste de sistemas múltiplos](../../tests/stellar-multiple.cjs) compara as acelerações com uma soma newtoniana independente e verifica a restauração de todo o grupo.

## Energia e temperatura dos mundos

1. O [modelo estelar](../../src/domain/stars/model.js) calcula a luminosidade e a irradiância a partir das posições em três dimensões. [incidentRadiation](../../src/domain/stars/radiation.js) identifica as fontes por tipo e soma os fluxos em W/m². As [hipóteses físicas](../astronomia/energia-estelar.md) valem para a prévia, o clima e os saltos.
2. Após a primeira intervenção, [LocalSimulation](../../src/application/simulation.js) chama [trackStellarWorlds](../../src/domain/planets/stellar-energy.js). Um mundo sem ambiente recebe uma temperatura inicial calculada com a luz anterior à mudança, inclusive se for uma lua que o jogador nunca abriu. A cópia para desfazer permanece intacta. A [prévia](../../src/ui/app/stellar-energy.js) troca as fontes apenas para a leitura, preservando a temperatura e o histórico.
3. A [integração](../../src/application/integration.js) amostra o clima aproximadamente a cada dia, nos contatos e no fim do avanço. Nas órbitas rápidas em torno de fontes luminosas, encurta esse intervalo para cerca de quatro passos gravitacionais do par. Isso permite amostrar várias fases até em órbitas de um dia. A [evolução de cada mundo](../../src/domain/planets/evolution.js) usa a média dos fluxos no início e no fim do intervalo para somar a energia incidente e alimentar o [clima](../../src/domain/planets/climate.js). Apenas o cálculo térmico inclui o albedo, os ajustes de luz e o calor interno. O gráfico reutiliza as últimas 180 amostras do clima.
4. Nos [saltos em anos](../../src/application/time-jump.js), o motor divide o tempo em 100 intervalos e fornece a média orbital apenas para a fonte principal quando a órbita é elíptica. As outras contribuições vêm das posições de cada intervalo. Salto direto, reprodução e worker usam os mesmos cálculos. Em órbitas muito curtas, o avanço em dias da bancada pode solicitar mais lotes de integração. Se atingir o limite de trabalho, o painel informa a duração efetiva.
5. O campo opcional `environment.stellar_exposure` guarda o início em dias, a temperatura inicial em K e as energias em J/m². A chave de cada fonte combina identificador e tipo. Quando o Sol vira um buraco negro, por exemplo, a energia solar já recebida passa para `past_j_m2`. Assim o arquivo conserva a soma sem crescer a cada substituição. A [validação](../../src/domain/planets/validation.js) verifica limites, data e duplicatas. Cenários antigos com experimento em curso iniciam a contagem na data salva.

O [teste do motor](../../tests/stellar-energy.cjs) compara o avanço mensal e os passos diários, mede duas fontes e confere a restauração. O [teste da bancada no Chrome](../../tests/stellar-energy-browser.cjs) verifica a prévia, a seleção de mundos, os avanços e a curva antes e depois da reabertura.

### Consequências e histórico por corpo

- [trackStellarWorlds](../../src/domain/planets/stellar-energy.js) recebe os corpos anteriores apenas ao executar um comando estelar. As [frentes](../../src/domain/stars/front.js) guardam distância na emissão, massa ejetada, horários em dias e fase. A [evolução](../../src/domain/planets/stellar-evolution.js) divide cada intervalo nas chegadas e nos retornos de material. A resposta térmica usa subpassos de aproximadamente 2% da temperatura, limitados a 768 por intervalo. Os instantes de mudança de fase da água e da crosta têm a resolução da amostragem do clima.
- A [superfície](../../src/domain/planets/stellar-surface.js) atualiza o inventário, a massa, a fração máxima de fusão e a sobrevivência. A [fragmentação](../../src/domain/planets/stellar-debris.js) ocorre depois de percorrer os mundos, em ordem temporal. A massa das luas dinâmicas passa ao monopolo do planeta com conservação do momento linear. Luas de catálogo continuam sem contribuição à gravidade coletiva. A integração renova as acelerações após mudanças de massa.
- O campo opcional `environment.stellar_effects` conserva a referência inicial, totais perdidos, pulsos, início da fuga, anéis e luas fragmentadas. O [histórico](../../src/domain/planets/stellar-history.js) registra pares de valores por grandeza e retém até 64 eventos, separadamente das 180 amostras térmicas. A [validação](../../src/domain/planets/stellar-validation.js) recalcula os horários de chegada e verifica a fase de cada frente. Arquivos antigos iniciam os novos registros ao carregar, sem repetir explosões passadas.
- O [painel](../../src/ui/app/stellar-effects.js) lê o mesmo estado do motor. A câmera usa o renderizador planetário e mantém a imagem em pausa até mudar a cena. O [cinturão](../../src/rendering/planets/stellar-belt.js) usa o relógio simulado e dois passes, à frente e atrás do globo, também em [Canvas 2D](../../src/rendering/planets/stellar-canvas.js). [Testes do motor](../../tests/stellar-effects.cjs) · [Testes no navegador](../../tests/stellar-effects-browser.cjs).

## Dependências e estado

- **Núcleo** — `core/` contém cálculos, validação e unidades. A física orbital usa unidades astronômicas, dias e massas solares. Os raios dos corpos usam quilômetros. Os modelos de clima em `domain/planets/` também utilizam grandezas do Sistema Internacional.
- **Domínio** — `domain/` usa o núcleo e as regras dos próprios modelos. Os arquivos `inputs.js` declaram os acessos aos perfis, ao catálogo e ao mapa de água. As entradas do navegador configuram esses acessos quando o script é carregado. Os dados podem chegar depois da inicialização.
- **Aplicação** — `createSimulation` recebe o estado inicial, os modelos e o relógio. Cada instância de `LocalSimulation` possui seu próprio cenário. Ao carregar um arquivo, [parseScenario](../../src/infrastructure/persistence/scenario.js) valida o conteúdo antes da atualização do cenário ativo.
- **Interface** — [startApplication](../../src/ui/app/app.js) cria os controladores e passa a cada um os grupos de estado e as funções que ele usa. As funções chamadas por eventos posteriores podem apontar para controladores criados mais adiante. [O estado da tela](../../src/ui/app/state.js) guarda uma cópia do cenário em `simulationSession.snapshot`. As mudanças físicas passam pela fila de comandos. O laboratório cria seu [próprio estado de sessão e prévia](../../src/ui/laboratory/state.js).
- **Renderização** — [PlanetRenderer](../../src/rendering/planets/planet-renderer.js) mantém a interface usada pelas telas e delega o desenho às camadas. A galáxia e os planetas consultam os serviços disponíveis por [services.js](../../src/infrastructure/browser/services.js). A disponibilidade pode mudar conforme os recursos são carregados.
- **Integração** — as entradas em `infrastructure/browser/` preservam as interfaces `window.Orbita…` que ligam scripts carregados em etapas. [A montagem offline](../../build_offline.cjs) inclui os mesmos modelos de física nos dois workers. O gancho opcional `onOrbitaReady` permite aos testes e à ferramenta de prévias acessar a instância da tela.

## Quem lê e altera o estado

Cada chamada de [startApplication](../../src/ui/app/app.js) cria um motor, uma fila de comandos, os grupos de [estado da interface](../../src/ui/app/state.js), o mapa de sistemas visitados e os renderizadores. O isolamento de sessões cobre instâncias de simulação e seus recursos. A página mantém uma interface por documento.

| Dados | Quem altera | Quem consulta | O que acontece ao salvar ou carregar |
| --- | --- | --- | --- |
| Corpos, tempo, época, velocidade, referencial e impactos | [LocalSimulation](../../src/application/simulation.js) aplica comandos, integra órbitas e resolve contatos | Física, catálogo, laboratório e modelos de progressão | Fazem parte do cenário v1. A importação abre em pausa. O comando interno `resume` mantém a pausa e o motor informados pelo cálculo de tempo. |
| Clima e civilização de cada corpo, projetos e expedições | Laboratório e modelo interestelar durante comandos e avanços | Painéis do laboratório, estratégia, galáxia e renderização | Os ambientes acompanham os corpos. A progressão `interstellar` do sistema ativo acompanha a troca de sistema. |
| Alfa Centauri | [Condições iniciais](../../src/domain/stars/centauri.js) em coordenadas de Jacobi, com translação conjunta de Próxima e dos planetas. O motor reconhece A como primária e B e C como companheiras do laboratório. | A [entrada](../../src/ui/app/centauri.js) mantém a chave de Próxima e só inicializa o trio em novas visitas. A [cena](../../src/ui/app/scene.js) aplica a mesma ampliação às órbitas internas e aos marcadores selecionáveis. O [teste](../../tests/centauri.cjs) verifica a integração e a persistência. |
| Câmera e céu de sistemas múltiplos | [Enquadramentos](../../src/ui/app/stellar-views.js) identifica hospedeiras pela mesma referência orbital dos traçados. Planetas associados ao baricentro não são atribuídos a uma estrela individual. | A [cena](../../src/ui/app/scene.js) e o [Observatório](../../src/ui/app/observatory.js) projetam as posições correntes com os [marcadores celestes](../../src/rendering/planets/stellar-sky.js). O fluxo relativo depende da luminosidade e do inverso do quadrado da distância. O tamanho mínimo e o halo são ilustrativos. |
| Sistemas visitados e relógio galáctico | [Controlador da galáxia](../../src/ui/app/galaxy.js) guarda o sistema anterior e ajusta a diferença de tempo | Navegação, calendário e exportação | A exportação anexa `exploration` a uma cópia. A importação valida cada sistema em um motor separado. |
| Cópia de apresentação e quadros de replay | [Controlador da simulação](../../src/ui/app/simulation.js) publica o retorno de `request`. Relógio e cena interpolam quadros durante o replay | Interface, câmera, laboratório e renderizadores | A exportação pede uma cópia ao motor pela fila. Quadros intermediários ficam na tela. |
| Câmera, seleção, zoom, ponteiros e velocidade adaptativa | Navegação, observatório, cena e relógio | Projeção, desenho e cálculo da taxa de reprodução | Permanecem na sessão. A câmera pode limitar o avanço por segundo sem editar posições, velocidades orbitais ou a velocidade manual. |
| Experimentos e histórico de desfazer | [Sessão do laboratório](../../src/ui/laboratory/session.js) e controles de impacto guardam cópias anteriores | Botão de desfazer e relatório | Desfazer usa `load` com `keepLabUndo` e restaura pausa e velocidade por `control`. Uma carga comum ou reinício limpa a pilha após a validação. |
| Marés | O comando `tides` valida os valores do laboratório no motor da sessão | Integrador, relógio, cópia do renderizador e motores auxiliares | Preferência da sessão, mantida entre cenários. Cada comparação recebe os valores vigentes ao começar. |
| Dados derivados e recursos gráficos | Motor, cena, comparação e renderizadores | Inspetor, projeção e desenho | Energia, catálogo orbital, revisão e identificação do motor podem ser recalculados ou atualizados mesmo quando aparecem no JSON. Trilhas, projeções, efeitos, texturas e buffers ficam fora do cenário. |

### Fila, workers e troca de cenário

A interface envia [comandos tipados](../../src/types/commands.d.ts) por `api`. A fila serializa as operações de cada sessão. Um erro chega ao solicitante e libera a fila para o próximo pedido. O estudo de impactos usa um [motor próprio para cada encontro](../../src/application/impact-encounter.js).

O [relógio](../../src/ui/app/clock.js) envia uma cópia ao [worker de tempo](../../src/infrastructure/workers/time-worker.js) ou usa outro motor local. A reprodução confirma cada quadro para limitar a fila. Pular a animação mantém o cálculo. Ao solicitar `load` ou `reset`, a sessão invalida saltos anteriores, cancela o avanço pendente e libera a espera pelo quadro. A geração é conferida antes de iniciar e antes de aplicar o resultado. O encerramento libera o timer, o worker, a URL e a rotação temporária. Mensagens tardias são ignoradas.

A [comparação orbital](../../src/application/comparison.js) mantém uma referência independente e só retém a atualização pendente mais recente. Encerrar a comparação descarta a pendência e impede que respostas ou erros tardios retomem o cálculo. Uma troca de cenário também invalida trilhas, órbitas e alvos de clique, mesmo quando os identificadores dos corpos coincidem.

Após reconstruir os scripts, execute `node tests/local-engine.cjs`, `node tests/comparison.cjs`, `node tests/time-replay.cjs` e `node tests/ui-earth.cjs` para verificar o isolamento, a troca de cenário, a reprodução e o histórico do laboratório.

## Onde alterar cada comportamento

| Comportamento | Módulos |
| --- | --- |
| Órbitas e catálogo | [integration.js](../../src/application/integration.js) integra os passos curtos e aplica os contatos em ordem cronológica. [time-jump.js](../../src/application/time-jump.js) resolve encontros pendentes antes dos saltos longos. Ambos atualizam os satélites e detritos por [catalog.js](../../src/application/catalog.js). |
| Projeção da galáxia | [camera.js](../../src/rendering/galaxy/camera.js) calcula o enquadramento e a perspectiva. [GalaxyRenderer](../../src/rendering/galaxy/galaxy-renderer.js) usa a mesma projeção para pontos individuais e lotes de estrelas e coordena o desenho do [buraco negro](../../src/rendering/galaxy/black-hole.js), dos [brilhos](../../src/rendering/galaxy/stellar-glow.js) e dos [rótulos](../../src/rendering/galaxy/labels.js). |
| Seleção e apresentação | [selection.js](../../src/ui/app/selection.js) resolve cliques sobrepostos. [body-visibility.js](../../src/ui/app/body-visibility.js) e [body-labels.js](../../src/ui/app/body-labels.js) controlam a visibilidade dos corpos e nomes. O [painel galáctico](../../src/ui/app/galaxy-panel.js) atualiza o DOM com os resultados da [busca](../../src/ui/app/galaxy-catalog.js) e a [descrição do astro](../../src/ui/app/galaxy-description.js). |
| Gênese | [genesis.js](../../src/ui/genesis.js) recebe os comandos de reprodução. A [sequência temporal](../../src/ui/genesis/timeline.js) prepara os dados de cada quadro para a [cena](../../src/ui/genesis/scene.js) e o [painel](../../src/ui/genesis/panel.js). A repetição interpola o relógio gravado sem disparar outra colisão. |

Execute `node tests/responsibilities.cjs` para conferir projeções, seleção, desenho, repetição, ordem dos contatos e órbitas diretamente nos módulos, sem navegador.

## Acrescentar um módulo

Crie o arquivo na camada responsável pela regra, exporte a função e importe-a no consumidor. O Rollup percorre o grafo de importações. Um novo módulo interno dispensa alterações no HTML. Se precisar de um script carregado separadamente, registre a entrada em [browser-sources.cjs](../../tools/browser-sources.cjs) e defina sua etapa em [index.html](../../static/index.html). A montagem detecta ciclos, importações não resolvidas e arquivos JavaScript sem entrada.

Execute `node tests/modules.cjs` para verificar as direções de importação e a independência da física. Em seguida, `npm test` verifica os tipos, reconstrói os scripts e testa também o navegador simulado e os workers. Para gerar as duas edições, use `npm run build -- --portable`.

## Contratos de dados

O [tsconfig.json](../../tsconfig.json) inclui todos os arquivos JavaScript de `src/`. O TypeScript lê as anotações JSDoc e infere os demais tipos com `checkJs`. A opção `noEmit` deixa a geração dos scripts a cargo do Rollup. As declarações `.d.ts` e os exemplos de tipos ficam fora do jogo.

| Arquivo | Quando editar |
| --- | --- |
| [simulation.d.ts](../../src/types/simulation.d.ts) | Ao mudar corpos, órbitas, clima, civilização, eventos, expansão interestelar ou cenários. |
| [rendering.d.ts](../../src/types/rendering.d.ts) | Ao mudar as opções do renderizador. |
| [commands.d.ts](../../src/types/commands.d.ts) | Ao alterar os dados que a interface envia para a simulação ou criar uma ação do laboratório. |
| [browser.d.ts](../../src/types/browser.d.ts) | Ao expor serviços e catálogos nas entradas do navegador e dos workers. |
| [contracts.ts](../../tests/types/contracts.ts) | Ao incluir exemplos que devem compilar e casos inválidos que devem continuar sendo rejeitados. |

Ao adicionar um comando, declare a entrada em `CommandData` e implemente o caso correspondente em [LocalSimulation.request](../../src/application/simulation.js). A união `SimulationCommand` associa cada nome ao formato dos argumentos. Por exemplo, `simulation.request('time-jump', { years: 10 })` avança anos e `simulation.request('lab-step', { days: 10 })` avança dias.

Use as unidades do contrato na fronteira correta. O comando de criação recebe massa em massas terrestres e velocidade em km/s. [addBody](../../src/application/commands/add-body.js) converte esses valores para massas solares e UA por dia. A posição em UA e a velocidade têm três componentes. Para transformar um vetor mantendo o tamanho conhecido pelo compilador, use [mapVector](../../src/core/math/vectors.js).

Execute `npm run typecheck` durante a edição e `npm run check` para a verificação completa. O comando chama `npm test`, cujo `pretest` executa a verificação de tipos uma única vez. Nos testes de tipos, `@ts-expect-error` também faz a verificação falhar se uma entrada inválida passar a ser aceita. O comando direto `node tests/run.cjs` continua disponível para executar apenas as suítes de comportamento.

Além da análise geral, [tsconfig.strict.json](../../tsconfig.strict.json) ativa o modo estrito para `src/core/`, `src/application/commands/` e suas dependências. Ele rejeita parâmetros com `any` implícito e exige tratamento de valores que podem ser `null` ou `undefined`. As opções gráficas ficam separadas para que os contratos da física não importem o renderizador. Para ampliar a cobertura, inclua novos módulos no projeto estrito e corrija os diagnósticos. Mantenha a validação de dados externos em tempo de execução. Por exemplo, [parseScenario](../../src/infrastructure/persistence/scenario.js) verifica arquivos de usuários e preenche campos ausentes nos cenários antigos antes de atualizar a simulação.

## Código sem uso

O [Knip](../../knip.config.js) lê as mesmas entradas de navegador e workers que o [Rollup](../../tools/browser-sources.cjs). O script de montagem vem de `package.json`. Os testes carregados por nome e as ferramentas executadas diretamente, incluindo as prévias, têm entradas próprias. Ao criar um novo executável, confira se ele está coberto antes de avaliar os resultados de `npm run unused`. Verifique também os consumidores externos e as chamadas dinâmicas antes de remover uma exportação.

### Escolha dos testes

Execute verificações que abrem um navegador somente a [pedido explícito do usuário](../../AGENTS.md#testes-no-navegador). Essa regra também vale para medições de desempenho e testes WebGL no navegador. Os testes em Node e em EGL/GLES sem navegador seguem os critérios habituais.

O [executor](../../tests/run.cjs) mantém a ordem das suítes e aceita uma categoria opcional. Os comandos anteriores continuam válidos, inclusive a execução direta de cada arquivo.

| Categoria | Comando | O que verifica |
| --- | --- | --- |
| Unitários | `node tests/run.cjs unit` | Regras isoladas, projeções e interpolação |
| Integração | `node tests/run.cjs integration` | Motor, persistência, comandos e interface simulada |
| Navegador | `npm run test:browser` | Reconstrói as duas edições, abre cada HTML por `file://`, pausa, consulta os dois workers, baixa o JSON, recarrega a página e importa o arquivo |
| Regressão visual | `node tests/run.cjs visual` | Contratos de desenho, texturas e efeitos com APIs simuladas |
| Regressão visual com GPU | `bash tests/gpu-render.sh` | Pixels do shader em EGL/GLES, incluindo `gpu-lighting.cjs`. Para `gpu-aftermath.cjs`, use `ORBITA_AFTERMATH_ONLY=1`. O teste `galaxy-gpu.cjs` usa WebGL no navegador |
| Desempenho | `node tests/run.cjs performance` | Cargas de dez milhões de anos e catálogo ampliado. Informa o tempo de cada suíte, incluindo preparação e asserções, sem limite dependente da máquina |

O teste de navegador usa Playwright Core com o Chrome instalado ou um Chromium indicado por `CHROME_BIN`. Para executar só a matriz de iluminação, use `ORBITA_LIGHTING_ONLY=1 bash tests/gpu-render.sh` com Python 3 e EGL/GLES. Cada enquadramento compara os pixels com o Sol à frente, invertido e ausente. As vistas variam orientação e zoom. Na Lua e em Saturno, os pixels devem ser idênticos nas três condições solares. Na Terra, reflexos, atmosfera e luzes urbanas variam. O teste exige perda de brilho inferior a 10% em cada quadrante em relação à imagem sem Sol, sem compensar perdas com pontos mais claros. A diferença de área iluminada entre resoluções deve ficar abaixo de três pontos percentuais em cada metade da imagem. O teste verifica separadamente a presença das faixas externas de Saturno.

`npm run test:coverage` usa o V8 do Node 24 para listar linhas, ramificações e funções por módulo de `src/` carregado diretamente. O relatório exclui código empacotado executado em máquinas virtuais, Chrome e GPU. Módulos ausentes do relatório precisam de inspeção separada. Use a coluna de linhas descobertas para escolher novos cenários de teste.

Em [conservation.cjs](../../tests/conservation.cjs), a órbita circular de dois corpos de 0,5 massa solar a 1 UA de separação tem energia total −G/8. As 32 amostras limitam o erro relativo a 10⁻⁹ e o erro absoluto do momento linear a 10⁻¹⁵ massas solares · UA/dia por eixo. O integrador usa passos de até 0,25 dia. O retorno admite 3 × 10⁻⁵ UA na direção tangencial e 10⁻⁷ UA na radial para acomodar o erro de fase. Na fusão frontal idealizada sem ejeção, a energia mecânica diminui. A massa e o momento devem permanecer constantes dentro de 10⁻²⁵ massas solares e 10⁻²³ massas solares · UA/dia por eixo, respectivamente.

## Entrada atmosférica

A cena e o observatório usam [meteorFrame](../../src/rendering/planets/projectiles.js) para projetar o meteoro do laboratório em relação ao alvo com atmosfera. A orientação segue o vetor relativo no referencial do globo. A distância entre superfícies usa uma escala visual fixa por lançamento. Um raio na tela corresponde ao percurso estimado em um segundo ao observar o projétil pela primeira vez. No contato, a distância entre superfícies zera e a projeção coincide com o local do clarão.

O rastro segue o deslocamento projetado, incluindo a rotação aparente. Em [meteors.js](../../src/rendering/planets/meteors.js), o eixo local da cauda aponta contra esse deslocamento. O desenho reutiliza gradientes radiais em elipses para o gás e as fagulhas. A posição de cada partícula depende do tempo absoluto, sem acumular quadros.

O brilho combina o [modelo isotérmico](../../src/domain/planets/atmospheric-entry.js) com uma antecipação visual gradual no trecho final. Não é uma medição da temperatura ou da altitude de ignição. A [apresentação do impacto](../../src/rendering/planets/impact-playback.js) descarta a escala ao remover o projétil e inicia o clarão sem repetir a aproximação.

## Publicação no GitHub Pages

O [workflow](../../.github/workflows/check.yml) usa a origem **GitHub Actions** em **Settings → Pages**. A etapa de verificação executa apenas os testes unitários com `node tests/run.cjs unit`. Os testes de navegador continuam disponíveis sob demanda, fora do workflow.

Em pushes na `main`, a montagem portátil cria `dist/index.html` e verifica o limite de tamanho. O Actions envia apenas o conteúdo de `dist/` ao Pages. Só o job de publicação recebe permissão de escrita no Pages e de emissão de token OIDC. Ele aguarda a publicação anterior e confere o commit atual da branch para evitar que uma execução atrasada publique uma versão antiga.
