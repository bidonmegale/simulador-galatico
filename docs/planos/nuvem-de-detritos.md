# Plano visual da nuvem de detritos em colisões planetárias do Galaxy Simulator

**Revisão pendente** · [Roadmap](../roadmap.md) · [Documentação](../README.md)

**Próxima tarefa** — Repetir a colisão de Marte com a Terra nas câmeras frontal e oblíqua. Comparar com as capturas da proposta antes de decidir quais fases ainda precisam de ajustes.

**Resultado desejado.** Ao lançar Marte contra a Terra, o jogador deve conseguir escolher com os olhos um pedaço da crosta de Marte, vê-lo atravessar o vapor, acompanhar a faixa de poeira se esticando atrás dele e entender para onde o material foi. A mesma cena vista de perfil deve revelar a espessura da nuvem. Uma colisão frontal deve produzir uma silhueta diferente da colisão oblíqua.

**Primeira entrega recomendada.** Implementar as fases 1 e 2 juntas. Elas resolvem o principal problema visível na sequência atual, a quebra de continuidade entre a faixa quente e o arco de aglomerados. As fases 3 a 5 refinam os materiais, diferenciam os encontros e completam a leitura dos destinos. Os testes de cada fase fazem parte da respectiva entrega.

> Este plano registra a proposta original. Os caminhos em `static/*.js` indicam arquivos gerados. Consulte o [mapa dos módulos](../tecnica/arquitetura.md) e edite os fontes em `src/rendering/planets/`.

## Referências científicas e decisões de arte

| O que as referências mostram | Como aproveitar no jogo |
|---|---|
| Em simulações de colisões entre embriões planetários, o vapor é lançado com direções preferenciais. A distribuição varia com o ângulo e a razão entre as massas. [Watt, Leinhardt e Su](https://arxiv.org/abs/2101.05106) | Usar a normal do contato para a abertura inicial e a componente tangencial da velocidade para deslocar a crista do leque. Ajustar alcance e largura também ao tamanho relativo dos corpos. |
| Em alguns impactos oblíquos simulados, parte do projétil é esticada em um braço, que desenvolve concentrações de material. Alguns fragmentos voltam ao alvo. [Estudo de simulações do impacto formador da Lua](https://doi.org/10.3847/1538-4357/ab50b9) | Preservar por alguns instantes a identidade visual de pedaços da crosta. Dar ao braço uma base espessa, uma ponta que avança e intervalos que se abrem conforme o material se separa. |
| A animação do cenário Terra–Theia permite acompanhar grandes massas durante horas físicas, inclusive uma concentração que acaba em órbita. É um desfecho possível para condições específicas. [Animação e contexto da NASA e de Durham](https://www.nasa.gov/solar-system/collision-may-have-formed-the-moon-in-mere-hours-simulations-reveal/) | Usar o movimento das massas como referência. Condicionar o desfecho aos pacotes produzidos pelo motor. Os tempos abaixo são segundos de apresentação escolhidos para o jogador. |
| Fragmentos grandes e grãos formados pela condensação do vapor compõem populações com evoluções diferentes. Material que escapa do planeta pode continuar em órbita da estrela. [Jackson e Wyatt](https://academic.oup.com/mnras/article/425/1/657/1002593) | Na escala da cena, representar o material fino pela densidade da faixa e os blocos pela silhueta e pelo giro. Interpretar “fuga” como fuga do remanescente planetário. |

A paleta, a duração do brilho e o número de fragmentos em destaque são escolhas artísticas. A iluminação dos planetas, luas e anéis deve ser integral em qualquer orientação e em todas as vistas. Construir profundidade com sobreposição, transparência, espessura, giro e diferenças próprias dos materiais. Conservar as texturas, crateras e cicatrizes de impacto.

## Ponto de partida e preparação das capturas

O jogo já possui vapor volumétrico com dobras e filamentos, placas rochosas, uma base ancorada ao contato e trajetórias distintas para material orbital, em retorno e em fuga. O braço interno pode avançar mais depressa que o externo. Na prévia oblíqua, a olho nu, o arco tardio parece uma sequência de manchas claras parecidas. Na frontal, várias pontas do leque têm brilho e largura próximos. Esses são os dois alvos visuais das primeiras comparações. [Sequência orbital atual](../images/pluma-ejecao-orbital.webp) · [Frontal em dois ângulos de câmera](../images/pluma-frontal.webp) · [Detalhe dos blocos entre filamentos](../images/pluma-filamentos.webp)

Antes da primeira alteração, gravar Marte contra Terra a 12 km/s e 25° de lançamento. Usar o mesmo estado inicial, enquadramento, resolução e nível de qualidade nas comparações. Guardar um vídeo curto e os quadros de 1, 3, 6 e 9 s. Repetir a 0° e girar a câmera 54° para reproduzir a segunda vista da prévia frontal. Registrar o tempo por quadro durante o pico do efeito no mesmo dispositivo. A câmera fixa permite atribuir cada mudança à nuvem.

| Tempo de apresentação no caso oblíquo | Pergunta que a captura deve responder |
|---|---|
| 1 s | Consigo localizar o contato e ver de que corpo a matéria está se soltando? |
| 3 s | Consigo escolher uma placa entre as dobras, enquanto a base ainda alimenta o braço? |
| 6 s | Reconheço a mesma placa pelo contorno ou pelo veio mineral? Vejo o braço interno começar a ultrapassar o externo? |
| 9 s | Consigo seguir a curva por seus trechos densos e seus vãos? O destino de algum material já fica claro? |

## Fase 1 — Ligar visualmente o contato ao braço

**Objetivo.** Atravessar os primeiros segundos sem perder de vista a origem dos blocos. A peça mais interessante para seguir é uma placa larga que começa parcialmente encoberta, gira e volta a aparecer à frente da borda do vapor.

1. Selecionar duas ou três parcelas de eixo e velocidade diferentes entre os detritos sólidos do evento. Dar a cada peça um contorno estável e reconhecível, como uma lasca comprida ou uma placa com uma quina quebrada. Derivar as variações de uma semente estável do pacote. Priorizar a cor ou um detalhe mineral do projétil quando sua origem estiver registrada.
2. Amostrar a posição em coordenadas do mundo usando as trajetórias já calculadas. Orientar a placa pelo deslocamento local e acrescentar giro próprio contínuo. Na vista de perfil, a placa deve alternar naturalmente entre face larga e borda estreita.
3. Usar uma abertura existente entre as dobras para revelar a peça. Na passagem do volume inicial para o braço desenhado em Canvas, compartilhar a posição e a identidade da parcela. Fazer os pesos das duas representações variarem em conjunto para evitar duplicação, salto de tamanho ou clarão na troca.
4. Alimentar a raiz da faixa durante a emissão e deixar a ponta avançar. O rastro próximo da placa começa estreito e pode se misturar à corrente. Manter um espaço legível entre a peça principal e o núcleo mais brilhante do contato.

**Onde trabalhar.** Começar em `impactArmPaths`, `drawImpactArm` e na seleção de sólidos por `giantSolidEjecta`. Conferir a composição das placas com `giantEjectaVolume` antes de mudar o shader. [Renderizador planetário](../../static/planet-renderer.js)

**Aceite.** Identificar a mesma peça aos 3 e 6 s em duas orientações da câmera. Verificar quadro a quadro a transição do vapor para o braço e a passagem por trás do globo. Repetir no detalhe baixo e preservar pelo menos a peça principal na escala em que o braço é visível.

## Fase 2 — Abrir vãos e dobras na corrente

**Objetivo.** Fazer a faixa mudar de forma enquanto viaja. A parte interna adianta, uma dobra se estreita e um vão cresce entre dois grupos. Isso dá escala à colisão mesmo quando o planeta ocupa poucos pixels.

1. Distribuir densidade ao longo das trajetórias com variação contínua sobre parcelas vizinhas. Alternar um trecho longo, uma concentração curta e uma região rarefeita. Variar essa distribuição por evento e manter o padrão preso ao material durante o movimento.
2. Alongar os elementos visuais na direção da trajetória projetada. Ao olhar na direção do fluxo, encurtar o alongamento aparente. Nas curvas, recalcular a direção local para evitar segmentos que atravessem a dobra.
3. Aproveitar o avanço relativo das faixas interna e externa para esticar e estreitar as ligações. Onde as trajetórias se sobrepõem só em projeção, preservar sua ordem de profundidade. Um vão deve acompanhar a matéria ao girar a câmera.
4. Começar com o orçamento de amostras atual. Reaproveitar as texturas de poeira em cache, redefinindo orientação, tamanho e opacidade. No detalhe baixo, conservar primeiro o contorno da faixa, a separação entre os grupos e as peças da fase 1.

**Onde trabalhar.** `drawImpactArm` controla a corrente próxima ao contato. `drawDebrisStreams` desenha as faixas dos pacotes orbitais. Examinar as duas nas mesmas capturas, inclusive no intervalo em que ambas contribuem para a imagem. [Desenho das correntes](../../static/planet-renderer.js) · [Testes de densidade e orçamento](../../tests/debris-visuals.cjs)

**Aceite.** Na sequência de 6 a 9 s, acompanhar um vão se alargando enquanto os dois lados continuam em movimento. Conferir em tamanho de celular que a direção do braço é legível. Na pausa da apresentação de Gênese, os nós e vãos devem ficar estáveis. Comparar o custo por quadro com a captura inicial antes de aumentar a contagem de amostras.

## Fase 3 — Separar vapor, material fundido e rocha pelo resfriamento

| Material | No contato | Durante a expansão | Quando a emissão diminui |
|---|---|---|---|
| Vapor | Base compacta junto à superfície e borda suave | Volume se alarga com regiões de densidades diferentes | A periferia se torna transparente primeiro e deixa ver o que passa por trás |
| Material fundido | Pequena região branco-quente e dobras âmbar | Lâminas finas se esticam e perdem brilho em ritmos diferentes | Persistem pontos de incandescência em algumas bordas e veios |
| Rocha e poeira mineral | Placas surgem por aberturas entre as dobras | O giro revela crosta, fraturas e contornos irregulares | As peças maiores seguem visíveis quando o brilho e a poeira fina diminuem |

1. No volume, ajustar densidade e emissão separadamente. Concentrar o maior brilho perto do contato, onde há material quente suficiente. Dar às pontas pouca espessura e uma queda de opacidade progressiva.
2. No braço, suavizar a troca atual entre os dois materiais de poeira. Usar idade desde a emissão de cada parcela, de modo que a base possa continuar quente quando a ponta já estiver mineral. Avaliar misturas pré-calculadas em cache se desenhar duas camadas por parcela pesar no celular.
3. Regular a soma do brilho nas sobreposições para que a crosta e os vãos continuem legíveis sobre o planeta refundido. Usar a textura do bloco como referência durante o giro.

**Aceite.** Pausar num quadro intermediário e identificar os três materiais também em tons de cinza. Acompanhar uma parcela durante o resfriamento e conferir que a cor muda suavemente. Repetir com a estrela em outra direção e ausente, verificando a iluminação integral dos corpos e anéis. [Volume planetário e materiais do braço](../../static/planet-renderer.js) · [Verificações sem estrela](../../tests/no-sun.cjs)

## Fase 4 — Diferenciar os tipos de encontro

| Encontro de controle | Direção de arte | Verificação |
|---|---|---|
| Marte–Terra frontal, 0° | Abrir a cortina ao redor do contato. Variar a altura e o momento da ruptura entre setores. Uma borda ainda alimentada pode conviver com outra já translúcida. | Girar a câmera e identificar a abertura da cortina e sua espessura. Conferir que a orientação da câmera não escolhe o lado de maior densidade. |
| Marte–Terra oblíquo, 25° | Usar a direção tangencial do contato para conduzir o olhar da base até a ponta. Preservar uma dobra interna adiantada e uma faixa externa mais aberta. | Comparar com o frontal à mesma velocidade, distância e idade. O sentido do lançamento deve ser reconhecível na silhueta. |
| Encontro rasante com dois sobreviventes | Mostrar a continuidade do movimento dos dois corpos. Consultar a ejeção registrada antes de atribuir poeira ou placas ao encontro. | Selecionar um evento com `second_survivor` e conferir a correspondência entre material desenhado, registro do evento e sobreviventes. |
| Dois gigantes gasosos | Diferenciar camadas pela largura da borda, densidade e velocidade de expansão. Dar ao vapor uma crista que se desfaz à medida que as camadas se separam. | Conferir uma imagem em cores e outra em cinza. O volume deve manter a leitura atmosférica, sem placas de crosta ou blocos minerais. |
| Meteoro pequeno como controle | Preservar sua sequência local de escavação, cortina e dispersão. | Repetir uma queda em superfície rochosa e conferir que continua seguindo a apresentação de meteoro. |

**Implementação.** Partir da classificação do evento, da obliquidade, da energia e do tamanho relativo que o jogo já fornece. Fazer uma varredura de ângulos intermediários para descobrir saltos na abertura ou inversões da corrente. Manter a câmera e os controles existentes durante a comparação. [Registro de colisões](../../static/collisions.js) · [Teste da apresentação de impacto](../../tests/impact-cinema.cjs)

## Fase 5 — Mostrar o destino da matéria

1. **Retorno ao planeta.** Seguir o pacote de retorno em sua curva descendente. Se a chegada estiver visível, fazer a faixa convergir para um ponto da superfície e marcar a chegada com um breve brilho local proporcional ao material representado. Uma chegada no lado oculto deve respeitar a profundidade. Em movimento reduzido, preservar a leitura pela posição final.
2. **Permanência em órbita.** Fundir visualmente a ponta ligada ao planeta com as faixas de poeira persistentes. Usar a fase e o plano orbital do pacote correspondente. Verificar a continuidade de posição, espessura e opacidade ao passar da animação de impacto para o disco. Quando a simulação registrar acreção, a concentração de material deve crescer no lugar ocupado pelos pacotes envolvidos.
3. **Fuga do remanescente.** Aumentar progressivamente o espaçamento aparente dos fragmentos conforme avançam na trajetória de escape. Fazer a poeira rarear com a expansão. Deixar uma peça sólida acompanhar a ponta enquanto estiver dentro do enquadramento.
4. **Vincular a imagem ao evento.** Consultar `ejecta_budget`, `impact_streams` e `impact_disk` quando presentes. Em dados antigos, usar as trajetórias disponíveis. Cada elemento de destaque representa uma parcela visual dos pacotes físicos. Preservar massa, dano, órbitas, número de luas e resultados de salvamento.

**Aceite.** Conferir um caso com retorno, um com material orbital e um com fuga, podendo aproveitar o mesmo evento quando registrar os três. Conferir também um destino com massa zero. Em colisões repetidas, a nova pluma deve se ligar ao lote novo, com os anéis e luas anteriores nas próprias trajetórias. Salvar e reabrir deve conservar os detritos persistentes e respeitar o comportamento existente dos efeitos transitórios. [Pacotes físicos](../../static/collisions.js) · [Estado exposto ao renderizador](../../static/local-engine.js) · [Testes de detritos](../../tests/debris.cjs)

## Verificação e entrega de cada alteração visual

- **Comparação de imagens.** Repetir a cena inicial nas mesmas condições. Guardar uma sequência na escala normal de jogo e um recorte que permita examinar a peça principal. Usar o mesmo instante e o mesmo enquadramento em cada par antes/depois. A captura em escala normal decide se a mudança melhora o jogo.
- **Vistas e acessibilidade.** Inspecionar vista principal, superfície, laboratório, comparação e alternativa sem WebGL. Em cada uma, verificar profundidade e iluminação integral dos globos, luas e anéis. Na alternativa simplificada, priorizar a direção da corrente, o material e sua silhueta. Respeitar a preferência de movimento reduzido e verificar a pausa onde disponível.
- **Desempenho.** Medir tempo mediano de quadro e percentil 95 durante a mesma janela da colisão, com o mesmo nível de qualidade, na mesma máquina. Repetir num celular disponível e registrar aparelho e resolução. Se houver piora, medir separadamente o volume e o desenho das faixas antes de remover detalhes. Conservar o cache de texturas e os limites de amostras já testados.
- **Testes e versão offline.** Na raiz do projeto, usar os comandos abaixo após alterações de renderização. A suíte geral reconstrói o HTML offline. A suíte específica de visuais de detritos é invocada separadamente. Abrir depois o arquivo offline e repetir o caso Marte–Terra pelo fluxo normal do jogo.

```bash
node tests/debris-visuals.cjs
node tests/run.cjs
bash tests/gpu-render.sh /tmp/orbita-validacao-nuvem
```

Ao concluir cada entrega visual, atualizar as prévias afetadas e o trecho correspondente do README com os cenários, a orientação da câmera e os segundos de apresentação. Para decidir se as fases 1 e 2 estão prontas, mostrar a sequência sem rótulos e pedir a alguém que aponte a mesma placa aos 3 e 6 s e indique para onde ela segue. A resposta permite localizar exatamente o quadro em que a continuidade ainda precisa de ajuste.
