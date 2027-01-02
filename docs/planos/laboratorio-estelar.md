# Laboratório Estelar

**Em andamento** · [Roadmap](../roadmap.md) · [Documentação](../README.md)

**Próxima tarefa** — Adicionar combustível à estrela selecionada, apagá-la e reacendê-la artificialmente.

Plano de desenvolvimento para experimentar com o Sol e as estrelas dos sistemas extrasolares. A ideia é escolher uma estrela, provocar um evento, acompanhar as consequências e poder voltar ao cenário anterior para testar outra hipótese.

**Estado atual** — Etapas 1 a 5 concluídas e etapa 6 em andamento, com 38 de 47 itens verificados. Restam um experimento na etapa 6 e oito verificações gerais de qualidade.

As caixas abaixo indicam trabalho planejado. Marcar cada item depois de verificar o comportamento no simulador.

## Seleção em sistemas múltiplos

Em 02/01/2027, a bancada passou a abrir com Experimentos fechado e a preservar a estrela escolhida ao alternar a aba. O comando de edição recebe o identificador da estrela e assume a principal em cenários antigos. O histórico de desfazer continua comum ao sistema. Os experimentos de órbita e colisão que usam a principal ficam disponíveis nela.

O teste de interface em Node em `tests/ui-earth.cjs` abriu a bancada em cada componente de Alfa Centauri, alternou a aba, alterou somente a massa selecionada e desfez a edição. Uma verificação adicional de gravação e leitura preservou o alvo em Próxima e rejeitou um planeta como alvo.

## Tipo atual e saltos longos

Em 02/01/2027, a revisão ampliou o tempo acumulado e passou a identificar a [classe da estrela alterada](../astronomia/energia-estelar.md#ajustes-da-sequência-principal). A próxima tarefa da etapa 6 permanece a mesma.

- [x] Avançar além de 27,38 milhões de anos, salvar e retomar um sistema binário. Em `tests/stellar-binary.cjs`, a 0,026 UA de um buraco negro de 100 M☉, o Sol passou de 0,77045 para 0,73866 M☉ entre 30 e 40 milhões de anos. A 0,06 UA, uma estrela de 0,75977 M☉ permaneceu com a mesma leitura em cinco casas apesar do vento.
- [x] Conferir a prévia de anã laranja com 4.894,8 K, a classificação após reabertura e a restauração do Sol. Em `tests/million-years.cjs`, um cenário iniciado em 990 milhões de anos chegou a 1 bilhão, reabriu e rejeitou um salto além do teto. Passaram a montagem offline, a verificação de tipos, o Prettier e as 59 suítes de `node tests/run.cjs`. Sem testes no navegador.

## Transferência de massa para buracos negros

Em 02/01/2027, o objetivo foi corrigir a perda acelerada do Sol e distinguir as respostas das estrelas. A [referência térmica e seus limites](../astronomia/buracos-negros.md#alimentação-contínua) e os [exemplos de transferência](../manual/README.md#buracos-negros-e-captura-de-matéria) complementam a bancada. A próxima tarefa da etapa 6 permanece a mesma.

- [x] Substituir o limite diário pela escala térmica. Em mil anos, o Sol conserva mais de 99,9999% da massa nos pares circulares isolados de 100 M☉ a 0,04 UA e 147,56 M☉ a 0,04811 UA.
- [x] Conferir a resposta de anãs, estrelas solares, intermediárias e massivas, gigantes e supergigantes, a conservação da massa e a persistência do núcleo em `tests/stellar-binary.cjs`. Em um ensaio adicional com os comandos do simulador, a gigante de 80 R☉ a 2,7 UA expôs o núcleo após saltos de 100 e 500 anos. A 2,1 UA apareceu risco de ruptura e o salto seguinte foi bloqueado.
- [x] Conferir a taxa anual e o destino possível no painel. Passaram as 59 suítes de `node tests/run.cjs`. Após detalhar os destinos, passaram novamente a montagem offline, a verificação de tipos e `node tests/ui-earth.cjs`. Prettier conferido. Sem testes no navegador.

## Ritmo das órbitas estelares

Em 01/01/2027, o [tempo adaptativo](../tecnica/arquitetura.md#sistemas-binários) passou a limitar a reprodução das órbitas estelares na bancada e na vista orbital. O objetivo era conseguir acompanhar uma volta em pelo menos 24 segundos reais sem alterar a órbita nem o teto manual. O [teste de interface em Node](../../tests/ui-earth.cjs) reproduziu o par Sol e buraco negro com 147,56 massas solares, separação de 0,04811 UA, velocidade circular e fase de −15°. Conferiu o avanço do relógio compartilhado, a pausa, a desativação do ajuste, a inclusão de uma terceira estrela, o enquadramento e o afastamento. Passaram a reconstrução offline, o Prettier, a verificação de tipos e as 59 suítes de `node tests/run.cjs`. Não houve teste no navegador. A próxima tarefa da etapa 6 permanece a mesma.

## Organização da bancada

Em 01/01/2027, a revisão dos [ajustes estelares](../tecnica/arquitetura.md#ajustes-estelares) removeu a trava da massa e substituiu a sincronização integral por margens de ajuste independente. A interface em Node confirmou o aumento de 20% no raio solar sem alterar massa e temperatura, a correção em grandes expansões e a reversibilidade durante o arraste. Foram conferidas 88.088 posições das barras. Passaram a reconstrução offline, o Prettier, a verificação de tipos e as 58 suítes de `node tests/run.cjs`. O roteiro de buraco negro foi atualizado sem executar testes no navegador.

Em 01/01/2027, a bancada ganhou [quatro barras interligadas](../manual/README.md#laboratório-estelar) como complemento da etapa 1. Ao arrastar massa, raio, temperatura ou luminosidade, a prévia segue a [sequência principal](../astronomia/energia-estelar.md#ajustes-da-sequência-principal) sem alterar o cenário até a aplicação. Os campos numéricos preservam os ajustes livres. O teste de interface em Node verificou as quatro barras, seus extremos e o retorno ao Sol. Uma varredura local conferiu a interpolação em 23.023 posições. Passaram a montagem offline, a verificação de tipos, o Prettier e as 58 suítes de `node tests/run.cjs`. Não houve teste no navegador.

Em 01/01/2027, a bancada ganhou um [painel da estrela central](../manual/README.md#laboratório-estelar) para consultar tipo, massa, raio, temperatura, luminosidade e rotação sem abrir os ajustes. Os dois laboratórios usam o mesmo painel. Na bancada estelar, os dados ficam à esquerda e os experimentos à direita no computador. A verificação em `tests/ui-earth.cjs` confere as medidas solares, a permanência dos dados ao abrir os experimentos, a passagem para gigante vermelha na prévia e a restauração dos dados. O painel complementa a etapa 1. Passaram a reconstrução com `node build_offline.cjs`, `npm run typecheck`, o teste de interface com `node tests/ui-earth.cjs` e a conferência dos estilos de posicionamento. A execução de `node tests/run.cjs` foi interrompida a pedido do usuário. Não houve teste no navegador.

Em 01/01/2027, os três atalhos que usavam ✦ ganharam desenhos distintos para facilitar a identificação dos experimentos. Uma órbita com duas estrelas indica o sistema binário e múltiplo, dois corpos em colisão indicam a Gênese e uma explosão indica a supernova. Após `node build_offline.cjs`, foram conferidos os três SVGs no HTML de origem e na versão offline. As 58 suítes de `node tests/run.cjs` passaram. Não houve inspeção no navegador nesta alteração.

Em 27/12/2026, a seção **Dados e ajustes da estrela** passou a reunir relatório, comparação, fluxo por planeta e controles acima de **Gênese · colisão estelar**. **Desfazer experimento** permanece acessível com as duas seções recolhidas. A mudança mantém o escopo das etapas 1 e 2.

Verificação concluída com `node build_offline.cjs --portable`, `node tests/run.cjs` (51 suítes) e `node tests/browser.cjs` (duas edições). As prévias do [manual](../manual/README.md#laboratório-estelar) mostram a tabela sem rolagem horizontal em 1440 × 960 e 390 × 844.

## Como jogar

1. Aproximar a câmera da estrela central em um sistema com uma estrela ou selecionar a estrela central e clicar em **Laboratório Estelar**. Na bancada, abrir **Experimentos**.
2. Escolher a intervenção. Conferir os valores atuais, ajustar os parâmetros e visualizar a trajetória ou o resultado previsto quando disponível.
3. Iniciar o experimento na vista orbital ou em modo cinema.
4. Pausar, usar câmera lenta ou avançar o tempo para observar o sistema.
5. Consultar o relatório, salvar o resultado ou usar **Desfazer** para repetir a experiência com outros parâmetros.

## Modo livre

A bancada usa somente o modo livre, inclusive nos lançamentos e ao continuar um cenário antigo. A leitura do modo físico em arquivos anteriores preserva o histórico e a opção de desfazer. Manter os limites numéricos e indicar os efeitos ilustrativos.

Verificação em 27/12/2026 — as 51 suítes de `node tests/run.cjs` passaram. O teste `node tests/browser.cjs` confirmou a ausência do seletor, o lançamento em modo livre e a transformação direta em buraco negro com reabertura nas duas edições.

## Etapa 1 — Controles e transformações (concluída)

- [x] Abrir o laboratório pela seleção da estrela no Sistema Solar e nos sistemas extrasolares e pelo zoom na estrela central sem acompanhamento ativo.

  Em 02/01/2027, o laboratório passou a usar o corpo no centro da câmera, preservando a vista do baricentro em sistemas múltiplos. Após a reconstrução com `node build_offline.cjs`, passou `node tests/ui-earth.cjs` com verificações de abertura na chegada, fechamento manual, reabertura após afastamento e saída pelo zoom. Também passaram as 59 suítes de `node tests/run.cjs` e `npm run typecheck`. Sem teste no navegador.
- [x] Exibir massa, raio, temperatura, luminosidade e período de rotação com unidades e comparação antes e depois.
- [x] Alterar temperatura e acompanhar mudanças de cor, brilho e energia recebida pelos planetas.
- [x] Alterar massa e acompanhar as mudanças nas órbitas.
- [x] Expandir a estrela até engolir corpos próximos ou comprimi-la para estudar o colapso.
- [x] Variar a rotação e representar deformação e atividade na superfície.
- [x] Disparar erupções, arcos de plasma e ejeções de massa coronal.
- [x] Substituir a estrela por buraco negro, estrela de nêutrons, pulsar ou magnetar. Permitir manter a massa original ou definir outra.
- [x] Preservar posição, velocidade e referências ao corpo central durante a troca. Atualizar gravidade, emissão de luz e seleção.
- [x] Salvar, reabrir e desfazer o experimento inteiro, incluindo relógio, velocidade e pausa. Manter compatibilidade com cenários antigos.

**Teste de aceitação aprovado** — trocar o Sol por um buraco negro de mesma massa, na mesma posição e velocidade. No modelo newtoniano, verificar que as órbitas permanecem equivalentes às do cenário de controle e que a emissão solar cessa. Desfazer e repetir com outra massa.

Verificado no Sistema Solar e em Proxima Centauri. Após 12 dias simulados, as posições e velocidades coincidiram com o controle de mesma massa. Com duas massas solares, as trajetórias mudaram. Os testes de [simulação](../../tests/stellar.cjs) e [navegador](../../tests/browser.cjs) também verificam a restauração do experimento.

**Recorte das estrelas** — A textura reserva 1,6 raio estelar a partir do centro. As ejeções se dissipam independentemente da coroa de fundo. O [teste GLES](../../tests/gpu-render.cjs) confirmou movimento além do antigo limite de 1,4 raio e transparência antes da borda. O [teste de interface](../../tests/ui-earth.cjs) verificou o enquadramento a 1× e o desenho dos painéis de Dyson sem a máscara circular da estrela.

## Etapa 2 — Lançamentos e colisões estelares (concluída)

- [x] Criar a ação **Lançar corpo contra a estrela**. Escolher um corpo existente ou criar um projétil para o experimento.
- [x] Ajustar massa, tamanho, velocidade, direção e ângulo de impacto. Mostrar a trajetória prevista e permitir cancelar a mira.
- [x] Distinguir passagem próxima, contato, fragmentação por marés e absorção. Detectar o primeiro contato mesmo em tempo acelerado.
- [x] Registrar a massa incorporada, a massa ejetada e a energia do impacto. Atualizar o movimento dos corpos envolvidos.
- [x] Acompanhar o projétil com a câmera e adaptar a sequência ao material e à trajetória.

### Sequência cinematográfica de um planeta com atmosfera

1. A câmera acompanha a aproximação.
2. A atmosfera escapa e forma uma cauda.
3. A superfície aquece e começa a derreter, quando aplicável.
4. As forças de maré podem fragmentar o planeta.
5. O corpo ou seus fragmentos mergulham na estrela.
6. Uma pluma de plasma surge no ponto de impacto.
7. Ondas se espalham pela superfície estelar.
8. A estrela incorpora o material capturado e o relatório mostra o saldo do evento.

### Cenários para calibrar os efeitos

| Projétil | Efeito visual proposto | Etapa |
| --- | --- | --- |
| Lua | Perturbação localizada | 2 |
| Terra | Clarão e pluma de material vaporizado | 2 |
| Júpiter | Perturbação ampla na superfície estelar | 2 |
| Anã marrom | Aquecimento e alteração da estrela | 6 |
| Outra estrela | Fusão ou evento explosivo | 6 |
| Buraco negro | Captura progressiva e disco de acreção | 4 |

**Teste de aceitação aprovado** — lançar Júpiter contra o Sol, repetir com uma trajetória que passe ao lado e comparar os relatórios. Confirmar que o planeta existente não foi duplicado e que desfazer restaura também suas luas.

Com Júpiter a 400 km/s e incidência de 25°, o contato incorporou cerca de 290 massas terrestres e ejetou 27,9. Com folga de dois raios solares, o planeta passou sem contato, sem duplicação e sem transferência de massa. [Os testes](../../tests/stellar.cjs) verificam a restauração das luas, inclusive após salvar e reabrir. A [mira](../images/lancamento-estelar.png) e a [câmera de Gênese](../images/genese-estelar.png) usam a cena principal. O encontro de dois corpos é aplicado no primeiro contato ou ao fim da passagem. A fragmentação é estimada pelo limite de Roche e representada visualmente.

## Etapa 3 — Supernovas e colapso cinematográfico (concluída)

- [x] Oferecer o comando **Provocar supernova** e a opção de dispará-la no próximo impacto.
- [x] Permitir configurar intensidade e remanescente da explosão.
- [x] Sincronizar as fases visuais com os eventos da simulação.
- [x] Afastar a câmera gradualmente para enquadrar a expansão. Oferecer câmera lenta, repetição e salto ao resultado.
- [x] Atualizar a massa central, contabilizar o material ejetado e recalcular a evolução orbital.

### Revisão gráfica de 28/12/2026

Objetivo alcançado na bancada e nos disparos por impacto. O clarão, a [onda de choque](../images/explosao-estelar.png) e a [nebulosa](../images/nebulosa-estelar.png) têm formas e tempos de dispersão distintos. A revisão preserva a duração de 12 segundos, os controles e o cálculo de massa. O [guia técnico](../tecnica/arquitetura.md#desenho-da-supernova) descreve como o gás e os rastros são desenhados.

Conferidos o colapso e a expansão no Chrome a 1440 × 960, além de disparos a 20% e 80% em [390 × 844 sem WebGL](../images/nebulosa-estelar-mobile.png). O teste de pixels em `tests/browser.cjs` verifica o clarão, os filamentos quentes e azuis, a dispersão e a reprodução idêntica da nebulosa. A [prévia de 12 segundos](../images/supernova.mp4) mostra a intensidade de 80% com um pulsar. Com movimento reduzido, o teste móvel abriu diretamente no magnetar escolhido.

Passaram as 51 suítes de `node tests/run.cjs`, as duas edições de `node tests/browser.cjs`, `npm run typecheck`, `npm run lint` e `npm run unused`. Reconstruídas as duas edições com `node build_offline.cjs --portable`.

### Fases da supernova

1. **Instabilidade** — pulsações, manchas e grandes arcos de plasma.
2. **Colapso** — contração rápida do núcleo.
3. **Explosão** — clarão e expansão do material incandescente.
4. **Onda de choque** — frente de matéria que atravessa o sistema.
5. **Nebulosa** — expansão e dispersão de nuvens de gás coloridas.
6. **Remanescente** — revelar a estrela de nêutrons, o pulsar, o magnetar ou o buraco negro conforme o cenário.

**Teste de aceitação aprovado** — em 28/12/2026, [o teste no Chrome](../../tests/browser.cjs) confirmou que assistir ao impacto da Terra no Sol e pular ao resultado produzem os mesmos corpos, massas e vetores. Rever a sequência preservou o estado completo. A bancada também permitiu disparo direto, pausa e salto sem diálogo. Conferida a [prévia móvel](../images/supernova-mobile.png) sem WebGL e com movimento reduzido.

[Os testes de simulação](../../tests/stellar.cjs) cobrem passagem sem disparo, validação antes do contato, conservação de massa, reabertura, desfazer e evolução orbital no Sistema Solar e em um sistema extrasolar. A [seção do manual](../manual/README.md#provocar-supernova) registra os controles e os limites do modelo. A etapa 5 acrescentou os [efeitos da frente de matéria](../manual/README.md#efeitos-e-histórico-dos-mundos) no relógio simulado.

Verificação concluída com `node build_offline.cjs --portable`, `npm run typecheck`, `node tests/run.cjs` (51 suítes) e `node tests/browser.cjs` (edições principal e portátil).

## Etapa 4 — Buracos negros e captura de matéria (concluída)

A correção da troca de vistas unificou as correntes na bancada e na órbita. O [teste de interface em Node](../../tests/ui-earth.cjs) contou as partículas antes e depois de avançar 0,1 dia, entrar no laboratório e voltar. O [teste de reprodução](../../tests/time-playback.cjs) acompanhou o sentido da curva em 33 amostras. O [teste de ruptura](../../tests/black-hole.cjs) confirmou a cauda após 1,02 dia, a reabertura e a dissipação. As 59 suítes de `node tests/run.cjs`, a verificação de tipos, o ESLint e o Prettier passaram. A edição portátil foi reconstruída e seus scripts de desenho, simulação, reprodução e workers conferidos com os da edição local. Em 360 fases de uma órbita vista de perfil, a camada da corrente manteve as 395 partículas. Não houve teste no navegador.

Em 01/01/2027, a revisão das [correntes de maré](../manual/README.md#buracos-negros-e-captura-de-matéria) integrou perda gradual de massa e projeção da trajetória na cena orbital e na bancada. O [teste em Node](../../tests/black-hole.cjs) verificou queda radial, inversão do sentido orbital, escape, pausa, transferência de massa e momento e reabertura com uma Terra a 0,04 UA de 500 M☉. O diagrama foi gerado fora do navegador com os traçados da camada de partículas. Passaram a reconstrução offline, a verificação de tipos, o ESLint e o Prettier nos arquivos alterados e as 59 suítes de `node tests/run.cjs`. O [cenário de exemplo](../../data/terra-buraco-negro.json) abriu pausado e foi reaberto após 0,01 dia simulado. A próxima tarefa da etapa 6 permanece a mesma.

- [x] Manter a transformação instantânea da etapa 1 e oferecer uma sequência de colapso com contração, rotação do plasma, distorção visual da luz e surgimento do buraco negro.
- [x] Representar o disco de acreção conforme o material disponível e mostrar o que foi capturado.
- [x] Variar a massa e acompanhar mudanças de órbita, passagens próximas, fragmentação por marés, captura e ejeção em encontros gravitacionais.
- [x] Simular uma estrela sendo consumida progressivamente por um buraco negro.
- [x] Permitir encontros entre dois buracos negros. Identificar as aproximações usadas para representar uma eventual fusão.

**Teste de aceitação aprovado** — Em 29/12/2026, [o teste no Chrome](../../tests/black-hole-browser.cjs) comparou a troca instantânea e o [colapso de oito segundos](../images/colapso-estelar.png) com massa final de 2 M☉. Corpos, vetores, data, velocidade e pausa coincidiram. Girar e ampliar a câmera preservou a previsão. [Os testes do motor](../../tests/black-hole.cjs) compararam buracos negros de mesma massa com e sem disco em 0,999999, 1 e 1,000001 vez o limite. Houve ruptura nos dois primeiros casos e passagem no terceiro.

A captura de uma estrela foi verificada no Sistema Solar e em Proxima Centauri, com avanço em passos e saltos, reabertura e restauração. Um buraco negro de 5 M☉ que captura o Sol começa com 0,9 M☉ em trânsito e 0,1 M☉ no disco. Depois de dez dias, o disco chega a cerca de 0,602 M☉. Dois pares isolados completaram quatro voltas cada, sem ejeções ou fusões indevidas. Uma colisão frontal uniu os horizontes sem criar gás. As [aproximações](../astronomia/buracos-negros.md), a [implementação](../tecnica/arquitetura.md#encontros-e-acreção) e os [controles](../manual/README.md#buracos-negros-e-captura-de-matéria) estão documentados.

Em Canvas 2D por software a 1024 × 720, numa amostra de 30 quadros por efeito após quatro de aquecimento, as medianas foram 4,5 ms para o plasma, 6,9 ms para os fragmentos e 7,8 ms para o disco. As medições incluem a leitura de um pixel e excluem a interface. As 72 renderizações de iluminação cobriram Terra, Lua e Saturno nas vistas principal, de superfície, do laboratório e de comparação, com duas resoluções e três condições solares.

Verificação em 29/12/2026 — `node build_offline.cjs --portable`, `node tests/run.cjs` (52 suítes), `node tests/browser.cjs` (edições principal e portátil, além da prévia móvel 2D com movimento reduzido), `ORBITA_LIGHTING_ONLY=1 bash tests/gpu-render.sh`, `npm run typecheck`, `npm run lint`, `npm run unused` e `npm run format:check`.

## Etapa 5 — Consequências persistentes nos mundos (implementada)

- [x] Calcular a energia recebida de cada fonte e acompanhar aquecimento ou resfriamento ao longo do tempo.
- [x] Simular evaporação dos oceanos, perda atmosférica, derretimento da superfície e congelamento.
- [x] Aplicar os efeitos da radiação e da chegada da frente de matéria conforme a distância de cada mundo.
- [x] Permitir destruição de anéis, fragmentação de luas e formação de cinturões de detritos.
- [x] Registrar mudanças de órbita, expulsão de planetas e evolução dos mundos errantes.
- [x] Integrar consequências para habitabilidade, sobrevivência e extinção das civilizações.
- [x] Mostrar uma linha do tempo por corpo com os valores anteriores e posteriores. Preservar os efeitos e o histórico ao salvar.

**Teste de aceitação aprovado** — trocar o Sol por um buraco negro de mesma massa e acompanhar o resfriamento da Terra. Em outro cenário, provocar uma supernova e verificar a ordem de chegada da frente aos planetas. Salvar, reabrir e conferir o histórico.

### Primeira medição térmica em 29/12/2026

Em [Energia e temperatura](../manual/README.md#energia-e-temperatura), a prévia calcula o fluxo e o equilíbrio sem alterar o cenário. A partir da primeira intervenção, cada mundo com modelo térmico acumula energia incidente por fonte. A [curva de temperatura](../images/temperatura-estelar.png) usa o histórico do clima e pode ser recuperada ao reabrir o cenário. [Hipóteses físicas e limites](../astronomia/energia-estelar.md) · [Implementação](../tecnica/arquitetura.md#energia-e-temperatura-dos-mundos).

No cenário inicial, a troca do Sol por um buraco negro de mesma massa reduziu a temperatura média da Terra de 15 °C para 10,71 °C em 30 dias simulados. O histórico coincidiu com o de 30 avanços de um dia. Num ensaio separado com o Sol a 6.500 K e o mesmo raio, a Terra chegou a 17,71 °C. São resultados do modelo do jogo. O [teste do motor](../../tests/stellar-energy.cjs) também compara duas fontes, o desligamento de uma delas, o salto anual, a reprodução, o worker, a carga de arquivos antigos e o resfriamento de Proxima Centauri b.

Em 210 dias simulados, a energia acumulada sobreviveu à renovação das 180 amostras do gráfico e à reabertura do arquivo. A [verificação no Chrome](../../tests/stellar-energy-browser.cjs) cobriu a prévia, a troca de mundo, os avanços de um dia, 30 dias e um ano, a recuperação da curva e o desfazer. A [prévia de 390 × 844](../images/temperatura-estelar-mobile.png) também foi conferida sem WebGL e com movimento reduzido.

Na revisão de 30/12/2026, o motor passou a encurtar o intervalo de medição nas órbitas rápidas. Em 30 voltas de uma órbita de um dia com excentricidade 0,4, o desvio em relação à energia média analítica ficou abaixo de 0,1% com avanços mensais e diários. Em um ensaio com os 4.784 sistemas, os 6.330 exoplanetas e os 48 mundos compatíveis do Sistema Solar esfriaram depois da substituição da estrela por um buraco negro, com avanço de um dia, reabertura e restauração da temperatura original.

Passaram `node build_offline.cjs --portable`, as 53 suítes de `node tests/run.cjs`, `node tests/browser.cjs` nas duas edições, as 72 renderizações de `ORBITA_LIGHTING_ONLY=1 bash tests/gpu-render.sh`, `npm run typecheck`, `npm run lint`, `npm run unused` e o Prettier 3 nos arquivos alterados. A verificação geral de formatação ainda aponta sete arquivos anteriores a este item em `src/rendering/planets/` e `tests/`.

### Conclusão da etapa 5 em 30/12/2026

Com um buraco negro de mesma massa no lugar do Sol, a Terra esfriou até o [congelamento](../images/congelamento-estelar-mobile.png) por volta do dia 114. A água permaneceu no inventário e voltou à fase líquida com o reaquecimento. Em outro ensaio, o Sol a 30.000 K levou a [fusão parcial da crosta](../images/fusao-estelar.png) a cerca de 62% em 30 dias. O [teste do motor](../../tests/stellar-effects.cjs) conferiu perda de massa, condensação, sobrevivência em habitats, extinção e restauração.

Com ejeção de 80% da massa do Sol, a luz chegou à Terra em 8,18 minutos e a matéria em 4,09 horas no cenário inicial. As [chegadas aos oito planetas](../images/chegadas-estelares.png) seguiram a distância na emissão. O salvamento entre os pulsos preservou o [histórico](../images/historico-estelar.png) sem reaplicar a radiação. Verificados a fuga e o resfriamento posterior, os [anéis dispersos e o cinturão de Saturno](../images/cinturao-estelar.png), o arquivo da Lua fragmentada e a recuperação das luas ao desfazer. Reprodução, salto direto e worker coincidiram nos cenários de teste com a Terra e Proxima Centauri b.

O [manual](../manual/README.md#efeitos-e-histórico-dos-mundos) descreve os controles. O [guia técnico](../tecnica/arquitetura.md#consequências-e-histórico-por-corpo) registra o limite de 64 eventos por corpo e a compatibilidade dos cenários. As [aproximações](../astronomia/energia-estelar.md#frentes-e-consequências) incluem a velocidade constante da matéria, os fatores de aquecimento e os limiares de fragmentação. As prévias em 1440 × 960 e 390 × 844, inclusive sem WebGL e com movimento reduzido, mantêm a iluminação integral.

Os [testes no Chrome](../../tests/stellar-effects-browser.cjs) passaram na edição principal, na portátil e no celular com movimento reduzido. O Chrome fechou durante a execução conjunta de `node tests/browser.cjs`. A edição portátil completou o mesmo teste em uma sessão separada, incluindo exportação, reabertura entre os pulsos e comparação dos pixels de Saturno com anéis, sem anéis e com detritos.

Passaram a reconstrução das duas edições com `node build_offline.cjs --portable`, as 54 suítes de `node tests/run.cjs`, as 72 renderizações de `ORBITA_LIGHTING_ONLY=1 bash tests/gpu-render.sh`, `npm run typecheck`, `npm run lint`, `npm run unused` e a verificação do Prettier 3 nos arquivos alterados. O comando global `npm run format:check` ainda aponta seis arquivos com formatação anterior à etapa, sem mudanças nesta entrega.

## Etapa 6 — Sistemas múltiplos e evolução estelar

- [x] Adicionar uma segunda estrela e configurar um sistema binário.
- [x] Ampliar para três ou mais estrelas com gravidade mútua.
- [x] Considerar a contribuição de cada estrela para o aquecimento dos planetas.
- [x] Criar cenários de colisão entre dois sóis e de encontro com uma anã marrom.
- [x] Representar a fusão de estrelas de nêutrons e a emissão de uma quilonova.

### Experimentos de evolução e atividade

Cada intervenção parte do estado atual da estrela selecionada e mantém o sistema em estudo.

- [x] **Evolução estelar** — Acelerar o envelhecimento da estrela selecionada e acompanhar suas fases de evolução. Mostrar como variam o raio, a temperatura e a luminosidade ao longo do tempo.
- [ ] **Combustível e atividade** — adicionar combustível à estrela selecionada, apagá-la e reacendê-la artificialmente. Acompanhar a mudança no fluxo recebido pelos planetas.

**Aceitação dos dois experimentos** — testar no Sol e em uma estrela de outro sistema. Conferir as mudanças na própria estrela e nos mundos que a orbitam. Desfazer deve recuperar a estrela, os planetas e o relógio anteriores à intervenção.

**Teste de regressão dos sistemas múltiplos** — criar um sistema binário, acompanhar as órbitas, provocar uma colisão e desfazer. Conferir a recuperação das duas estrelas, dos planetas e do relógio.

### Companheiras compactas em 01/01/2027

A revisão da etapa 6 integrou o [buraco negro e a estrela de nêutrons](../manual/README.md#sistema-binário) ao par e ao grupo. O objetivo foi deixar a trajetória determinar o encontro. A bancada retirou a mira separada e preservou o colapso central. A [previsão](../tecnica/arquitetura.md#encontros-e-acreção) identifica os pares em risco e estima a captura por marés. A revisão seguinte incluiu [vento e transbordamento](../astronomia/buracos-negros.md#alimentação-contínua). O teste confirmou vento a 0,06 UA e transferência intensa a 0,019 UA com 11 M☉ e a 0,04 UA com 100 M☉, incluindo conservação de massa e reabertura.

O [teste orbital](../../tests/stellar-binary.cjs) conferiu a composição do trio, o desvio, as trajetórias de escape, as massas após a captura e a reabertura. O [teste da interface em Node](../../tests/ui-earth.cjs) confirmou a mudança dos avisos e a restauração do Sol após dois avanços de um dia. Em pares isolados a 0,0001 UA e 0,02× da velocidade circular, o teste local confirmou a captura da estrela de nêutrons pelo buraco negro, a colisão entre duas estrelas de nêutrons e a fusão de dois buracos negros. As massas reabertas foram 6,4, 2,75 e 10 M☉, respectivamente.

Passaram a montagem offline, as 58 suítes de `node tests/run.cjs`, a verificação de tipos, o ESLint, o Prettier dos arquivos alterados e o Knip. Os roteiros de navegador foram ajustados sem execução.

### Sistema binário em 30/12/2026

O [manual](../manual/README.md#sistema-binário) mostra a configuração, as órbitas, o fluxo do par e o retorno ao estado anterior à colisão. Com o Sol e uma companheira de 0,6 M☉ a 0,12 UA, a volta inicial leva 12,004 dias. O [modelo](../tecnica/arquitetura.md#sistemas-binários) mantém as duas fontes independentes e preserva os cenários antigos. A [aproximação de longo prazo](../astronomia/energia-estelar.md#sistemas-binários) não garante estabilidade. A queda frontal já permitia testar a fusão do par. Naquela revisão, o cenário com anã marrom ainda estava pendente.

Passaram `node tests/stellar-binary.cjs` e as 55 suítes de `node tests/run.cjs`. O ensaio verificou cinco voltas de um par isolado, conservação do momento, energia recebida em mundos e luas, arquivo salvo após a colisão e os dois níveis de desfazer. Em Proxima Centauri, salto, reprodução e worker concordaram. As duas edições foram reconstruídas com `node build_offline.cjs --portable`. Passaram `npm run typecheck`, `npm run lint`, `npm run unused` e o Prettier 3 nos arquivos alterados.

Na verificação de 30/12/2026, os quatro perfis com cinco velocidades iniciais cada completaram o ensaio de dois corpos sem deriva relativa de período acima de 2 × 10⁻¹². O comando `node tests/browser.cjs` passou no Chrome com as edições principal e portátil e no celular simulado de 390 × 844, sem WebGL e com movimento reduzido. As 72 renderizações de `ORBITA_LIGHTING_ONLY=1 bash tests/gpu-render.sh` confirmaram iluminação integral. Após `graphify update .`, a extração dos scripts embutidos atualizou as linhas do HTML. A consulta `python3 -IB tools/consultar-grafo.py chain createStellarBinary predictStar` confirmou a passagem pelo mesmo cálculo da prévia.

### Sistemas múltiplos em 31/12/2026

O [manual](../manual/README.md#sistemas-múltiplos) mostra como incluir outras estrelas e alternar a órbita em foco. A inclusão preserva o movimento do baricentro, os vetores relativos das estrelas anteriores e as posições e velocidades dos mundos. Todas as fontes continuam contribuindo para a gravidade e o aquecimento. O [guia técnico](../tecnica/arquitetura.md#sistemas-múltiplos) descreve a integração em dias. Os [saltos em anos](../astronomia/energia-estelar.md#sistemas-múltiplos) aproximam cada órbita separadamente.

O [teste de sistemas múltiplos](../../tests/stellar-multiple.cjs) comparou as acelerações com a soma direta das atrações, inclusive após mudar o par mais próximo. Em 105,28 dias, os sistemas isolados com três e quatro estrelas mantiveram o erro relativo de energia abaixo de 0,001% e conservaram o momento angular. O ensaio conferiu a energia recebida pela Terra, pela Lua e por Júpiter, a troca de uma fonte sem avançar o relógio, a reabertura de arquivos e os dois níveis de desfazer. No Sistema Solar e em Proxima Centauri, salto direto, reprodução e worker coincidiram.

O [teste de navegador](../../tests/stellar-binary-browser.cjs) passou com `node tests/browser.cjs` nas edições principal e portátil e no celular simulado. Após o ajuste final da prévia 2D, o Chrome confirmou a criação, colisão, restauração e reabertura de um arquivo com [quatro estrelas](../images/quatro-estrelas.png) em 1440 × 960 com WebGL e em [390 × 844](../images/sistema-multiplo-mobile.png) sem WebGL e com movimento reduzido. As 72 renderizações de `ORBITA_LIGHTING_ONLY=1 bash tests/gpu-render.sh` confirmaram a iluminação integral.

Passaram `node build_offline.cjs --portable`, as 56 suítes de `node tests/run.cjs`, `npm run typecheck`, `npm run lint`, `npm run unused` e o Prettier 3 nos arquivos alterados. A verificação geral de formatação continua apontando seis arquivos anteriores a esta tarefa. Após `graphify update .`, foram conferidas as chamadas de `stellarSystem`, as linhas dos scripts embutidos e as 78 definições GLSL.

### Dois sóis e anã marrom em 31/12/2026

Em [Gênese · colisão estelar](../manual/README.md#dois-sóis-e-anã-marrom), a [mira](../images/mira-dois-sois.png) mostra as duas trajetórias. Nos ajustes iniciais, o Sol e a gêmea solar se tocam a 638,70 km/s e formam uma estrela de 2 M☉ e 2 L☉. A [anã marrom](../images/ana-marrom.png) atinge o Sol a 652,67 km/s e ele passa de 5.772 K para cerca de 5.906 K. O [aquecimento é ilustrativo](../astronomia/energia-estelar.md#colisões-estelares-e-anãs-marrons). Na [passagem sem contato](../images/passagem-ana-marrom-mobile.png), os dois corpos seguem no sistema, com gravidade e radiação próprias.

O [modelo da Gênese](../tecnica/arquitetura.md#encontros-de-estrelas-na-gênese) usa o mesmo cálculo na prévia e na aplicação. O [teste de encontros](../../tests/stellar-encounters.cjs) conferiu conservação de massa e momento, fluxo, disparo de supernova, reabertura e restauração do sistema, incluindo o relógio. O caso de ZTF J1828+2308 cobre a captura de um planeta pela expansão da estrela. Em um ensaio do catálogo, os dois perfis com folgas de 0 e 2 R★ completaram 19.132 lançamentos nos 4.783 sistemas extrasolares, incluindo reabertura e desfazer.

A [prévia em vídeo](../images/encontros-estelares.mp4) reúne as duas colisões em 20 segundos. A reprodução quadro a quadro no Chrome manteve o estado da simulação idêntico antes e depois dos dois filmes. As 72 renderizações de `ORBITA_LIGHTING_ONLY=1 bash tests/gpu-render.sh` confirmaram iluminação integral de Terra, Lua e Saturno.

Após `node build_offline.cjs --portable`, passaram as 57 suítes de `node tests/run.cjs` e os [testes de encontros no Chrome](../../tests/stellar-encounters-browser.cjs) com `node tests/browser.cjs` nas edições principal e portátil e em 390 × 844 sem WebGL, com movimento reduzido. O ensaio conferiu a opção **Nomes**, a leitura do relatório, a passagem com supernova armada e o disparo após a fusão. Passaram `npm run typecheck`, `npm run lint`, `npm run unused` e o Prettier 3 nos arquivos alterados. A verificação geral de formatação ainda aponta os seis arquivos já identificados na revisão anterior.

Após `graphify update .`, a consulta `python3 -IB tools/consultar-grafo.py chain launchAtStar stellarMerger` confirmou a passagem por `predictEncounter`. Foram conferidos os dois scripts embutidos no HTML e 77 definições GLSL. Passaram os nove testes de `python3 -IB tools/testar-consultas-graphify.py`. O Graphify ajustou automaticamente nomes de grupos após a mudança de dependências.

### Fusão de estrelas de nêutrons e quilonova em 01/01/2027

O ensaio substituía a estrela selecionada por um par hipotético. Por isso, saiu de **Experimentos**. O [mecanismo preservado](../tecnica/arquitetura.md#quilonova) continua disponível para testes e possíveis usos futuros. A [colisão em órbita livre](../manual/README.md#quilonova) continua ativa.

No protótipo, o par de 1,4 e 1,3 M☉ ejeta 0,05 M☉ e deixa um buraco negro de 2,65 M☉. Um segundo ensaio com 1,1 e 1,2 M☉ e a mesma ejeção deixa uma estrela de nêutrons de 2,25 M☉. Os [limites físicos](../astronomia/quilonova.md) e a [implementação](../tecnica/arquitetura.md#quilonova) distinguem o tempo do filme, a emissão e as chegadas a cada mundo.

O [teste do motor](../../tests/kilonova.cjs) comparou um dia com cem passos de 0,01 dia a 1 UA. A energia integrada coincidiu dentro da tolerância numérica e a temperatura final diferiu menos de 0,1%. O ensaio verificou arquivos entre as três chegadas, emissões sobrepostas, salto anual, reprodução, worker e restauração no cenário solar de teste e em Proxima Centauri. Em órbita livre, o contato a 3 UA do Sol usou a distância de 2 UA até a Terra. O par circular completou cinco voltas e meia sem contato falso.

Após `node build_offline.cjs --portable`, passaram as 58 suítes de `node tests/run.cjs` e os [testes de navegador](../../tests/kilonova-browser.cjs) em `node tests/browser.cjs` nas duas edições e em 390 × 844 sem WebGL, com movimento reduzido. A [prévia de 15 segundos](../images/quilonova.mp4) preservou o estado do cenário durante a repetição. Na [tabela de chegadas](../images/chegadas-quilonova.png), a luz já alcançava a Terra aos 15 minutos e a matéria rápida havia chegado apenas a Mercúrio.

As 72 renderizações de `ORBITA_LIGHTING_ONLY=1 bash tests/gpu-render.sh` mantiveram a iluminação integral de planetas, luas e anéis. Passaram `npm run typecheck`, `npm run lint`, `npm run unused` e o Prettier 3 nos 36 arquivos de código e interface alterados. A verificação geral ainda aponta seis arquivos anteriores à tarefa.

Após `graphify update .`, a consulta `python3 -IB tools/consultar-grafo.py chain mergeNeutronStars predictStar` confirmou a passagem por `predictKilonova` e `neutronRemnant`. Foram conferidos os dois scripts embutidos no HTML e as 77 definições GLSL. Os nove testes de `python3 -IB tools/testar-consultas-graphify.py` passaram. A atualização atribuiu alguns nomes de grupos automaticamente e avisou que o adaptador `src/infrastructure/browser/genesis.js` apenas expõe funções importadas.

### Revisão do menu em 01/01/2027

Após retirar o ensaio de quilonova do menu, as duas edições foram reconstruídas com `node build_offline.cjs --portable`. As 58 suítes de `node tests/run.cjs` passaram. A execução de `node tests/browser.cjs` foi interrompida a pedido do usuário antes de concluir a validação das duas edições.

### Evolução estelar implementada em 01/01/2027

A [prévia acelerada](../manual/README.md#evolução-estelar) acompanha raio, temperatura, luminosidade e fluxo nos mundos. O [percurso ilustrativo](../astronomia/energia-estelar.md#evolução-estelar) parte da estrela central atual e preserva a data orbital. A [retomada](../tecnica/arquitetura.md#evolução-estelar) usa o progresso gravado no cenário.

Em [tests/stellar.cjs](../../tests/stellar.cjs), o Sol absorveu Mercúrio na expansão e Proxima Centauri chegou à fase hipotética de anã azul. Nos dois sistemas, o fluxo aumentou, a retomada reproduziu o raio e a luminosidade do avanço direto e desfazer recuperou os vetores, as propriedades estelares, o fluxo e o relógio. O [teste de interface com DOM simulado](../../tests/ui-earth.cjs) conferiu a prévia, o alerta de absorção e o cancelamento.

As duas edições foram reconstruídas com `node build_offline.cjs --portable`. Passaram as 58 suítes de `node tests/run.cjs` e os nove testes de consultas do Graphify. Sem testes no navegador nesta tarefa.

## Verificações em todas as etapas

- [ ] Reaproveitar os controles de lançamento, o Observatório, os efeitos estelares, os corpos compactos e a câmera de colisões já existentes onde forem compatíveis.
- [ ] Separar cálculos físicos, comandos, persistência, interface e renderização conforme o [guia de arquitetura](../tecnica/arquitetura.md).
- [ ] Manter planetas, luas e anéis inteiramente iluminados em qualquer orientação, inclusive após apagar uma estrela. Preservar cores, texturas, crateras e efeitos de impacto, sem lado noturno, terminador ou sombras projetadas.
- [ ] Conferir a vista principal, a superfície, o laboratório, a comparação e a alternativa sem WebGL. Executar testes no navegador em desktop, celular e com movimento reduzido somente a [pedido explícito do usuário](../../AGENTS.md#testes-no-navegador).
- [ ] Verificar pausa, avanços de tempo, reprodução, salvamento e desfazer no Sistema Solar e em um sistema extrasolar.
- [ ] Medir o desempenho em cenas com plasma, fragmentos e nebulosas. Ajustar a qualidade visual sem alterar o resultado físico.
- [ ] Editar os módulos em `src/`, aplicar Prettier 3 conforme o projeto e reconstruir `index.html` com `node build_offline.cjs` ao alterar o simulador.
- [ ] Executar os testes pertinentes e a suíte completa com `node tests/run.cjs`. Atualizar README e prévias de acordo com o que foi implementado.
