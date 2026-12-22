# Como o Galaxy Simulator funciona

O jogo é composto por módulos JavaScript. [O montador](../tools/browser-sources.cjs) segue as importações de cada entrada e gera scripts clássicos independentes. Isso permite abrir o HTML pelo sistema de arquivos e carregar as texturas depois da galáxia.

## Acompanhar uma colisão

1. [O painel do laboratório](../src/ui/laboratory/collision-controls.js) coleta o alvo, o projétil, a velocidade e o ângulo. Envia a ação `collision-launch` pela função `api` que recebeu ao ser criado.
2. [O controlador da simulação](../src/ui/app/simulation.js) coloca o pedido na fila. [LocalSimulation.request](../src/application/simulation.js) escolhe o comando. [launchCollision](../src/application/commands/launch-collision.js) valida o pedido e prepara os corpos.
3. A cada passo, `LocalSimulation.advance` chama [integrate](../src/application/integration.js), que combina [acelerações gravitacionais](../src/core/physics/gravity.js) e [regras de colisão](../src/domain/collisions/fusion.js). O cálculo de [contact](../src/domain/collisions/contact.js) encontra o instante do encontro dentro do passo. A simulação atualiza o ambiente até esse instante antes de aplicar os efeitos.
4. [O laboratório](../src/domain/planets/impacts.js) calcula as consequências físicas. [O renderizador](../src/rendering/planets/impact-playback.js) interpreta os eventos para desenhar a colisão. [O relatório](../src/ui/laboratory/impact-report.js) apresenta o resultado.

Para ajustar o momento do contato, comece por `contact` e `tests/collisions.cjs`. Para mudar a apresentação, consulte `impact-playback.js`, `impact-overlay.js` e `tests/impact-cinema.cjs`. Planetas, luas e anéis permanecem iluminados por inteiro em todas as vistas.

## Dependências e estado

- **Núcleo** — `core/` contém cálculos, validação e unidades. A física orbital usa unidades astronômicas, dias e massas solares. Os raios dos corpos usam quilômetros. Os modelos de clima em `domain/planets/` também utilizam grandezas do Sistema Internacional.
- **Domínio** — `domain/` usa o núcleo e as regras dos próprios modelos. Os arquivos `inputs.js` declaram os acessos aos perfis, ao catálogo e ao mapa de água. As entradas do navegador configuram esses acessos quando o script é carregado. Os dados podem chegar depois da inicialização.
- **Aplicação** — `createSimulation` recebe o estado inicial, os modelos e o relógio. Cada instância de `LocalSimulation` possui seu próprio cenário. Ao carregar um arquivo, [parseScenario](../src/infrastructure/persistence/scenario.js) valida o conteúdo antes da atualização do cenário ativo.
- **Interface** — [startApplication](../src/ui/app/app.js) cria os controladores e passa a cada um os grupos de estado e as funções que ele usa. As funções chamadas por eventos posteriores podem apontar para controladores criados mais adiante. [O estado da tela](../src/ui/app/state.js) guarda uma cópia do cenário em `simulationSession.snapshot`. As mudanças físicas passam pela fila de comandos. O laboratório cria seu [próprio estado de sessão e prévia](../src/ui/laboratory/state.js).
- **Renderização** — [PlanetRenderer](../src/rendering/planets/planet-renderer.js) mantém a interface usada pelas telas e delega o desenho às camadas. A galáxia e os planetas consultam os serviços disponíveis por [services.js](../src/infrastructure/browser/services.js). A disponibilidade pode mudar conforme os recursos são carregados.
- **Integração** — as entradas em `infrastructure/browser/` preservam as interfaces `window.Orbita…` que ligam scripts carregados em etapas. [A montagem offline](../build_offline.cjs) inclui os mesmos modelos de física nos dois workers. O gancho opcional `onOrbitaReady` permite aos testes e à ferramenta de prévias acessar a instância da tela.

## Onde alterar cada comportamento

| Comportamento | Módulos |
| --- | --- |
| Órbitas e catálogo | [integration.js](../src/application/integration.js) integra os passos curtos e aplica os contatos em ordem cronológica. [time-jump.js](../src/application/time-jump.js) resolve encontros pendentes antes dos saltos longos. Ambos atualizam os satélites e detritos por [catalog.js](../src/application/catalog.js). |
| Projeção da galáxia | [camera.js](../src/rendering/galaxy/camera.js) calcula o enquadramento e a perspectiva. [GalaxyRenderer](../src/rendering/galaxy/galaxy-renderer.js) usa a mesma projeção para pontos individuais e lotes de estrelas e coordena o desenho do [buraco negro](../src/rendering/galaxy/black-hole.js), dos [brilhos](../src/rendering/galaxy/stellar-glow.js) e dos [rótulos](../src/rendering/galaxy/labels.js). |
| Seleção e apresentação | [selection.js](../src/ui/app/selection.js) resolve cliques sobrepostos. [body-visibility.js](../src/ui/app/body-visibility.js) e [body-labels.js](../src/ui/app/body-labels.js) controlam a visibilidade dos corpos e nomes. O [painel galáctico](../src/ui/app/galaxy-panel.js) atualiza o DOM com os resultados da [busca](../src/ui/app/galaxy-catalog.js) e a [descrição do astro](../src/ui/app/galaxy-description.js). |
| Gênese | [genesis.js](../src/ui/genesis.js) recebe os comandos de reprodução. A [sequência temporal](../src/ui/genesis/timeline.js) prepara os dados de cada quadro para a [cena](../src/ui/genesis/scene.js) e o [painel](../src/ui/genesis/panel.js). A repetição interpola o relógio gravado sem disparar outra colisão. |

Execute `node tests/responsibilities.cjs` para conferir projeções, seleção, desenho, repetição, ordem dos contatos e órbitas diretamente nos módulos, sem navegador.

## Acrescentar um módulo

Crie o arquivo na camada responsável pela regra, exporte a função e importe-a no consumidor. O Rollup percorre o grafo de importações. Um novo módulo interno dispensa alterações no HTML. Se precisar de um script carregado separadamente, registre a entrada em [browser-sources.cjs](../tools/browser-sources.cjs) e defina sua etapa em [index.html](../static/index.html). A montagem detecta ciclos, importações não resolvidas e arquivos JavaScript sem entrada.

Execute `node tests/modules.cjs` para verificar as direções de importação e a independência da física. Em seguida, `npm test` verifica os tipos, reconstrói os scripts e testa também o navegador simulado e os workers. Para gerar as duas edições, use `npm run build -- --portable`.

## Contratos de dados

O [tsconfig.json](../tsconfig.json) inclui todos os arquivos JavaScript de `src/`. O TypeScript lê as anotações JSDoc e infere os demais tipos com `checkJs`. A opção `noEmit` deixa a geração dos scripts a cargo do Rollup. As declarações `.d.ts` e os exemplos de tipos ficam fora do jogo.

| Arquivo | Quando editar |
| --- | --- |
| [simulation.d.ts](../src/types/simulation.d.ts) | Ao mudar corpos, órbitas, clima, civilização, eventos, expansão interestelar, cenários ou opções do renderizador. |
| [commands.d.ts](../src/types/commands.d.ts) | Ao alterar os dados que a interface envia para a simulação ou criar uma ação do laboratório. |
| [browser.d.ts](../src/types/browser.d.ts) | Ao expor serviços e catálogos nas entradas do navegador e dos workers. |
| [contracts.ts](../tests/types/contracts.ts) | Ao incluir exemplos que devem compilar e casos inválidos que devem continuar sendo rejeitados. |

Ao adicionar um comando, declare a entrada em `CommandData` e implemente o caso correspondente em [LocalSimulation.request](../src/application/simulation.js). A união `SimulationCommand` associa cada nome ao formato dos argumentos. Por exemplo, `simulation.request('time-jump', { years: 10 })` avança anos e `simulation.request('lab-step', { days: 10 })` avança dias.

Use as unidades do contrato na fronteira correta. O comando de criação recebe massa em massas terrestres e velocidade em km/s. [addBody](../src/application/commands/add-body.js) converte esses valores para massas solares e UA por dia. A posição em UA e a velocidade têm três componentes. Para transformar um vetor mantendo o tamanho conhecido pelo compilador, use [mapVector](../src/core/math/vectors.js).

Execute `npm run typecheck` durante a edição e `npm test` para a verificação completa. Nos testes de tipos, `@ts-expect-error` também faz a verificação falhar se uma entrada inválida passar a ser aceita. O comando direto `node tests/run.cjs` continua disponível para executar apenas as suítes de comportamento.

A adoção é gradual. O modo estrito está desativado e parâmetros sem anotações podem receber o tipo implícito `any`. Mantenha a validação de dados externos em tempo de execução. Por exemplo, [parseScenario](../src/infrastructure/persistence/scenario.js) verifica arquivos de usuários e preenche campos ausentes nos cenários antigos antes de atualizar a simulação.
