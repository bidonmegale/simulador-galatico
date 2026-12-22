# Melhorias de arquitetura do Galaxy Simulator

As etapas 1 e 2 estabeleceram a [arquitetura modular](docs/arquitetura.md) e os [contratos compartilhados](src/types/). O TypeScript verifica os arquivos JavaScript com JSDoc. A adoção é gradual e o modo estrito ainda está desativado.

A etapa 3 foi concluída. As etapas 4 a 10 permanecem abertas. Marque cada tarefa concluída e registre os testes executados junto da mudança. A ordem abaixo é uma recomendação. A automação da etapa 5 pode avançar em paralelo com a etapa 4.

## Etapa 3 — Dividir responsabilidades

O [guia de arquitetura](docs/arquitetura.md#onde-alterar-cada-comportamento) indica os módulos responsáveis por cada comportamento.

- [x] Em [galaxy-renderer.js](src/rendering/galaxy/galaxy-renderer.js), testar a projeção de pontos conhecidos com diferentes níveis de zoom, rotações e dimensões de tela.
- [x] Extrair os cálculos de câmera e projeção. Manter a interface pública de `GalaxyRenderer` para preservar os consumidores atuais.
- [x] Separar o desenho do buraco negro, dos brilhos estelares e dos rótulos quando cada parte puder ser testada isoladamente.
- [x] Em [genesis.js](src/ui/genesis.js), separar a sequência temporal, os controles de reprodução e o desenho da cena.
- [x] Em [simulation.js](src/application/simulation.js), separar a integração física, os saltos temporais e a atualização do catálogo. Manter a ordem dos eventos de colisão.
- [x] Revisar os controladores de [corpos](src/ui/app/bodies.js) e [navegação galáctica](src/ui/app/galaxy.js) para separar regras de seleção, manipulação do DOM e apresentação.

### Verificação da etapa 3

- `node tests/responsibilities.cjs` confirmou as projeções de referência antes e depois da extração. A suíte também cobre seleção de astros sobrepostos, rótulos, repetição da Gênese, dois contatos no mesmo passo e um quarto de órbita por integração e por salto.
- Uma comparação direta com os fontes anteriores encontrou resultados idênticos em 1.000 projeções e no estado dos 469 corpos do cenário inicial após 10 dias de integração, um salto de 36.525 dias e mais um dia de integração.
- `npm test` passou na verificação de tipos e nas 45 suítes de `node tests/run.cjs`. A montagem com `npm run build -- --portable` gerou as duas edições e `node tests/standalone.cjs` validou os arquivos.
- `tests/galaxy-gpu.cjs` passou no Chrome com SwiftShader, incluindo paridade de seleção entre WebGL e Canvas, redimensionamento e recuperação do contexto.
- `ORBITA_GPU_CATALOG_SIZE=32 ORBITA_GPU_SIZE=512 bash tests/gpu-render.sh` passou com 5.033 renderizações em OpenGL ES por software, incluindo os 4.783 sistemas extrasolares, anéis, materiais, impactos e vistas sem o Sol.

## Etapa 4 — Organizar o gerenciamento de estado

- [ ] Mapear quem lê e quem altera o estado físico, a progressão do jogo, a interface e os recursos de renderização. Começar por [state.js](src/ui/app/state.js) e pelo [controlador da simulação](src/ui/app/simulation.js).
- [ ] Definir quais dados pertencem ao cenário salvo, quais são cópias para apresentação e quais podem ser recalculados.
- [ ] Encaminhar alterações físicas pelos comandos definidos em [commands.d.ts](src/types/commands.d.ts). Revisar as escritas diretas no estado feitas pela interface.
- [ ] Isolar recursos compartilhados que possam interferir em outra sessão. Testar troca de cenário, operações pendentes dos workers, replay e desfazer no laboratório.

**Concluir quando** duas sessões puderem evoluir independentemente, mudanças de câmera não alterarem os dados físicos e respostas atrasadas de um cenário anterior não substituírem o cenário ativo.

## Etapa 5 — Automatizar a qualidade do código

O projeto já executa `npm run typecheck` antes de `npm test` e possui configuração do Prettier.

- [ ] Fixar as versões de ESLint e Prettier como dependências de desenvolvimento. Respeitar os arquivos gerados e as exclusões existentes.
- [ ] Criar `npm run lint`, `npm run format` e `npm run format:check`. Reservar a escrita em arquivos para o comando de formatação.
- [ ] Avaliar o Knip para detectar código sem uso. Configurar as entradas do Rollup, os workers, os testes e as ferramentas de prévia antes de remover qualquer exportação.
- [ ] Reduzir os parâmetros com tipo implícito `any` e verificar valores ausentes, começando pela física e pelos comandos. Ativar regras estritas progressivamente.
- [ ] Criar `npm run check` para reunir as verificações sem repetir a checagem de tipos. Se o repositório usar GitHub, configurar o GitHub Actions para executar `npm ci` e `npm run check`.

**Concluir quando** uma instalação limpa executar as verificações com um único comando e detectar erros de formatação, tipos e comportamento sem corrigir os fontes automaticamente.

## Etapa 6 — Ampliar a cobertura de testes

- [ ] Classificar as suítes existentes em testes unitários, integração, navegador, regressão visual e desempenho. Preservar os comandos de execução durante a reorganização.
- [ ] Medir a cobertura por módulo e priorizar regras críticas sem testes. Criar cenários pequenos e determinísticos com resultados esperados documentados.
- [ ] Verificar conservação de energia e momento em cenários apropriados. Documentar tolerâncias numéricas e distinguir colisões dissipativas de órbitas conservativas.
- [ ] Automatizar a abertura das edições local e portátil em navegador real, incluindo inicialização dos workers, pausa, salvamento e recarga.
- [ ] Ampliar os [testes gráficos](tests/gpu-render.sh) para comparar orientações, resoluções e vistas. Verificar que planetas, luas e anéis permanecem inteiramente iluminados.

**Concluir quando** uma regressão deliberada em um cenário de teste for detectada pela suíte correspondente e a falha informar qual comportamento mudou. Remover a alteração deliberada após a verificação.

## Etapa 7 — Padronizar constantes e unidades

- [ ] Inventariar conversões repetidas e comparar com [units.js](src/core/physics/units.js) e [parameters.js](src/domain/planets/parameters.js).
- [ ] Separar constantes científicas, limites de validação, parâmetros de balanceamento e ajustes visuais. Manter valores específicos junto do módulo que os utiliza.
- [ ] Documentar unidades, fontes e aproximações. Conferir os limites entre massas terrestres e solares, quilômetros e UA, km/s e UA por dia, anos e dias.
- [ ] Adicionar testes de ida e volta das conversões e comparar cenários determinísticos antes e depois de cada substituição.

**Concluir quando** cada conversão compartilhada tiver uma definição identificável, unidades documentadas e resultados equivalentes dentro das tolerâncias dos testes.

## Etapa 8 — Evoluir a persistência dos cenários

- [ ] Guardar exemplos mínimos de salvamentos compatíveis, incluindo cenário vazio, ausência do Sol, civilização, expedições, impactos e relógio antigo.
- [ ] Documentar o formato de versão 1 e a versão do relógio. Revisar os contratos `SavedScenario` e `SimulationState` junto de [parseScenario](src/infrastructure/persistence/scenario.js).
- [ ] Separar leitura, migração, validação e escrita. Criar uma nova migração apenas quando houver uma mudança real de formato.
- [ ] Testar arquivos inválidos, versões desconhecidas e referências inconsistentes. Validar o cenário inteiro antes de substituir o estado ativo.

**Concluir quando** os exemplos antigos carregarem, puderem ser salvos e reabertos com os mesmos dados persistentes, e uma falha de importação mantiver o cenário ativo intacto.

## Etapa 9 — Medir desempenho e facilitar o diagnóstico

- [ ] Definir cenários reproduzíveis para a visão galáctica, um sistema com muitas luas, uma colisão com detritos e um salto temporal longo.
- [ ] Registrar navegador, hardware, resolução e quantidade de corpos. Medir tempo por quadro, integração física, renderização, comunicação com workers e memória quando disponível.
- [ ] Medir o custo da cópia completa do estado em `LocalSimulation.request()` antes de propor mudanças.
- [ ] Criar um painel opcional de diagnóstico, desativado por padrão, com FPS, tempos, quantidade de corpos e partículas e erro de energia.
- [ ] Estabelecer limites de regressão com base em medições repetidas no mesmo ambiente.

**Concluir quando** for possível comparar duas versões nas mesmas condições, identificar o componente responsável por uma queda de desempenho e confirmar que o diagnóstico desligado não interfere na simulação.

## Etapa 10 — Consolidar a documentação técnica

- [ ] Atualizar o [guia de arquitetura](docs/arquitetura.md) com os responsáveis pelo estado, o fluxo de comandos e o ciclo dos workers.
- [ ] Documentar física, unidades, limites científicos, civilizações, persistência, renderização e shaders. Aproveitar os guias existentes em [docs/](docs/).
- [ ] Escrever exemplos completos de como adicionar um corpo, uma ação de laboratório e um efeito visual, incluindo os testes pertinentes.
- [ ] Registrar decisões arquiteturais relevantes com contexto, alternativas avaliadas e consequências. Manter um índice no [README](README.md).

**Concluir quando** uma pessoa com uma instalação limpa conseguir seguir os guias para executar o projeto, localizar uma regra, fazer uma alteração pequena e validá-la.

## Verificação após cada implementação

1. Consulte as [instruções do projeto](AGENTS.md). Edite os módulos em `src/` e preserve a abertura offline e os salvamentos existentes.
2. Em ambiente novo ou após mudanças no arquivo de dependências, execute `npm ci`. Durante a edição, use `npm run typecheck` e os testes específicos da área.
3. Execute `npm test` para verificar tipos, reconstruir o jogo e rodar as suítes JavaScript. Use `npm run build -- --portable` para atualizar também a edição de arquivo único.
4. Ao alterar a renderização, reconstrua `Abrir Galaxy Simulator.html`, execute os testes gráficos pertinentes e confira as vistas principal, de superfície, do laboratório, de comparação e a alternativa sem WebGL. Preserve a iluminação integral de planetas, luas e anéis, sem sombras ou hemisférios escurecidos. Mantenha README e prévias coerentes.
5. Marque as tarefas concluídas e registre qualquer pendência que afete a próxima etapa.
