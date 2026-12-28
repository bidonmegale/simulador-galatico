# Laboratório Estelar

**Em andamento** · [Roadmap](../roadmap.md) · [Documentação](../README.md)

**Próxima tarefa** — Iniciar a etapa 3 com o comando **Provocar supernova**. Verificar as condições de disparo de cada modo antes de sincronizar a animação.

Plano de desenvolvimento para experimentar com o Sol e as estrelas dos sistemas extrasolares. A ideia é escolher uma estrela, provocar um evento, acompanhar as consequências e poder voltar ao cenário anterior para testar outra hipótese.

**Primeira versão jogável** — concluir as etapas 1 a 3. O jogador poderá substituir o Sol por um buraco negro, lançar Júpiter contra uma estrela e assistir a uma supernova. As etapas 4 a 6 aprofundam a captura de matéria, os efeitos nos mundos e as interações entre estrelas.

As caixas abaixo indicam trabalho planejado. Marcar cada item depois de verificar o comportamento no simulador.

## Como jogar

1. Selecionar o Sol ou uma estrela dentro de um sistema explorável e clicar em **Explorar de perto**. Na bancada do Laboratório Estelar, abrir **Experimentos**.
2. Escolher o modo e a intervenção. Conferir os valores atuais, ajustar os parâmetros e visualizar a trajetória ou o resultado previsto quando disponível.
3. Iniciar o experimento na vista orbital ou em modo cinema.
4. Pausar, usar câmera lenta ou avançar o tempo para observar o sistema.
5. Consultar o relatório, salvar o resultado ou usar **Desfazer** para repetir a experiência com outros parâmetros.

## Modos de experimentação

| Decisão | Modo físico | Modo livre |
| --- | --- | --- |
| Propriedades da estrela | Respeitar as relações e os limites do modelo | Permitir combinações artificiais dentro dos limites numéricos |
| Impacto planetário | Calcular absorção, fragmentação e energia do impacto | Permitir que o impacto dispare uma supernova |
| Evolução e colapso | Usar as condições da estrela para determinar os eventos disponíveis | Permitir explosão ou transformação imediata de qualquer estrela |
| Energia e remanescente | Calcular pelo modelo e informar as aproximações | Escolher a intensidade da explosão e o objeto final |

Identificar o modo na interface e no relatório. Explicar por que uma ação está indisponível no modo físico e oferecer a troca para o modo livre. Sinalizar efeitos ilustrativos, especialmente quando a gravidade usada pelo simulador for newtoniana.

## Etapa 1 — Controles e transformações (concluída)

- [x] Abrir o laboratório pela seleção da estrela no Sistema Solar e nos sistemas extrasolares.
- [x] Exibir massa, raio, temperatura, luminosidade e período de rotação com unidades e comparação antes e depois.
- [x] Alterar temperatura e acompanhar mudanças de cor, brilho e energia recebida pelos planetas.
- [x] Alterar massa e acompanhar as mudanças nas órbitas.
- [x] Expandir a estrela até engolir corpos próximos ou comprimi-la para estudar o colapso.
- [x] Variar a rotação e representar deformação e atividade na superfície.
- [x] Disparar erupções, arcos de plasma e ejeções de massa coronal.
- [x] No modo livre, substituir a estrela por buraco negro, estrela de nêutrons, pulsar ou magnetar. Permitir manter a massa original ou definir outra.
- [x] Preservar posição, velocidade e referências ao corpo central durante a troca. Atualizar gravidade, emissão de luz e seleção.
- [x] Salvar, reabrir e desfazer o experimento inteiro, incluindo relógio, velocidade e pausa. Manter compatibilidade com cenários antigos.

**Teste de aceitação aprovado** — trocar o Sol por um buraco negro de mesma massa, na mesma posição e velocidade. No modelo newtoniano, verificar que as órbitas permanecem equivalentes às do cenário de controle e que a emissão solar cessa. Desfazer e repetir com outra massa.

Verificado no Sistema Solar e em Proxima Centauri. Após 12 dias simulados, as posições e velocidades coincidiram com o controle de mesma massa. Com duas massas solares, as trajetórias mudaram. Os testes de [simulação](../../tests/stellar.cjs) e [navegador](../../tests/browser.cjs) também verificam a restauração do experimento.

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

## Etapa 3 — Supernovas e colapso cinematográfico

- [ ] Oferecer o comando **Provocar supernova** e, no modo livre, a opção de dispará-la no próximo impacto.
- [ ] Permitir configurar intensidade e remanescente no modo livre. No modo físico, verificar as condições de evolução antes de liberar a explosão.
- [ ] Sincronizar as fases visuais com os eventos da simulação.
- [ ] Afastar a câmera gradualmente para enquadrar a expansão. Oferecer câmera lenta, repetição e salto ao resultado.
- [ ] Atualizar a massa central, contabilizar o material ejetado e recalcular a evolução orbital.

### Fases da supernova

1. **Instabilidade** — pulsações, manchas e grandes arcos de plasma.
2. **Colapso** — contração rápida do núcleo.
3. **Explosão** — clarão e expansão do material incandescente.
4. **Onda de choque** — frente de matéria que atravessa o sistema.
5. **Nebulosa** — expansão e dispersão de nuvens de gás coloridas.
6. **Remanescente** — revelar a estrela de nêutrons, o pulsar, o magnetar ou o buraco negro conforme o cenário.

**Teste de aceitação** — no modo livre, disparar uma supernova com o impacto da Terra no Sol. Comparar o resultado de assistir até o fim com o de pular a animação. Repetir o vídeo deve preservar o estado final sem aplicar a explosão novamente.

## Etapa 4 — Buracos negros e captura de matéria

- [ ] Manter a transformação instantânea da etapa 1 e oferecer uma sequência de colapso com contração, rotação do plasma, distorção visual da luz e surgimento do buraco negro.
- [ ] Representar o disco de acreção conforme o material disponível e mostrar o que foi capturado.
- [ ] Variar a massa e acompanhar mudanças de órbita, passagens próximas, fragmentação por marés, captura e ejeção em encontros gravitacionais.
- [ ] Simular uma estrela sendo consumida progressivamente por um buraco negro.
- [ ] Permitir encontros entre dois buracos negros. Identificar as aproximações usadas para representar uma eventual fusão.

**Teste de aceitação** — comparar a troca instantânea e a cinematográfica com os mesmos parâmetros finais. Verificar que a câmera e o tamanho aparente do disco não alteram o critério de captura.

## Etapa 5 — Consequências persistentes nos mundos

- [ ] Calcular a energia recebida de cada fonte e acompanhar aquecimento ou resfriamento ao longo do tempo.
- [ ] Simular evaporação dos oceanos, perda atmosférica, derretimento da superfície e congelamento.
- [ ] Aplicar os efeitos da radiação e da chegada da frente de matéria conforme a distância de cada mundo.
- [ ] Permitir destruição de anéis, fragmentação de luas e formação de cinturões de detritos.
- [ ] Registrar mudanças de órbita, expulsão de planetas e evolução dos mundos errantes.
- [ ] Integrar consequências para habitabilidade, sobrevivência e extinção das civilizações.
- [ ] Mostrar uma linha do tempo por corpo com os valores anteriores e posteriores. Preservar os efeitos e o histórico ao salvar.

**Teste de aceitação** — trocar o Sol por um buraco negro de mesma massa e acompanhar o resfriamento da Terra. Em outro cenário, provocar uma supernova e verificar a ordem de chegada da frente aos planetas. Salvar, reabrir e conferir o histórico.

## Etapa 6 — Sistemas múltiplos e evolução estelar

- [ ] Adicionar uma segunda estrela e configurar um sistema binário. Ampliar para três ou mais estrelas com gravidade mútua.
- [ ] Considerar a contribuição de cada estrela para o aquecimento dos planetas.
- [ ] Criar cenários de colisão entre dois sóis e de encontro com uma anã marrom.
- [ ] Representar a fusão de estrelas de nêutrons e a emissão de uma quilonova.
- [ ] Simular de forma ilustrativa o nascimento de uma estrela em uma nebulosa.
- [ ] Acelerar o envelhecimento do Sol por bilhões de anos e acompanhar as fases de evolução.
- [ ] No modo livre, adicionar combustível, apagar e reacender uma estrela artificialmente.
- [ ] Permitir direcionar uma explosão de raios gama para um planeta e comparar os efeitos dentro e fora do feixe.

**Teste de aceitação** — criar um sistema binário, acompanhar as órbitas, provocar uma colisão e desfazer. Conferir a recuperação das duas estrelas, dos planetas e do relógio.

## Verificações em todas as etapas

- [ ] Reaproveitar os controles de lançamento, o Observatório, os efeitos estelares, os corpos compactos e a câmera de colisões já existentes onde forem compatíveis.
- [ ] Separar cálculos físicos, comandos, persistência, interface e renderização conforme o [guia de arquitetura](../tecnica/arquitetura.md).
- [ ] Manter planetas, luas e anéis inteiramente iluminados em qualquer orientação, inclusive após apagar uma estrela. Preservar cores, texturas, crateras e efeitos de impacto, sem lado noturno, terminador ou sombras projetadas.
- [ ] Conferir a vista principal, a superfície, o laboratório, a comparação e a alternativa sem WebGL. Testar desktop, celular e movimento reduzido.
- [ ] Verificar pausa, avanços de tempo, reprodução, salvamento e desfazer no Sistema Solar e em um sistema extrasolar.
- [ ] Medir o desempenho em cenas com plasma, fragmentos e nebulosas. Ajustar a qualidade visual sem alterar o resultado físico.
- [ ] Editar os módulos em `src/`, aplicar Prettier 3 conforme o projeto e reconstruir `index.html` com `node build_offline.cjs` ao alterar o simulador.
- [ ] Executar os testes pertinentes e a suíte completa com `node tests/run.cjs`. Atualizar README e prévias de acordo com o que foi implementado.
