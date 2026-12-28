# Como o Galaxy Simulator funciona

O jogo é composto por módulos JavaScript. [O montador](../../tools/browser-sources.cjs) segue as importações de cada entrada e gera scripts clássicos independentes. Isso permite abrir o HTML pelo sistema de arquivos e carregar as texturas depois da galáxia.

O [guia de unidades](unidades.md) registra as conversões entre o estado orbital, os modelos em SI e a interface.

## Acompanhar uma colisão

1. [O painel do laboratório](../../src/ui/laboratory/collision-controls.js) coleta o alvo, o projétil, a velocidade e o ângulo. Envia a ação `collision-launch` pela função `api` que recebeu ao ser criado.
2. [O controlador da simulação](../../src/ui/app/simulation.js) coloca o pedido na fila. [LocalSimulation.request](../../src/application/simulation.js) escolhe o comando. [launchCollision](../../src/application/commands/launch-collision.js) valida o pedido e prepara os corpos.
3. A cada passo, `LocalSimulation.advance` chama [integrate](../../src/application/integration.js), que combina [acelerações gravitacionais](../../src/core/physics/gravity.js) e [regras de colisão](../../src/domain/collisions/fusion.js). O cálculo de [contact](../../src/domain/collisions/contact.js) encontra o instante do encontro dentro do passo. A simulação atualiza o ambiente até esse instante antes de aplicar os efeitos.
4. [O laboratório](../../src/domain/planets/impacts.js) calcula as consequências físicas. [O renderizador](../../src/rendering/planets/impact-playback.js) interpreta os eventos para desenhar a colisão. [O relatório](../../src/ui/laboratory/impact-report.js) apresenta o resultado.

Para ajustar o momento do contato, comece por `contact` e `tests/collisions.cjs`. Para mudar a apresentação, consulte `impact-playback.js`, `impact-overlay.js` e `tests/impact-cinema.cjs`. Planetas, luas e anéis permanecem iluminados por inteiro em todas as vistas.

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
