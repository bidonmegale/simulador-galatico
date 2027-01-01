# Melhorias de arquitetura do Galaxy Simulator

**Em andamento** · [Roadmap](../roadmap.md) · [Documentação](../README.md)

**Próxima tarefa** — Montar exemplos mínimos de cenários salvos para a etapa 8, incluindo um cenário vazio e outro sem o Sol. Conferir a leitura e a reabertura antes de mudar a persistência.

As etapas 1 e 2 estabeleceram a [arquitetura modular](../tecnica/arquitetura.md) e os [contratos compartilhados](../../src/types). O TypeScript verifica os arquivos JavaScript com JSDoc. O modo estrito já cobre o núcleo e os comandos da aplicação.

As etapas 3 a 7 e 9 foram concluídas. A etapa 8 continua pendente. Marque cada tarefa concluída e registre os testes executados junto da mudança.

## Etapa 3 — Dividir responsabilidades

O [guia de arquitetura](../tecnica/arquitetura.md#onde-alterar-cada-comportamento) indica os módulos responsáveis por cada comportamento.

- [x] Em [galaxy-renderer.js](../../src/rendering/galaxy/galaxy-renderer.js), testar a projeção de pontos conhecidos com diferentes níveis de zoom, rotações e dimensões de tela.
- [x] Extrair os cálculos de câmera e projeção. Manter a interface pública de `GalaxyRenderer` para preservar os consumidores atuais.
- [x] Separar o desenho do buraco negro, dos brilhos estelares e dos rótulos quando cada parte puder ser testada isoladamente.
- [x] Em [genesis.js](../../src/ui/genesis.js), separar a sequência temporal, os controles de reprodução e o desenho da cena.
- [x] Em [simulation.js](../../src/application/simulation.js), separar a integração física, os saltos temporais e a atualização do catálogo. Manter a ordem dos eventos de colisão.
- [x] Revisar os controladores de [corpos](../../src/ui/app/bodies.js) e [navegação galáctica](../../src/ui/app/galaxy.js) para separar regras de seleção, manipulação do DOM e apresentação.

### Verificação da etapa 3

- `node tests/responsibilities.cjs` confirmou as projeções de referência antes e depois da extração. A suíte também cobre seleção de astros sobrepostos, rótulos, repetição da Gênese, dois contatos no mesmo passo e um quarto de órbita por integração e por salto.
- Uma comparação direta com os fontes anteriores encontrou resultados idênticos em 1.000 projeções e no estado dos 469 corpos do cenário inicial após 10 dias de integração, um salto de 36.525 dias e mais um dia de integração.
- `npm test` passou na verificação de tipos e nas 45 suítes de `node tests/run.cjs`. A montagem com `npm run build -- --portable` gerou as duas edições e `node tests/standalone.cjs` validou os arquivos.
- `tests/galaxy-gpu.cjs` passou no Chrome com SwiftShader, incluindo paridade de seleção entre WebGL e Canvas, redimensionamento e recuperação do contexto.
- `ORBITA_GPU_CATALOG_SIZE=32 ORBITA_GPU_SIZE=512 bash tests/gpu-render.sh` passou com 5.033 renderizações em OpenGL ES por software, incluindo os 4.783 sistemas extrasolares, anéis, materiais, impactos e vistas sem o Sol.

## Etapa 4 — Organizar o gerenciamento de estado

- [x] Mapear quem lê e quem altera o estado físico, a progressão do jogo, a interface e os recursos de renderização. Começar por [state.js](../../src/ui/app/state.js) e pelo [controlador da simulação](../../src/ui/app/simulation.js).
- [x] Definir quais dados pertencem ao cenário salvo, quais são cópias para apresentação e quais podem ser recalculados.
- [x] Encaminhar alterações físicas pelos comandos definidos em [commands.d.ts](../../src/types/commands.d.ts). Revisar as escritas diretas no estado feitas pela interface.
- [x] Isolar recursos compartilhados que possam interferir em outra sessão. Testar troca de cenário, operações pendentes dos workers, replay e desfazer no laboratório.

**Concluir quando** duas sessões puderem evoluir independentemente, mudanças de câmera não alterarem os dados físicos e respostas atrasadas de um cenário anterior não substituírem o cenário ativo.

### Verificação da etapa 4

- O [mapa de estado](../tecnica/arquitetura.md#quem-lê-e-altera-o-estado) identifica os responsáveis pela leitura e escrita, os dados salvos e as cópias de apresentação. Os comandos `tides` e `resume` isolam os ajustes de maré e a transferência de estado entre motores. O formato dos cenários permanece na versão 1.
- `node tests/local-engine.cjs` verificou dois motores carregados a partir do mesmo cenário, com progressão, marés e passos de integração independentes. `node tests/comparison.cjs` simulou mensagens e erros após o encerramento da comparação.
- `node tests/ui-earth.cjs` verificou a câmera sem alterações físicas, troca de sistemas, desfazer no laboratório, cancelamento de replay com e sem worker e descarte de quadros, progresso e resultados tardios.
- `npm run build -- --portable` reconstruiu as duas edições. O Prettier 3 verificou os fontes e testes alterados.
- `npm test` passou na verificação de tipos e nas 45 suítes de `node tests/run.cjs`. `node tests/standalone.cjs` validou a montagem offline e o arquivo portátil foi conferido contra os scripts atuais.
- `ORBITA_GPU_CATALOG_SIZE=32 ORBITA_GPU_SIZE=512 bash tests/gpu-render.sh` passou com 5.033 renderizações em OpenGL ES por software, incluindo marés, impactos, anéis e cenários sem o Sol.

## Etapa 5 — Automatizar a qualidade do código

O [fluxo de integração contínua](../../.github/workflows/check.yml) usa Node.js 24 e os mesmos comandos da instalação local.

- [x] Fixar as versões de ESLint e Prettier como dependências de desenvolvimento. Respeitar os arquivos gerados e as exclusões existentes.
- [x] Criar `npm run lint`, `npm run format` e `npm run format:check`. Reservar a escrita em arquivos para o comando de formatação.
- [x] Avaliar o Knip para detectar código sem uso. Configurar as entradas do Rollup, os workers, os testes e as ferramentas de prévia antes de remover qualquer exportação.
- [x] Reduzir os parâmetros com tipo implícito `any` e verificar valores ausentes, começando pela física e pelos comandos. Ativar regras estritas progressivamente.
- [x] Criar `npm run check` para reunir as verificações sem repetir a checagem de tipos. Se o repositório usar GitHub, configurar o GitHub Actions para executar `npm ci` e `npm run check`.

**Concluir quando** uma instalação limpa executar as verificações com um único comando e detectar erros de formatação, tipos e comportamento sem corrigir os fontes automaticamente.

### Verificação da etapa 5

- `npm ci` instalou as versões fixadas. O ESLint e o Prettier rejeitaram exemplos inválidos em memória. O [projeto estrito](../../tsconfig.strict.json) detectou um parâmetro sem tipo e o uso de um valor possivelmente ausente em um arquivo temporário.
- O [Knip](../../knip.config.js) usa as entradas do Rollup, incluindo os workers, e reconhece os testes e as ferramentas de prévia. A análise passou sem remover exportações.
- Os [testes de módulos](../../tests/modules.cjs) cobrem satélites sem elementos orbitais e a rejeição de órbitas incompletas antes de inserir o corpo.
- `npm run check` passou com uma chamada a `npm run typecheck` e 45 suítes JavaScript. `npm run build -- --portable` e `node tests/standalone.cjs` passaram. O HTML portátil corresponde à montagem atual.
- Em 01/01/2027, o Prettier corrigiu a formatação de quatro módulos de renderização planetária e dois testes. Após `node build_offline.cjs`, `npm run check` passou no ESLint, Prettier, Knip, TypeScript e nas 58 suítes JavaScript.

## Etapa 6 — Ampliar a cobertura de testes

- [x] Classificar as suítes existentes em testes unitários, integração, navegador, regressão visual e desempenho. Preservar os comandos de execução durante a reorganização.
- [x] Medir a cobertura por módulo e priorizar regras críticas sem testes. Criar cenários pequenos e determinísticos com resultados esperados documentados.
- [x] Verificar conservação de energia e momento em cenários apropriados. Documentar tolerâncias numéricas e distinguir colisões dissipativas de órbitas conservativas.
- [x] Automatizar a abertura das edições local e portátil em navegador real, incluindo inicialização dos workers, pausa, salvamento e recarga.
- [x] Ampliar os [testes gráficos](../../tests/gpu-render.sh) para comparar orientações, resoluções e vistas. Verificar que planetas, luas e anéis permanecem inteiramente iluminados.

**Concluir quando** uma regressão deliberada em um cenário de teste for detectada pela suíte correspondente e a falha informar qual comportamento mudou. Remover a alteração deliberada após a verificação.

### Verificação da etapa 6

- O [guia de testes](../tecnica/arquitetura.md#escolha-dos-testes) registra as categorias, os comandos e as tolerâncias. Após `npm ci --offline`, `npm run check` passou com 46 suítes JavaScript. Os filtros `node tests/run.cjs unit` e `node tests/run.cjs performance` passaram com três e duas suítes, respectivamente.
- A medição inicial de `tests/modules.cjs` cobriu 6,92% das linhas de `integration.js`. Com os [cenários de conservação](../../tests/conservation.cjs), `npm run test:coverage` registrou 70,77% em `integration.js`, 100% em `gravity.js` e 78,35% em `fusion.js`. Os percentuais cobrem os fontes carregados diretamente pelo Node.
- `npm run build -- --portable`, `node tests/standalone.cjs` e `node tests/browser.cjs` passaram. O Chrome abriu ambas as edições, executou os workers de comparação e tempo e recuperou o relógio e os corpos do JSON após recarregar a página. O GitHub Actions executa `npm run test:browser` após a verificação padrão.
- `ORBITA_LIGHTING_ONLY=1 bash tests/gpu-render.sh` cobre 72 imagens de Terra, Lua e Saturno em quatro vistas, duas resoluções e três condições solares.
- Em uma cópia temporária, reduzir a velocidade orbital de √G/2 para √G/2,01 disparou a falha de energia relativa na primeira amostra (1,0099255 para 1 ± 10⁻⁹). Escurecer metade de uma imagem da Terra em memória também disparou a falha no quadrante afetado. Os originais passaram sem essas alterações.

## Etapa 7 — Padronizar constantes e unidades

- [x] Inventariar conversões repetidas e comparar com [units.js](../../src/core/physics/units.js) e [parameters.js](../../src/domain/planets/parameters.js).
- [x] Separar constantes científicas, limites de validação, parâmetros de balanceamento e ajustes visuais. Manter valores específicos junto do módulo que os utiliza.
- [x] Documentar unidades, fontes e aproximações. Conferir os limites entre massas terrestres e solares, quilômetros e UA, km/s e UA por dia, anos e dias.
- [x] Adicionar testes de ida e volta das conversões e comparar cenários determinísticos antes e depois de cada substituição.

**Concluir quando** cada conversão compartilhada tiver uma definição identificável, unidades documentadas e resultados equivalentes dentro das tolerâncias dos testes.

### Verificação da etapa 7

- `npm run check` passou no ESLint, Prettier, Knip, TypeScript e nas 47 suítes JavaScript.

- O [guia de unidades](../tecnica/unidades.md) registra as conversões, os consumidores, as referências e as aproximações. O núcleo concentra os fatores científicos. Os limites de velocidade e resfriamento são compartilhados pela validação e pelos módulos que aplicam essas regras.
- A comparação antes e depois da mudança produziu valores idênticos para a criação cartesiana da Terra, o voo radial e um salto de um ano com fluxo estelar. Os textos dos shaders de materiais e terreno também permaneceram idênticos.
- [tests/units.cjs](../../tests/units.cjs) cobre as conversões de ida e volta, o cenário de referência e o aquecimento de detritos em joules. `node tests/run.cjs unit` passou nas quatro suítes.
- `npm run build -- --portable` gerou as duas edições e os HTMLs conferem com a montagem atual. `node tests/browser.cjs` confirmou workers, pausa, exportação e reabertura em ambas.
- `ORBITA_LIGHTING_ONLY=1 bash tests/gpu-render.sh` passou nas 72 imagens de Terra, Lua e Saturno. A iluminação integral foi preservada.

## Etapa 8 — Evoluir a persistência dos cenários

- [ ] Guardar exemplos mínimos de salvamentos compatíveis, incluindo cenário vazio, ausência do Sol, civilização, expedições, impactos e relógio antigo.
- [ ] Documentar o formato de versão 1 e a versão do relógio. Revisar os contratos `SavedScenario` e `SimulationState` junto de [parseScenario](../../src/infrastructure/persistence/scenario.js).
- [ ] Separar leitura, migração, validação e escrita. Criar uma nova migração apenas quando houver uma mudança real de formato.
- [ ] Testar arquivos inválidos, versões desconhecidas e referências inconsistentes. Validar o cenário inteiro antes de substituir o estado ativo.

**Concluir quando** os exemplos antigos carregarem, puderem ser salvos e reabertos com os mesmos dados persistentes, e uma falha de importação mantiver o cenário ativo intacto.

## Etapa 9 — Medir desempenho e facilitar o diagnóstico

- [x] Definir cenários reproduzíveis para a visão galáctica, um sistema com muitas luas, uma colisão com detritos e um salto temporal longo.
- [x] Registrar navegador, hardware, resolução e quantidade de corpos. Medir tempo por quadro, integração física, renderização, comunicação com workers e memória quando disponível.
- [x] Medir o custo da cópia completa do estado em `LocalSimulation.request()` antes de propor mudanças.
- [x] Criar um painel opcional de diagnóstico, desativado por padrão, com FPS, tempos, quantidade de corpos e partículas e erro de energia.
- [x] Estabelecer limites de regressão com base em medições repetidas no mesmo ambiente.

**Concluir quando** for possível comparar duas versões nas mesmas condições, identificar o componente responsável por uma queda de desempenho e confirmar que o diagnóstico desligado não interfere na simulação.

### Verificação da etapa 9

- O [guia de desempenho](../tecnica/desempenho.md) descreve o painel opcional, as quatro cargas reproduzíveis, os resultados e os limites calculados a partir de cinco rodadas por versão. A cópia integral foi preservada.
- [tests/diagnostics.cjs](../../tests/diagnostics.cjs) verifica a detecção de regressão e a rejeição de cargas e ambientes incompatíveis. [tests/local-engine.cjs](../../tests/local-engine.cjs) compara os estados e confere que o diagnóstico desligado não consulta o relógio adicionalmente.
- ESLint, Prettier, Knip, TypeScript e as 48 suítes JavaScript passaram. A montagem portátil foi reconstruída. [tests/browser.cjs](../../tests/browser.cjs) verificou nas duas edições a ausência do painel por padrão, os workers, a pausa, a exportação e a reabertura.
- A comparação entre séries da mesma versão gerou avisos na primeira resposta da comparação orbital e no processamento do salto. O comparador sinaliza três medições acima do limite e falha a partir de quatro. Os [dados de referência](../desempenho-referencia.json) usam SwiftShader.
- `ORBITA_LIGHTING_ONLY=1 bash tests/gpu-render.sh` confirmou a iluminação integral nas 72 imagens de Terra, Lua e Saturno.

## Etapa 10 — Consolidar a documentação técnica

- [ ] Atualizar o [guia de arquitetura](../tecnica/arquitetura.md) com os responsáveis pelo estado, o fluxo de comandos e o ciclo dos workers.
- [ ] Documentar física, unidades, limites científicos, civilizações, persistência, renderização e shaders. Aproveitar os guias existentes em [docs/](..).
- [ ] Escrever exemplos completos de como adicionar um corpo, uma ação de laboratório e um efeito visual, incluindo os testes pertinentes.
- [ ] Registrar decisões arquiteturais relevantes com contexto, alternativas avaliadas e consequências. Manter um índice no [README](../../README.md).

**Concluir quando** uma pessoa com uma instalação limpa conseguir seguir os guias para executar o projeto, localizar uma regra, fazer uma alteração pequena e validá-la.

## Verificação após cada implementação

1. Consulte as [instruções do projeto](../../AGENTS.md). Edite os módulos em `src/` e preserve a abertura offline e os salvamentos existentes.
2. Em ambiente novo ou após mudanças no arquivo de dependências, execute `npm ci`. Durante a edição, use `npm run typecheck` e os testes específicos da área.
3. Execute `npm test` para verificar tipos, reconstruir o jogo e rodar as suítes JavaScript. Use `npm run build -- --portable` para atualizar também a edição de arquivo único.
4. Ao alterar a renderização, reconstrua `index.html`, execute os testes gráficos pertinentes e confira as vistas principal, de superfície, do laboratório, de comparação e a alternativa sem WebGL. Preserve a iluminação integral de planetas, luas e anéis, sem sombras ou hemisférios escurecidos. Mantenha README e prévias coerentes.
5. Marque as tarefas concluídas e registre qualquer pendência que afete a próxima etapa.
