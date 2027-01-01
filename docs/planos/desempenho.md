# Entrada no Sistema Solar

**Perda do WebGL reproduzida na GPU Intel** · [Roadmap](../roadmap.md) · [Documentação](../README.md)

O objetivo é reduzir a espera entre o clique no Sol e o momento em que a câmera responde com fluidez. Acompanhar também a abertura da galáxia e a primeira colisão para detectar se a pausa apenas mudou de lugar.

**Próxima tarefa** — Dividir a preparação gráfica e verificar a entrada com cache vazio no Chrome com o driver padrão.

## Nitidez no início da colisão

O [teste do renderizador](../../tests/planet-renderer.cjs) simulou um quadro de 550 ms antes do contato Lua–Terra. Aos 0,1 s, o recorte de 640 pixels recebia apenas 128 pixels de detalhe. Após [ajustar a resolução do impacto](../tecnica/desempenho.md#primeira-colisão-planetária), o teste confirmou os 640 pixels esperados. Os testes de preparação e de magma também passaram. Resta medir a fluidez em GPU física.

## Correção da perda do WebGL

- [x] Reproduzir o aviso em hardware e identificar a etapa que interrompe a conexão.
- [ ] Preparar as superfícies e os efeitos em programas menores, sem mudar a resolução, os materiais ou a iluminação.
- [ ] Impedir que a perda do contexto durante a carga libere um sistema incompleto ou inicie um ciclo de recompilação.
- [ ] Validar a entrada e o primeiro contato na GPU afetada, em WebGL por software e nas duas edições offline.

**Concluir quando** o primeiro quadro e os controles funcionarem com o cache vazio, os efeitos estiverem disponíveis no primeiro contato e uma interrupção recuperável mantiver o cenário.

## Referência histórica antes da separação dos programas gráficos

Primeira entrada pelo Sol no Chrome com SwiftShader, que renderiza por software. Os valores abaixo vêm da execução que esperou pela conclusão dos primeiros desenhos.

| Medida | Tempo |
| --- | ---: |
| Preparação do pacote de texturas de 38 MB | 2,40 s |
| Inicialização explícita do WebGL dos planetas | 0,48 s |
| Do clique ao pedido de fechamento da tela de carregamento | 2,93 s |
| Primeiro desenho, Netuno | 7,60 s |
| Desenhos seguintes, Urano, Terra e Mercúrio | 23, 8 e 7 ms |
| Segunda entrada na mesma sessão até o primeiro callback de animação | 0,57 s |

Os tempos se sobrepõem. Os 2,93 s já incluem as texturas e a inicialização. Pedir o fechamento da tela não garante que o navegador já exibiu a cena.

Em outra execução, sem forçar a espera pelo resultado do desenho, houve uma pausa de 7,4 s entre os primeiros quadros. A espera de quase 40 s relatada no computador do jogador ainda precisa ser reproduzida.

**Hipótese principal** — O driver pode fazer trabalho adicional no primeiro uso do shader que reúne superfícies, estrelas, pequenos corpos e efeitos de colisão. Netuno foi o primeiro corpo desenhado. Falta testar se a demora acompanha o primeiro desenho ao trocar o corpo e se um shader menor reduz a pausa.

## 1. Medir a referência sem mudar o jogo

- [x] Registrar navegador, versão, GPU, aceleração por hardware, resolução e arquivo aberto (raiz do projeto ou versão de `dist/`).
- [ ] Somente a [pedido explícito do usuário](../../AGENTS.md#testes-no-navegador), ativar capturas de tela no painel Desempenho do navegador e gravar desde a galáxia até conseguir mover a câmera no Sistema Solar. Anotar a mensagem que fica visível durante a pausa.
- [x] Voltar à galáxia e entrar novamente pelo Sol na mesma aba. Registrar essa segunda entrada em separado.
- [x] Repetir o par de medições em três sessões novas, mantendo o mesmo enquadramento. Usar a mediana e guardar o pior tempo. Registrar a abertura da galáxia separadamente.

**Decisão** — Se a pausa maior coincidir com o primeiro desenho, seguir para a etapa 2. Se estiver na leitura das texturas, priorizar a etapa 5. Se ocorrer antes do clique no Sol, investigar a abertura da galáxia separadamente.

## 2. Testar dois shaders em um experimento isolado

- [x] Guardar uma captura de referência da cena normal e manter o shader completo atual disponível para comparação.
- [x] Em `src/rendering/planets/shaders.js`, montar uma variante para a cena inicial sem os cálculos de colisão e fusão. Preservar as funções compartilhadas e a aparência de todos os corpos visíveis, inclusive o Sol.
- [x] Comparar o programa atual e a variante em sessões separadas. Inicializar apenas o programa em teste. Compilar ambos na entrada esconderia o ganho que queremos medir.
- [ ] Repetir o teste mudando o primeiro corpo desenhado. Comparar o tempo até a câmera responder e as capturas no mesmo instante da simulação.

**Decisão** — Integrar a variante somente se o ganho superar a variação entre execuções e a imagem estiver preservada. Se o resultado for inconclusivo, manter o programa atual e investigar a etapa 4 antes de ampliar a divisão.

## 3. Integrar a variante se o teste justificar

- [x] Em `src/rendering/planets/webgl.js`, manter as localizações dos uniforms e atributos separadas por programa. Recriá-las após restauração do contexto WebGL.
- [ ] Em `src/rendering/planets/globe.js`, selecionar o programa conforme os efeitos necessários. Cobrir aproximação, impacto, fusão, resfriamento, crateras persistentes, repetição e cenários salvos.
- [x] Manter o programa completo como alternativa se a variante falhar. Testar a troca entre corpos com e sem efeitos no mesmo quadro.
- [x] Medir a primeira colisão. Se houver pausa, testar a preparação antecipada do programa completo antes de iniciar o efeito.

**Concluir quando** a exploração ficar mais rápida e a primeira colisão ocorrer sem uma nova pausa perceptível ou perda de efeitos.

## 4. Avaliar preparação antecipada do WebGL

- [x] Medir separadamente a compilação, a vinculação do programa e o primeiro desenho em `src/rendering/planets/webgl.js` e `globe.js`.
- [ ] Testar a preparação após a galáxia estar interativa. Verificar se a navegação continua fluida e se um clique imediato no Sol reutiliza o trabalho em andamento.
- [ ] Avaliar `KHR_parallel_shader_compile` quando disponível. Manter o caminho compatível sem a extensão. Se a demora continuar no primeiro desenho, medir um desenho antecipado fora da tela.

**Decisão** — Comparar também o tempo total desde a abertura do jogo. Descartar a antecipação se ela travar a galáxia ou apenas deslocar a espera.

## 5. Investigar as texturas

- [ ] Em `preparePlanetTextures` e `src/ui/app/galaxy.js`, separar o tempo de espera por quadros, leitura e execução do pacote. Medir a decodificação das imagens e o envio ao WebGL à parte.
- [ ] Se a leitura dominar, testar lotes menores, priorizando os corpos visíveis. As imagens já vêm geradas. Medir antes de adicionar um cache persistente.
- [x] Verificar a aproximação rápida da câmera, a troca de sistema e o funcionamento offline nas versões da raiz e de `dist/`.

## Verificação após cada mudança de renderização

- [x] Editar os módulos em `src/` e reconstruir os arquivos derivados com `node build_offline.cjs`.
- [x] Executar `node tests/run.cjs`. Quando houver EGL/GLES disponível, complementar com `bash tests/gpu-render.sh`.
- [x] Conferir as vistas principal, de superfície, laboratório, comparação e alternativa sem WebGL. Manter planetas, luas e anéis inteiramente iluminados em qualquer orientação, sem sombras ou hemisférios escurecidos. Preservar texturas, cores, crateras e efeitos de impacto.
- [x] Validar física, cenários salvos e funcionamento offline. Manter README e prévias coerentes com a iluminação sem sombras.
- [ ] Repetir a etapa 1 e registrar o resultado antes de iniciar outra otimização.

## Registro de resultados

### Reprodução de 29/12/2026

Chrome 157.0.8103.78, Linux, Intel Graphics RPL-U, 1280 × 720, escala 1, arquivo da raiz, perfil temporário e cache do Mesa vazio. Com o driver padrão (ANGLE, OpenGL ES 3.2), a consulta síncrona de vinculação bloqueou por 9,00 s nas superfícies e 15,72 s nos efeitos. Aos 27,25 s após o clique, a galáxia e os planetas tinham perdido os contextos. O aviso foi exibido. Uma restauração repetiu a perda no mesmo programa.

Com ANGLE sobre Vulkan, uma abertura com cache preenchido levou 0,87 s. A primeira entrada com cache vazio demorou 35,13 s. Numa medição isolada, os primeiros desenhos da estrela, da superfície e do impacto levaram respectivamente 0,44 s, 7,25 s e 26,95 s. A leitura das texturas não explica essa pausa.

### Séries anteriores

Usar uma linha por versão e ambiente. Registrar tempos em segundos e comparar apenas medições feitas nas mesmas condições.

| Data e ambiente | Mudança | Galáxia interativa | Primeira entrada (mediana / pior) | Reentrada | Pausa na primeira colisão | Decisão |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| 28/12/2026 · Chrome, SwiftShader | Antes | 6,18 | 14,67 / 15,17 | 0,31 | 1,32 | Referência |
| 28/12/2026 · Chrome, SwiftShader | Mapas antecipados, carga de CPU variável | 5,00 | 15,46 / 27,70 | 0,87 | 1,72 | Repetir sem concorrência |

### Verificação de 28/12/2026

Chrome 157.0.8103.78, Linux, SwiftShader via ANGLE, sem aceleração por hardware, 1280 × 720, escala 1. Três processos novos por série, cache de shaders em disco desligado, `index.html` da raiz, relógio pausado. O tempo até a galáxia termina no fechamento do diálogo inicial. A entrada vai de `openPlanetarySystem('sun')` ao primeiro callback de animação depois da carga. A reentrada repete esse percurso na mesma aba. O contato mede o desenho da colisão Lua–Terra até ler um pixel. Os valores são medianas, com o pior tempo também indicado para a entrada.

O primeiro desenho dominou a carga. Na referência, a tela de carga fechou em 13,87 s na mediana. Com a [preparação dos mapas](../tecnica/desempenho.md#primeira-entrada-em-um-sistema), a rodada isolada chegou ao primeiro quadro em 10,60 s. As demais coincidiram com outros testes e a própria abertura da galáxia chegou a 11,51 s. A série concorrente não permite estimar o ganho no computador do jogador. A extensão `KHR_parallel_shader_compile` não estava disponível.

A variante de terreno retira 8.300 caracteres de GLSL de cada um dos dois programas quando os mapas estão prontos. `node tests/impact-startup.cjs` verificou as entradas com mapas prontos, ausentes e atrasados, a recusa da variante, a restauração do contexto e o reaproveitamento dos programas. `node tests/surface-maps.cjs` validou os 19 mapas, a procedência do material original e a ausência de WebGL. `node build_offline.cjs --portable`, `npm run typecheck`, ESLint e Prettier passaram nos arquivos verificados.

### Segunda verificação de 28/12/2026

Relato atual de 10 s. No Chrome 157.0.8103.78, Linux, SwiftShader a 1280 × 720, três sessões novas do arquivo da raiz deram 4,96, 5,25 e 6,00 s até o primeiro callback após a entrada. A preparação antecipada na galáxia travou um quadro por 3,70 s e foi descartada. Usar o programa de impacto em toda aproximação também elevou o custo do desenho.

A [separação do material estelar](../tecnica/desempenho.md#primeira-entrada-em-um-sistema) reduziu o tempo entre o início da visão geral e o início das superfícies de 0,92 s para 0,10 s na mediana. Antes de agrupar as sincronizações, as entradas levaram 4,63, 4,67 e 5,92 s. Em uma comparação local com a versão anterior, 15 astros em duas escalas diferiram em quatro pixels na Terra entre os 480 mil pixels do quadro. A preparação dos efeitos de impacto continuou antes da liberação da câmera. A medição em GPU física segue pendente.

Verificações de 28/12/2026

- `node build_offline.cjs --portable` reconstruiu as duas edições. As 51 suítes de `node tests/run.cjs` passaram, incluindo física, cenários, troca de sistema e alternativa sem WebGL.
- `node tests/browser.cjs` passou nas duas edições, com câmera, pausa, exportação, reabertura e primeiro impacto Lua–Terra sem nova vinculação de programas.
- `ORBITA_LIGHTING_ONLY=1 bash tests/gpu-render.sh` confirmou a iluminação integral da Terra, da Lua e de Saturno em quatro vistas, duas resoluções e três condições solares.
- Depois de reforçar o tratamento de falhas do driver, `node tests/impact-startup.cjs` e `node tests/planet-renderer.cjs` passaram novamente. `npm run typecheck`, ESLint e Prettier passaram nos arquivos verificados.

Na série final, três pares alternaram a cópia anterior do renderizador com a edição nova em processos independentes do Chrome, com o mesmo catálogo e o cache de shaders em disco desligado. A carga de CPU variou. Uma série anterior da edição nova em paralelo com os testes teve mediana de 5,92 s e ficou fora dos pares.

| Versão | Entrada 1 | Entrada 2 | Entrada 3 | Mediana | Reentrada mediana | Contato mediano |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Anterior | 6,27 s | 8,67 s | 8,95 s | 8,67 s | 81 ms | 164 ms |
| Nova | 4,53 s | 6,92 s | 7,09 s | 6,92 s | 79 ms | 161 ms |

A mediana caiu 1,75 s (20%). O primeiro contato reutilizou o programa preparado nas seis sessões, sem erro WebGL. A variação entre processos limita a extrapolação para outros computadores.
