# Entrada no Sistema Solar

**Medição pendente** · [Roadmap](../roadmap.md) · [Documentação](../README.md)

O objetivo é reduzir a espera entre o clique no Sol e o momento em que a câmera responde com fluidez. Acompanhar também a abertura da galáxia e a primeira colisão para detectar se a pausa apenas mudou de lugar.

**Próxima tarefa** — Fazer a etapa 1 no computador em que a espera chega a quase 40 segundos. Cada etapa pode ser concluída e registrada separadamente.

## O que já foi medido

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

- [ ] Registrar navegador, versão, GPU, aceleração por hardware, resolução e arquivo aberto (raiz do projeto ou versão de `dist/`).
- [ ] No painel Desempenho do navegador, ativar capturas de tela e gravar desde a galáxia até conseguir mover a câmera no Sistema Solar. Anotar a mensagem que fica visível durante a pausa.
- [ ] Voltar à galáxia e entrar novamente pelo Sol na mesma aba. Registrar essa segunda entrada em separado.
- [ ] Repetir o par de medições em três sessões novas, mantendo o mesmo enquadramento. Usar a mediana e guardar o pior tempo. Registrar a abertura da galáxia separadamente.

**Decisão** — Se a pausa maior coincidir com o primeiro desenho, seguir para a etapa 2. Se estiver na leitura das texturas, priorizar a etapa 5. Se ocorrer antes do clique no Sol, investigar a abertura da galáxia separadamente.

## 2. Testar dois shaders em um experimento isolado

- [ ] Guardar uma captura de referência da cena normal e manter o shader completo atual disponível para comparação.
- [ ] Em `src/rendering/planets/shaders.js`, montar uma variante para a cena inicial sem os cálculos de colisão e fusão. Preservar as funções compartilhadas e a aparência de todos os corpos visíveis, inclusive o Sol.
- [ ] Comparar o programa atual e a variante em sessões separadas. Inicializar apenas o programa em teste. Compilar ambos na entrada esconderia o ganho que queremos medir.
- [ ] Repetir o teste mudando o primeiro corpo desenhado. Comparar o tempo até a câmera responder e as capturas no mesmo instante da simulação.

**Decisão** — Integrar a variante somente se o ganho superar a variação entre execuções e a imagem estiver preservada. Se o resultado for inconclusivo, manter o programa atual e investigar a etapa 4 antes de ampliar a divisão.

## 3. Integrar a variante se o teste justificar

- [ ] Em `src/rendering/planets/webgl.js`, manter as localizações dos uniforms e atributos separadas por programa. Recriá-las após restauração do contexto WebGL.
- [ ] Em `src/rendering/planets/globe.js`, selecionar o programa conforme os efeitos necessários. Cobrir aproximação, impacto, fusão, resfriamento, crateras persistentes, repetição e cenários salvos.
- [ ] Manter o programa completo como alternativa se a variante falhar. Testar a troca entre corpos com e sem efeitos no mesmo quadro.
- [ ] Medir a primeira colisão. Se houver pausa, testar a preparação antecipada do programa completo antes de iniciar o efeito.

**Concluir quando** a exploração ficar mais rápida e a primeira colisão ocorrer sem uma nova pausa perceptível ou perda de efeitos.

## 4. Avaliar preparação antecipada do WebGL

- [ ] Medir separadamente a compilação, a vinculação do programa e o primeiro desenho em `src/rendering/planets/webgl.js` e `globe.js`.
- [ ] Testar a preparação após a galáxia estar interativa. Verificar se a navegação continua fluida e se um clique imediato no Sol reutiliza o trabalho em andamento.
- [ ] Avaliar `KHR_parallel_shader_compile` quando disponível. Manter o caminho compatível sem a extensão. Se a demora continuar no primeiro desenho, medir um desenho antecipado fora da tela.

**Decisão** — Comparar também o tempo total desde a abertura do jogo. Descartar a antecipação se ela travar a galáxia ou apenas deslocar a espera.

## 5. Investigar as texturas

- [ ] Em `preparePlanetTextures` e `src/ui/app/galaxy.js`, separar o tempo de espera por quadros, leitura e execução do pacote. Medir a decodificação das imagens e o envio ao WebGL à parte.
- [ ] Se a leitura dominar, testar lotes menores, priorizando os corpos visíveis. As imagens já vêm geradas. Medir antes de adicionar um cache persistente.
- [ ] Verificar a aproximação rápida da câmera, a troca de sistema e o funcionamento offline nas versões da raiz e de `dist/`.

## Verificação após cada mudança de renderização

- [ ] Editar os módulos em `src/` e reconstruir os arquivos derivados com `node build_offline.cjs`.
- [ ] Executar `node tests/run.cjs`. Quando houver EGL/GLES disponível, complementar com `bash tests/gpu-render.sh`.
- [ ] Conferir as vistas principal, de superfície, laboratório, comparação e alternativa sem WebGL. Manter planetas, luas e anéis inteiramente iluminados em qualquer orientação, sem sombras ou hemisférios escurecidos. Preservar texturas, cores, crateras e efeitos de impacto.
- [ ] Validar física, cenários salvos e funcionamento offline. Manter README e prévias coerentes com a iluminação sem sombras.
- [ ] Repetir a etapa 1 e registrar o resultado antes de iniciar outra otimização.

## Registro de resultados

Usar uma linha por versão e ambiente. Registrar tempos em segundos e comparar apenas medições feitas nas mesmas condições.

| Data e ambiente | Mudança | Galáxia interativa | Primeira entrada (mediana / pior) | Reentrada | Pausa na primeira colisão | Decisão |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| | Referência local | | | | | |
