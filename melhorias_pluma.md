# Melhorias nas plumas de impacto e na formação de luas

O jogador deve conseguir acompanhar a história do material lançado pelo impacto. Nos primeiros segundos, ele vê rocha atravessando o vapor. Ao avançar o tempo, consegue reconhecer o material que cai de volta, o que escapa e o que alimenta um disco. Se desse disco nascer uma lua, deve dar para apontar qual aglomerado cresceu até formá-la.

**Para usar em sessões separadas**, cole no Codex: “Leia `melhorias_pluma.md` e implemente apenas a fase N. Confira primeiro o comportamento atual. Entregue a mudança pelo fluxo normal do jogo, verifique o critério de aceite e registre o resultado no fim da fase.” Comece pela fase 1. As fases 1 a 5 seguem o mesmo impacto. A fase 6 trata dos meteoros pequenos e pode ser executada separadamente. A fase 7 verifica a sequência completa.

Use **Explorar de perto → Experimentos → Gênese · colisões de mundos** na vista normal. O Órbita já tem vapor volumétrico, pacotes de detritos, retorno e escape, acreção por encontros fora do limite de Roche e resfriamento lunar. Aproveite esses sistemas. As prévias antigas da apresentação cinematográfica de Gênese servem como referência histórica. A aprovação visual deve usar o jogo atual.

As melhorias usam as propriedades do alvo, do projétil e do encontro. Valem para todos os planetas que participam desses experimentos, inclusive exoplanetas e mundos criados pelo jogador. Os pares nomeados abaixo são cenários reproduzíveis para testar o comportamento.

## Fase 1 (implementada) — Enxergar os fragmentos nas plumas de colisões gigantes

Melhore a visibilidade dos fragmentos durante a ejeção sempre que a colisão produzir material sólido. Preserve a aparência do primeiro contato. Dimensione os fragmentos e a abertura da pluma pela escala dos corpos, pelo material e pela intensidade do encontro. Use o renderizador compartilhado, sem condições por nome ou identificador de planeta.

1. Reproduza Marte → Terra a 12 km/s e capture a sequência antes da mudança. Use a mesma câmera, o mesmo tamanho de imagem e os mesmos instantes para comparar depois. O quadro de 0,00 s registra o contato a preservar, e o de 2,50 s mostra a ejeção a melhorar. [Ver os três quadros de referência](previews/colisao-marte-terra.png)
2. Comece por `giantEjectaVolume` em `static/planet-renderer.js`, que desenha a pluma das colisões planetárias. Confira onde os fragmentos estão durante a expansão e como são desenhados em relação ao vapor. Se já houver rochas no lugar certo, aproveite essas rochas antes de criar partículas.
3. Faça a menor mudança que resolva o que aparece na captura. Se o vapor estiver encobrindo tudo, mantenha o núcleo quente e abra regiões mais translúcidas entre as partes densas à medida que a pluma se expande. Se as rochas se confundirem com o laranja, dê a algumas delas uma silhueta mineral irregular, com brilho concentrado nas partes quentes. Quero ver algumas cruzarem uma abertura e sumirem de novo atrás do vapor mais espesso.
4. Confira o resultado em movimento e no tamanho normal da janela. Em Marte → Terra, deve dar para seguir pelo menos dois fragmentos por vários quadros perto de 2,50 s. Repita com um planeta rochoso criado pelo jogador, de outro raio, e um projétil que produza ejeção sólida. Aplique o mesmo critério quando a pluma desse encontro se abrir, no ritmo próprio da colisão. Em um gigante gasoso, confira a aparência atmosférica e só exiba blocos se houver material sólido ejetado. Em cada caso, o vapor deve manter o volume aparente, o globo deve ocultar o material que passa atrás dele e o primeiro contato deve conservar a aparência original.
5. Restrinja a mudança ao visual da ejeção planetária. Preserve a física, os impactos de meteoros pequenos, o modo de movimento reduzido e a iluminação integral de planetas, luas e anéis, sem sombras. Reconstrua `Abrir Orbita.html` e execute as verificações abaixo. Atualize a prévia com capturas reais e mantenha o README coerente.

   ```bash
   node build_offline.cjs
   node tests/run.cjs
   ORBITA_CONTACT_ONLY=1 bash tests/gpu-render.sh
   ORBITA_FRACTURE_ONLY=1 bash tests/gpu-render.sh
   ```

Entregue a comparação antes/depois da ejeção e diga qual ajuste tornou os fragmentos visíveis. Encerre a rodada quando o critério visual estiver atendido.

**Resultado da fase 1.** No lançamento de Marte contra a Terra a 12 km/s e 25°, o quadro de 0,00 s ficou idêntico pixel a pixel. Aos 2,50 s, dois blocos na metade superior da pluma podem ser seguidos pelo giro e pelos veios incandescentes. O renderizador usa as trajetórias balísticas existentes para os blocos maiores e compõe o vapor à frente de cada um segundo a profundidade. [Comparação nos três instantes](previews/colisao-marte-terra.png) · [Sequência de 20 quadros, de 2,05 a 3,00 s de apresentação](previews/pluma-marte-terra.webp).

O encontro de Marte com Basalto, um planeta criado com 4.900 km de raio e 0,48 massa terrestre, também mostrou blocos acompanháveis de 2,30 a 2,70 s. No encontro de Saturno com Júpiter, a ejeção permaneceu atmosférica. [Capturas dos dois controles](previews/pluma-controles.png).

Verificação concluída no arquivo standalone reconstruído. Passaram as 39 suítes de `node tests/run.cjs` e as duas verificações gráficas de contato e fratura indicadas acima.

## Fase 2 (implementada) — Dar forma e evolução à pluma planetária

1. Capture a expansão do mesmo impacto de perfil e de uma segunda orientação. Observe onde a nuvem perde sua estrutura ou desaparece de uma vez. Conserve a leitura das rochas obtida na fase 1.
2. Em `giantEjectaVolume`, trabalhe primeiro a distribuição do vapor. Mantenha a base densa junto ao ponto de contato, deixe o leque se alargar na direção da ejeção e faça as bordas se desfazerem em velocidades diferentes. Use a direção do choque, a obliquidade e a intensidade já disponíveis. Varie o desenho na escala dos blocos visíveis antes de acrescentar ruído fino.
3. Compare um choque frontal e um oblíquo com o mesmo alvo, projétil e velocidade, ambos com contato confirmado. O lado de expansão do leque deve acompanhar a direção do segundo impacto ao girar a câmera. Preserve a oclusão pelo globo e a dissipação do volume ao final.

**Aceite.** Uma sequência de três capturas permite reconhecer expansão, abertura e dispersão. Em movimento, os filamentos evoluem de um quadro para o seguinte sem piscar. Repita o caso de 2,50 s da fase 1. Use a verificação gráfica de contato e uma captura da cena completa para conferir a sobreposição de rocha e vapor.

**Resultado da fase 2.** Na captura anterior, a borda da pluma ainda formava uma cortina larga aos 12,50 s. Agora, a base permanece no contato e as dobras mais altas avançam e se desfazem em ritmos diferentes. No choque a 25°, o leque acompanha o movimento tangencial de Marte. No frontal, ele se abre ao redor da normal ao contato. Os dois lançamentos atingiram a Terra a partir da configuração de 12 km/s. Cada sequência mostra 1,35 s, 2,50 s e 12,50 s de apresentação em duas orientações separadas por 54°. [Antes, a 25°](previews/pluma-antes.webp) · [Depois, a 25°](previews/pluma-obliqua.webp) · [Controle frontal](previews/pluma-frontal.webp).

Dois blocos na parte superior da pluma continuam acompanháveis entre 2,25 s e 2,80 s. Nos 12 quadros, os filamentos mudam de posição continuamente. A cena completa aos 2,50 s mostra onde o vapor cobre parcialmente a rocha. A verificação gráfica de contato confirmou a oclusão pelo globo, a emissão independente da direção da estrela e a extinção do volume. [Sequência em movimento](previews/pluma-filamentos.webp) · [Cena completa](previews/pluma-cena-completa.webp).

O standalone foi reconstruído. Passaram as 39 suítes de `node tests/run.cjs` e a verificação `ORBITA_CONTACT_ONLY=1 bash tests/gpu-render.sh`.

**Correção de Marte terraformado (implementada).** O mar e a vegetação de Marte permanecem visíveis no primeiro contato, tanto quando recebe a Lua quanto quando atinge a Terra. No planeta atingido, a evaporação e a perda de vegetação acompanham o avanço da frente de choque. [Capturas dos dois impactos](previews/marte-terraformado-contato.webp).

## Fase 3 (concluída) — Acompanhar os detritos da ejeção até o disco

1. Use Lua → Terra e escolha uma configuração que produza os três destinos no histórico. Identifique um arco de retorno, uma trajetória de fuga e a faixa que se curva e permanece ao redor do planeta. Comece por `eject` e `diskMotion` em `static/collisions.js`, e por `drawDebrisStreams` e `drawDebris` em `static/planet-renderer.js`. [Referência das trajetórias](previews/destino-detritos.svg)
2. Alinhe a direção aparente dos primeiros fragmentos com a saída dos fluxos no ponto de impacto. Faça a poeira acompanhar os pacotes existentes enquanto o vapor se dissipa. À medida que o disco assenta, use a espessura da faixa e a concentração dos grãos para revelar o plano orbital. Ajuste a apresentação na passagem dos segundos de animação para os dias simulados, inclusive quando o jogador avança imediatamente.
3. Confira os destinos no motor. Material de retorno deve alcançar a superfície e devolver a massa uma vez. A fuga deve continuar aberta. Só a fração ligada pode alimentar o disco. As partículas desenhadas representam essa massa e não entram de novo na contabilidade.

**Aceite.** Na mesma execução, acompanhe um retorno até o planeta e material ligado até o disco. Compare os três destinos com o histórico, inclusive depois de salvar e abrir durante a evolução. Um caso com massa orbital zero deve terminar sem disco ou lua desse impacto. Rode `node tests/debris.cjs` e `node tests/debris-visuals.cjs`.

**Resultado da fase 3.** No lançamento da Lua contra a Terra a 12 km/s e 25°, o histórico registrou 50,5% da massa ejetada em retorno, 11,0% em órbita e 38,6% em fuga (porcentagens arredondadas). A primeira captura marca o pacote em fuga aos 4 s de apresentação. A segunda marca o pacote em retorno aos 8 s, pouco antes de tocar a superfície. A terceira mostra a faixa orbital 7,68 horas simuladas após o contato, com o enquadramento mais aberto. [Capturas do standalone com as posições dos pacotes](previews/detritos-lua-terra.webp).

O rastro de poeira amostra a trajetória do próprio pacote. No disco, a poeira se afasta do plano gradualmente após o lançamento e volta a se concentrar conforme o vapor assenta. Os testes de detritos e de apresentação passaram, incluindo a retomada durante o voo, a devolução única da massa e o controle frontal com massa orbital zero após salvar, abrir e avançar 30 dias.

O standalone foi reconstruído e conferido no Chrome. As 39 suítes passaram entre a execução conjunta e a retomada separada das suítes restantes. Também passaram o teste de poeira e as verificações gráficas de contato e fragmentos, incluindo a inversão da direção da estrela.

## Fase 4 (implementada) — Tornar visível como os aglomerados crescem

1. Escolha um lote com pelo menos duas fusões e siga um dos aglomerados em aproximação, contato e separação dos detritos restantes. Use os encontros de `evolve` em `static/collisions.js`, o registro `lunar_contacts` e a representação dos grãos no renderizador. [Referência da acreção](previews/acrecao-animada.html)
2. Faça o material associado aos dois pacotes convergir para o ponto do encontro. O aglomerado sobrevivente deve sair dali com o tamanho correspondente à massa reunida. Mantenha uma silhueta reconhecível durante a fusão e concentre o brilho temporário na junção, para que dê para ver o que foi incorporado.
3. Use as regras existentes de distância de Roche, aproximação orbital e velocidade relativa. Confira um encontro que agrega e outro que não satisfaz os critérios. Ao avançar **+30 dias**, represente os encontros efetivamente registrados dentro do salto. A quantidade de quadros exibidos não pode decidir quantos corpos se fundem.

**Aceite.** É possível identificar os dois participantes antes e um sobrevivente depois. No caso de controle, os pacotes que não se fundiram continuam separados. Com o mesmo estado inicial, passos curtos e um salto até a mesma data devem concordar sobre os corpos resultantes e suas massas, dentro das tolerâncias do motor. Rode os testes de detritos e a verificação gráfica `ORBITA_FRAGMENT_ONLY=1 bash tests/gpu-render.sh`.

**Resultado da fase 4.** No lançamento Lua → Terra a 12 km/s e 25°, o pacote 19 incorporou o 20 aos 9,875 dias simulados após o impacto e o 21 aos 9,880 dias. Nas capturas ampliadas da vista dos detritos, o desenho mineral permite reconhecer o 19 no início do segundo encontro. Cada linha mostra aproximação, contato e saída do sobrevivente ao longo de 1,8 segundo de apresentação. O raio cresce pelo volume reunido e o brilho se concentra na junção. [Dois encontros no standalone, na alternativa sem WebGL](previews/acrecao-lua-terra.webp).

Nos primeiros 30 dias, o motor registrou seis fusões. Avançar de uma vez ou de dia em dia produziu os mesmos participantes, corpos resultantes e massas. No controle de velocidade relativa alta, os dois pacotes permaneceram separados. Salvar e abrir preservou o registro. Passaram as 39 suítes JavaScript entre a execução conjunta e a retomada separada das últimas suítes. Também passaram o teste de apresentação dos detritos e as verificações gráficas de fragmentos e de contato, incluindo a inversão da direção da estrela.

## Fase 5 (implementada) — Acompanhar o nascimento e o resfriamento da lua

1. Capture o último aglomerado imediatamente antes e depois de virar lua. Siga o identificador do corpo e seu lote de origem (`impact_origin`). Corrija qualquer salto perceptível de posição, escala, orientação ou aparência nessa passagem. A textura mineral deve permitir reconhecer o mesmo corpo de um quadro para o outro.
2. Ligue a aparência da lua jovem à temperatura que o laboratório já acompanha em `static/lab.js`. Ao avançar anos, mostre a crosta ocupando as áreas antes incandescentes e as fissuras perdendo brilho. Use o afastamento orbital existente em `static/local-engine.js`. Avançar o calendário, pausar e reabrir devem mostrar o estágio correspondente à data da simulação.
3. Na vista normal, acompanhe a lua desde a última fusão, selecione-a e abra o laboratório. Repita com dois impactos sucessivos no mesmo planeta. Cada lua deve conservar seu próprio lote, órbita e evolução térmica, mesmo quando os nomes exibidos coincidirem.

**Aceite.** Entregue três imagens do mesmo corpo em escala comparável: último aglomerado, lua recém-formada e lua resfriada. Salve um cenário antes da última fusão e outro depois. Ao reabrir e avançar até uma data comum, confira identidade, massa, temperatura e distância orbital. Rode `node tests/debris.cjs`, `node tests/genesis.cjs` e a verificação gráfica dos fragmentos.

**Resultado da fase 5.** No ensaio Lua → Terra a 12 km/s e 25°, o pacote 19 sobreviveu à última fusão aos 57,879 dias simulados. Os três quadros usam a mesma escala e acompanham o mesmo ID. O corpo nasce a 2.200 K. Após 5.000 anos simulados, chega a 278 K e seu semieixo orbital passa de 20.096 km para 22.357 km. [Último aglomerado, lua recém-formada e lua fria](previews/lua-formacao-resfriamento.webp).

Para repetir, abra um dos cenários pausados, salvos 0,864 segundo simulado de cada lado da fusão. Os dois convergiram em identidade, massa, temperatura e semieixo ao avançar à mesma data. Em um segundo lançamento contra a mesma Terra, as duas luas de nome idêntico mantiveram lotes, órbitas e temperaturas próprios. A seleção abriu o laboratório correspondente a cada ID no standalone. [Antes da fusão](previews/lua-antes.json) · [Depois da fusão](previews/lua-depois.json).

## Fase 6 — Refinar as plumas dos meteoros por tipo de superfície

1. No laboratório, use o mesmo meteoro em continente e oceano na Terra, depois em solo lunar. Inclua um gigante gasoso como controle. Capture escavação, expansão e dispersão com enquadramento comparável. Use o caminho local de `plumeDensity`, `impactVolume` e `drawEjectaCurtain` em `static/planet-renderer.js`. As fases anteriores de colisão entre mundos usam outro efeito. [Referência das cortinas de impacto](previews/cortinas-de-impacto.png)
2. Refine o que estiver difícil de reconhecer nas capturas: blocos e poeira mineral no continente, lâminas de spray e vapor sobre água, cone de grãos em arcos na Lua e perturbação atmosférica no gigante. Conserve o comportamento específico de cada alvo, inclusive o retorno dos blocos em solo sólido e a ausência de cratera sólida no gigante.

**Aceite.** Com os rótulos escondidos, a forma e o movimento da ejeção devem permitir distinguir o caso oceânico do rochoso. Na Lua, acompanhe grãos voltando ao solo. Confira o mesmo lançamento na cena e no laboratório, e compare novamente o impacto gigante da fase 1. Rode `node tests/impact-cinema.cjs` e `ORBITA_IMPACT_ONLY=1 bash tests/gpu-render.sh`.

## Fase 7 — Validar a sequência completa no arquivo standalone

| Experimento | O que conferir |
| --- | --- |
| Marte → Terra, 12 km/s | Mesma referência em 0,00 s, 1,35 s e 2,50 s. Confira o primeiro contato, a compressão e duas rochas acompanháveis na pluma. |
| Planeta rochoso criado pelo jogador e gigante gasoso | Repita os casos da fase 1. Confira a escala e a visibilidade dos fragmentos durante a expansão no rochoso e se a aparência da ejeção no gigante corresponde ao material envolvido. |
| Lua → Terra, do lançamento ao resfriamento | Siga um lote do ponto de impacto até a lua selecionável na vista normal. Compare a massa ejetada com seus destinos sem contar os mesmos detritos duas vezes. |
| Encontro sem disco e passagem sem contato | O primeiro conserva o resultado indicado no histórico. A segunda deixa os corpos seguir sem disparar a sequência de impacto. |
| Pausa, +30 dias, salvar/abrir e impactos sucessivos | A pausa congela a evolução. O salto preserva os encontros. A retomada conserva a história física sem repetir a ejeção, devolver massa duas vezes ou duplicar luas. Inclua um cenário anterior às mudanças. |
| Qualidade reduzida e janela pequena | Compare o tempo por quadro com a captura inicial no mesmo aparelho, câmera e qualidade. Se houver regressão perceptível, reduza primeiro o detalhe do vapor e da poeira. Preserve as trajetórias legíveis e respeite a preferência de movimento reduzido. |

Em toda fase que alterar a renderização, reconstrua com `node build_offline.cjs`, confira o resultado em **Abrir Orbita.html** e rode os testes pertinentes. Preserve a iluminação integral de planetas, luas e anéis em todas as vistas previstas em `AGENTS.md`. Use o contraste próprio de vapor, rocha e material fundido. Confira o caso com a estrela em direções opostas para detectar escurecimento indevido dos hemisférios.

No fechamento, execute `node tests/collisions.cjs`, `node tests/standalone.cjs`, `node tests/run.cjs` e as verificações gráficas das partes alteradas. Atualize o README e as prévias correspondentes ao comportamento entregue. Identifique nas legendas os segundos de apresentação da colisão e o tempo **simulado** de formação e resfriamento da lua. Descreva a acreção como a aproximação por pacotes usada pelo jogo.
