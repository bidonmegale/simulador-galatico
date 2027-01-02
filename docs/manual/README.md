# Manual do Galaxy Simulator

[Início](../../README.md) · [Documentação](../README.md) · [Planos](../roadmap.md)

| Quero… | Consultar |
| --- | --- |
| Começar a jogar | [Abrir](#abrir) · [Navegação e tempo](#navegação-e-tempo) |
| Alterar o sistema | [Criar corpos](#criar-e-substituir-corpos) · [Laboratório Estelar](#laboratório-estelar) |
| Simular uma colisão | [Escolher o alvo](#escolher-onde-um-asteroide-ou-cometa-cai) · [Pós-impacto](#acompanhar-o-pós-impacto) |
| Transformar um planeta | [Terraformação](#ambiente-e-terraformação) · [Civilizações](#vida-população-e-tecnologia) |
| Entender o modelo | [Física e limites](#física-e-limites) · [Fontes](#dados-e-referências) |
| Desenvolver | [Alterar o programa](#alterar-o-programa) · [Onde editar](#onde-editar) |


Jogo de simulação orbital, terraformação e civilizações em português, feito em HTML, CSS e JavaScript. Todo o programa roda no navegador, sem servidor, instalação de pacotes ou conexão com a internet.

## Barras de ajuste

Arraste a barra abaixo de cada campo numérico para escolher um valor. Também dá para usar as setas do teclado com a barra selecionada ou digitar no campo. Em escalas grandes, como a massa de um corpo ou os anos de simulação, a barra avança devagar perto dos valores pequenos.

- Ao criar um planeta, lua, asteroide ou cometa ou ao lançar um corpo contra uma estrela, experimente aumentar o raio. Ele varia sozinho até que a densidade fique muito baixa. A partir daí, a massa acompanha. A compensação também funciona ao mudar a massa. Corpos compactos criados no menu e partículas de massa zero têm tratamento separado.
- Em [Sistema binário](#sistema-binário), as companheiras estelares usam as margens de massa, raio e temperatura da bancada. Voltar com a barra durante o mesmo arraste recupera os ajustes anteriores dentro dessas margens.
- Nos meteoros, ao aumentar a porcentagem de um material, os outros dividem o restante na proporção anterior. Se ambos estavam em zero, recebem partes iguais. Ao digitar as porcentagens, confira se somam 100%.

## Preferência permanente para futuras IAs

Mesmo em experimentos com autonomia para melhorar o jogo, **não adicionar sombras aos planetas ou luas, lado noturno escurecido, terminador solar ou sombras projetadas entre planetas e anéis**. Manter as superfícies inteiramente visíveis em qualquer orientação. A liberdade para melhorar gráficos não revoga essa preferência; somente um pedido explícito posterior do usuário pode alterá-la. A instrução também está em [AGENTS.md](../../AGENTS.md).

## Abrir

Abra **index.html** com dois cliques. **O jogo completo exige WebGL habilitado no navegador.** Se a renderização estiver indisponível, o jogo mostra uma orientação para ativar a aceleração gráfica. Quando o navegador restaura o contexto, o jogo recupera os recursos gráficos sem apagar o cenário. Mantenha a pasta `static/` ao lado desse HTML. Para jogar em outro computador, copie os dois juntos ou use a versão portátil.

Na primeira entrada em um sistema, a tela de carga prepara a visão geral, as superfícies e os efeitos de colisão. O relógio da simulação fica parado durante essa preparação e conserva a velocidade e a pausa escolhidas. Os programas gráficos são reutilizados até fechar a página ou perder o contexto WebGL.

Na aproximação, o jogo mede o tempo de desenho para ajustar a resolução interna do impacto em máquinas mais lentas. Tanto na vista normal quanto no cinema, a animação começa no primeiro contato e preserva os quadros iniciais de compressão. A física da colisão independe desse ajuste visual.

### Versão portátil em arquivo único

Para levar apenas um arquivo, execute `node build_offline.cjs --portable` na raiz do projeto. Copie **`dist/index.html`**. Essa versão inclui imagens, estilos, catálogo e motor de simulação. O Git ignora a pasta `dist/`.

O jogo abre na **Galáxia**, com o Sol e 4.784 sistemas extrasolares disponíveis no catálogo. Ao aproximar o mapa, marcas **◉** clicáveis identificam uma seleção dos destinos visíveis. Selecione um destino e use **Explorar**. O mesmo painel de navegação oferece **← sistema estelar** ao explorar um planeta e **← Galáxia** na visão do sistema.

<a id="alfa-centauri"></a>
**Alfa Centauri.** Na Galáxia, busque `Alfa Centauri`, `Alpha Centauri` ou `sistema trino`. Escolha o resultado **Alfa Centauri** e clique em **Explorar Alfa Centauri**. As fichas de Rigil Kentaurus (A), Toliman (B) e Próxima (C) dão acesso ao mesmo cenário 3D. As três estrelas e os planetas b e d de Próxima participam da gravidade mútua. Clique em uma estrela para inspecioná-la ou abrir o Laboratório Estelar do grupo.

**Para ver os planetas com o par ao fundo**, aponte o mouse para Próxima e aproxime com a roda. No celular, abra a pinça sobre a estrela. Você também pode selecionar Próxima e usar **Ver planetas** ou o botão **+**. A câmera passa a acompanhar a estrela. Alfa Centauri abre com teto de **400 dias/s** para mostrar o movimento de A e B. Com **Tempo adaptativo** ligado, o relógio desacelera ao aproximar de Próxima para acompanhar b e d. Afaste bastante o zoom para voltar à visão geral.

O seletor junto ao nome do sistema oferece os mesmos enquadramentos sem reiniciar o relógio.

- **Visão geral** mostra as três estrelas. Em Alfa Centauri, o par interno e seus traçados aparecem ampliados até 280 vezes. Os planetas muito próximos da estrela ficam ocultos nessa escala.
- **Par A + B** aproxima o centro de massa de Rigil Kentaurus e Toliman.
- **Proxima Centauri · 2 planetas** enquadra a anã vermelha, b e d. As companheiras entram no campo inicial da câmera. Gire a vista para olhar em outra direção.

**[Gliese 667](../astronomia/catalogo-expandido.md#gliese-667).** Na Galáxia, procure `Gliese 667` ou `GJ 667 C` e clique em **Explorar Gliese 667**. A visão geral mostra três estrelas com teto de 400 dias/s. Aproxime sobre **GJ 667 C** ou escolha **GJ 667 C · 2 planetas** para ver b e c com A e B ao fundo. A órbita externa é ilustrativa. Cenários salvos antes da atualização conservam a estrela isolada. Abra uma partida nova para ver o trio.

**Céu de sistemas múltiplos.** A câmera identifica as estrelas com planetas também nos grupos criados no Laboratório Estelar. Selecione um planeta e abra o Observatório. O movimento do céu acompanha o relógio da simulação e a rotação do mundo. O passeio automático começa desligado nessa vista. Use **Reenquadrar** para localizar novamente as companheiras se saírem do campo. Uma estrela pode ficar atrás do globo ou fora do campo visual.

O simulador realça o brilho e afasta visualmente pontos muito próximos para permitir distinguir o par. Ative **Escala real** antes de abrir o Observatório para conservar a separação angular projetada. Nessa escala duas estrelas podem parecer um único ponto. Os planetas continuam iluminados por inteiro.

As posições usadas na física permanecem as mesmas em todos os enquadramentos. Arquivos antigos que já continham uma visita a Próxima mantêm os corpos salvos. Para conhecer o trio nesse caso, abra o jogo em uma nova sessão sem importar o cenário antigo. [Fontes e limites do modelo](../astronomia/catalogo-expandido.md#alfa-centauri).

<a id="filtros-do-catalogo"></a>
**Filtros do catálogo.** Na Galáxia, abra **Catálogo galáctico → Filtros**. Combine o nome com a classe espectral da estrela, a quantidade exata ou mínima de planetas e o tipo de planeta. Por exemplo, escolha **M · Vermelha**, **Pelo menos 3** e **Com rochosos**. Basta haver um rochoso no sistema. **Com os dois tipos** exige pelo menos um rochoso e um gasoso.

Para ver uma estrela ao fundo, combine **Sistema estelar → Duplo** com **Exatamente 1** planeta. Escolha [Gamma Cephei](../astronomia/catalogo-expandido.md#gamma-cephei), clique em **Explorar Gamma Cephei**, selecione **gam Cep b** na lista e abra o **Observatório cinematográfico**. A câmera enquadra a companheira B ao lado do planeta. Use **Reenquadrar** se ela sair do campo. Um cenário antigo salvo com apenas A preserva os corpos originais. Abra uma partida nova para ver o par.

**Duplo** também encontra [Sirius](../astronomia/catalogo-expandido.md#sirius). Clique em **Explorar Sirius** para acompanhar A e a anã branca B. A busca por qualquer componente leva ao mesmo marcador. Com **Duplo** ou **Trino**, cada sistema aparece uma vez. Em **Trino**, buscar Rigil Kentaurus, Toliman ou Próxima leva à entrada de **Alfa Centauri**, com os dois planetas de Próxima. Selecione **Todos os sistemas** para localizar cada estrela separadamente. O filtro considera apenas grupos configurados no jogo. Outras estrelas podem ter companheiras ainda sem cadastro.

Os filtros atuam na lista e usam o catálogo inicial, inclusive os oito planetas do Sol. **Nenhum cadastrado** indica ausência de registros. Os tipos são estimativas do simulador. Recolher os filtros mantém as escolhas. **Limpar** remove também o texto da busca.

No Linux, `./run.sh` abre o mesmo arquivo no navegador padrão. Cada aba mantém seu próprio cenário. Use **Salvar** antes de fechar; **Abrir** restaura um cenário JSON pausado.

## Navegação e tempo

Em telas pequenas, toque em **Corpos** para abrir a busca e a lista do sistema. **Avançar tempo** abre as opções de salto. Use **Contemplar** para liberar a vista e **Mostrar painéis** para voltar aos controles.

O arrasto horizontal e vertical leva a superfície no mesmo sentido da mão, tanto na vista principal quanto na superfície. A rotação acompanha os eixos da tela, inclusive ao olhar diretamente para os polos, e permite voltas completas, sem travar nos polos, na vista principal, na superfície e no laboratório. Arraste com mouse ou toque; nos globos, as setas também permitem continuar o giro. Planetas, luas e anéis permanecem inteiramente iluminados, sem sombras.

- Arraste a cena para girar a câmera; use a roda ou pinça para aproximar.
- Na exploração das luas, a roda, a pinça e **−/+** permitem aproximar o planeta até preencher a tela; seu tamanho passa a acompanhar a projeção física durante a aproximação.
- Selecione um planeta ou lua e use **Laboratório Planetário** para centralizar e aproximar com uma transição suave. A câmera acompanha o corpo, e o menu de experimentos aparece ao chegar. Funciona também após buscar uma lua distante; preserva a pausa e o teto manual de velocidade. A roda continua permitindo afastar e navegar livremente.
- Clique em um planeta para explorar suas luas. **← Sistema Solar** retorna à visão geral.
- O programa começa com velocidade máxima de **35 dias/s**. Entrar em um planeta ajusta esse teto para **2 dias/s**; entrar ou voltar à visão estelar ajusta para **400 dias/s em sistemas com duas ou mais estrelas** e **35 dias/s nos demais sistemas**. Os controles de velocidade da Galáxia e da vista orbital permitem escolher entre **0,1 e 1.000 dias/s**. Essas transições preservam a pausa manual. Abrir/fechar o laboratório preserva o teto manual de velocidade. Inspecionar a superfície congela somente a rotação visual do globo; o tempo físico continua.
- **Tempo adaptativo** começa ligado: aproximar desacelera o relógio compartilhado conforme o tamanho do globo e o movimento aparente das luas/planetas. Em detalhe, estrelas, planetas e luas levam pelo menos um minuto real para completar uma rotação; órbitas bem enquadradas têm limites de movimento para facilitar a observação. A frenagem antecipa a chegada do zoom, e a velocidade se recupera gradualmente ao afastar. Vale para roda, pinça, botões, acompanhamento e navegação, inclusive em sistemas extrasolares. A barra fica bloqueada e acompanha a velocidade **Efetiva** em escala logarítmica. O marcador chega à direita ao atingir a **Velocidade máxima**. Desmarque **Tempo adaptativo** para voltar ao ajuste manual e usar diretamente o teto. Na vista normal, isso também encerra imediatamente qualquer reprodução de fusões lunares e mostra os corpos na data do cenário. A pausa manual é preservada. A preferência vale para a sessão e mantém os períodos físicos dos corpos. Passos e saltos explícitos de tempo mantêm suas durações.
- A rotação **visual** do globo fica parada no laboratório. Arraste para levar a superfície na direção da mão; roda, pinça e botões **−/+** aproximam de 1× a 12×. **Reenquadrar**, duplo clique ou `Home` restauram a vista. Com o globo em foco, use setas (com `Shift` para movimentos menores) e `+`/`−`. O movimento tem desaceleração curta, desativada ao mirar e com movimento reduzido. Meteoro, gravidade e tempo físico continuam evoluindo. Na cena principal, a rotação também fica parada durante a aproximação e a animação do impacto; depois retoma.
- **Espaço** pausa/retoma fora dos diálogos; `H` retorna à visão geral. O laboratório tem seus próprios controles de pausa e avanço de 30 dias.
- O calendário começa na data de abertura, às 00h no calendário UTC aproximado. As posições orbitais iniciais são aproximações de J2000, não efemérides atuais. O JSON conserva a data inicial.

## Criar e substituir corpos

**Adicionar corpo** oferece planetas, luas, cometas, asteroides, estrelas de nêutrons, buracos negros, pulsares e magnetares. Os oito tipos têm ilustrações próprias em uma grade de botões de tamanho uniforme. Configure massa, raio, cor e órbita ou posição/velocidade. Na cena orbital, a estrela de nêutrons tem uma superfície azul-branca com polos quentes. O pulsar exibe dois cones de emissão que varrem o espaço, e o magnetar mostra arcos de plasma junto aos polos. O buraco negro isolado distorce a luz das estrelas de fundo. Quando há [matéria capturada](#buracos-negros-e-captura-de-matéria), a faixa próxima do disco cruza a silhueta e a luz da parte distante forma arcos. Esses efeitos são ilustrativos e os quatro corpos usam a mesma gravidade newtoniana.

![Estrela de nêutrons, pulsar, magnetar e buraco negro na cena orbital](../images/corpos-compactos.png)

A órbita começa com controles simples de **tamanho**, **formato**, **inclinação** e **posição inicial**, com uma prévia clicável e atalhos para órbitas parecidas com as da Terra, de Marte ou de um cometa. Para luas, o tamanho aparece em km do planeta. A prévia mostra o plano da órbita com escala ajustada; um desenho separado mostra a inclinação. **Ajustes avançados** reúne os elementos orbitais exatos e a alternativa de posição/velocidade, sincronizados com os controles simples. [Prévia do formulário](../images/criacao-orbita.png).

Em **Ação**, escolha um planeta para substituir. O novo corpo mantém a posição e a velocidade do anterior. Suas luas permanecem apenas se o novo corpo também for um planeta; o estado ambiental e a civilização anteriores são descartados. Dentro do sistema de um planeta, a criação fica restrita a luas.

O cenário inicial contém 469 corpos, incluindo 455 luas de catálogo e cinco cometas famosos. A busca procura em **todo o sistema estelar**, mesmo dentro da vista de um planeta, e aceita nomes sem acentos (por exemplo, `jupiter`). Os resultados identificam o planeta de cada lua; selecionar uma lua abre o sistema dela. A contagem informa os resultados e a lista orienta quando nenhum nome corresponde. Limpar a busca restaura a lista da vista atual; **Enquadrar todas** mostra também luas distantes. Remover um planeta remove suas luas. É possível remover o Sol; os corpos restantes mantêm suas velocidades e continuam sujeitos à gravidade mútua. A comparação de órbitas calcula o cenário de referência em um Web Worker local, com alternativa em JavaScript quando ele não está disponível.

## Escolher onde um asteroide ou cometa cai

1. Selecione um planeta ou uma lua, use **Laboratório Planetário** e abra **Experimentos → Lançar meteoro ou cometa → Escolher no globo**.
2. O tempo pausa para mirar. Arraste para ver o outro lado e clique na superfície. O espaço e os anéis não são alvos.
3. Se preferir, digite a latitude e a longitude em graus. Norte e leste são positivos. Sul e oeste são negativos.
4. Configure diâmetro, densidade e velocidade, e lance. A seleção termina e a física retoma a 0,1 dia/s para acompanhar o lançamento; ao fechar o laboratório, a velocidade anterior ao lançamento é restaurada. **Concluir seleção** sem lançar restaura a execução anterior, preservando uma pausa manual.

Em mundos com atmosfera, o próprio meteoro avermelha durante a aproximação e deixa um rastro de plasma na direção oposta ao movimento. A cauda tem um núcleo brilhante que se afina, gás difuso e fagulhas que se apagam. Com movimento reduzido, o rastro fica mais curto e sem fagulhas. O efeito dura cerca de um segundo, dependendo da velocidade e da gravidade. A distância exibida é ilustrativa para tornar a entrada visível. O jogo mantém o ritmo e o clarão aparece no contato. Na Lua não há brilho atmosférico.

A rotação visual fica congelada para a mira, o rastro, a explosão e a cratera permanecerem visíveis. Isso não paralisa a trajetória nem altera o período de rotação usado pelo cálculo físico do alvo. O lançamento compensa a rotação prevista até a chegada usando uma estimativa gravitacional do tempo de voo. Luas preservam o período usado pelo globo ao sair do catálogo para a física dinâmica, inclusive depois de salvar/carregar. O lançamento contra uma lua começa perto dela, usando 20% do raio de Hill como referência e uma distância mínima de 1,5 vez o raio de contato; partir sempre a 200.000 km deixava o projétil à mercê do planeta. Perturbações podem desviar o contato. Nos testes incluídos, cinco alvos na Terra, Marte, Júpiter e Urano tiveram erro inferior a 0,1° com projéteis de 10 km a 20 km/s. Outros seis casos — Io, Europa, Titan, Triton, Phobos e Lua — tiveram erro máximo de 0,000477° com projéteis de 1 km (0,1 km em Phobos) a 20 km/s. Esses resultados não garantem a mesma precisão em qualquer cenário.

O registro do experimento guarda as coordenadas planejadas e os indicadores de antes e imediatamente depois do impacto. O evento e a cratera usam o ponto de contato real. A trajetória de um meteoro em voo acompanha o JSON salvo.

Em terrenos sólidos, quando o diâmetro estimado da cratera atinge 20% do raio do alvo, o simulador mostra uma bacia de tamanho ilustrativo, limitada a 90% desse raio. Se houver ejeção de massa, a quantidade ejetada determina o tamanho da bacia.

## Acompanhar o pós-impacto

Mantenha o planeta em vista de perto. Depois do choque, o painel **Pós-impacto** mostra o que está mudando e permite escolher entre os oito contatos mais recentes. **Ampliar local** abre o Observatório sobre o ponto real do encontro. A câmera orbital continua livre. No Observatório, use **Reenquadrar local** depois de girar o globo.

**+1 h**, **+1 dia**, **+30 d** e **+1 ano** avançam todo o sistema. A pausa manual é preservada. Em mundos muito quentes, um passo adicional avança metade da escala de resfriamento. **Desfazer avanço** recupera o cenário anterior. **Comparar com o contato** mostra as medidas de antes, do instante da colisão e do momento atual, incluindo temperatura, água, danos e população quando aplicáveis. A animação inicial usa segundos de apresentação. A evolução das marcas usa o calendário da simulação.

| Experimento | O que observar |
| --- | --- |
| Asteroide metálico de 10 km na Lua | Canais de material fundido perdem brilho e deixam um leito mineral, bordas e marcas secundárias. |
| Cometa de 18 km em Marte | A água do núcleo entra uma vez no inventário. Parte forma vapor temporário e pode se depositar como gelo. |
| Meteoro de 18 km na Terra, latitude 0°, longitude −140° | A água cobre a cavidade e as ondas se expandem. Compare a primeira hora com o dia seguinte. O cálculo usa profundidade média e termina no antípoda, sem prever inundação costeira. |
| Cometa de 14 km em Júpiter | A mancha se alonga nas correntes e se dispersa ao longo dos meses, sem abrir uma cratera sólida. |
| **Gênese · colisões de mundos**, Lua contra Terra a 12 km/s e 25° | Use [Lançar em modo cinema](../images/genese.html) para acompanhar a pluma, a chuva de magma e a formação de uma lua. Avance o calendário para acompanhar a solidificação da crosta e o eventual retorno de água líquida. Em encontros rasantes com dois sobreviventes, cada mundo recebe metade da energia dissipada e guarda sua própria marca. |

Os cinco cometas iniciais usam uma massa estimada a partir do raio e da densidade de 600 kg/m³. O modelo padrão do núcleo usa 70% de gelo, 25% de rocha e 5% de metal. A composição dos projéteis experimentais é ajustável. Os efeitos e as escalas são aproximações educativas do jogo. Planetas, luas e anéis continuam iluminados por inteiro.

[Prévia das fases do pós-impacto](../images/pos-impacto.svg). Para reproduzir as verificações, execute `node tests/impact-aftermath.cjs` e `ORBITA_AFTERMATH_ONLY=1 bash tests/gpu-render.sh /tmp/orbita-pos`. A prévia é gerada com `node tools/preview-aftermath.cjs /tmp/orbita-pos`.

A pluma é um volume procedural calculado no WebGL por amostras ao longo dos raios de visão, com iluminação, absorção e ocultação pelo planeta. Fragmentos seguem arcos balísticos em coordenadas 3D, retornam ao solo e ficam escondidos quando passam atrás da esfera. Solo rochoso recebe poeira, material ejetado e cratera com borda e contraste de relevo; oceanos recebem vapor e ondas, sem uma mancha de lava permanente sobre a água; gigantes recebem plumas atmosféricas. Em mundos sem atmosfera ou com pressão seca inferior a 0,02 bar, o efeito usa ejeção e expansão de vapor mais dispersas, sem a mesma nuvem convectiva. A distinção oceano/continente na Terra usa a mesma imagem geográfica do globo. A onda de choque transporta a camada de nuvens sobre a esfera, comprime a frente e abre uma clareira temporária em sua passagem; não desloca o terreno. O efeito é amortecido antes de terminar e não é aplicado em mundos sem atmosfera. A deformação das nuvens é visual, sem alterar o balanço climático. Os visuais são estilizados, não uma simulação hidrodinâmica.

Rastro incandescente, clarão, pluma, fragmentos e onda de choque aparecem também no laboratório. Os efeitos acompanham o globo congelado e são ocultados no lado oposto. A animação transitória dura de 10 a 28 segundos reais, conforme a energia do impacto e não reaparece ao carregar/desfazer. Até oito crateras recentes são desenhadas juntas, com borda, material ejetado e brilho de resfriamento. Gigantes recebem efeitos atmosféricos sem crateras sólidas. A preferência de movimento reduzido é respeitada. Tamanho, brilho e duração acompanham a energia e a proporção do impacto no planeta. O brilho da cratera esfria tanto com o tempo físico quanto ao avançar os anos de jogo. Esses efeitos visuais não acrescentam dano à física do jogo.

## Ambiente e terraformação

Nos mundos rochosos e gelados, o laboratório permite lançar esferas de água, CO₂, oxigênio ou nitrogênio e lançar meteoros. Água acrescenta massa e calor sensível, com limite de 1% da massa inicial. Na Terra, a inundação visual considera os oceanos originais e avança sobre a fração continental restante; cobertura líquida de 100% encobre todos os continentes. O relevo de inundação é ilustrativo, sem altimetria real. A iluminação permanece integral e sem sombras. Os estados de gelo/líquido/vapor, temperatura e pressão alimentam o jogo. Dez por cento da energia de impacto aquece a camada térmica: superficial para meteoros locais e profunda, com calor de fusão, para colisões planetárias. A estimativa de cratera é de ordem de grandeza; impactos globais podem ficar fora dela.

Júpiter, Saturno, Urano e Netuno usam atmosferas próprias. Explore camadas de **1 a 100 bar**, com temperatura, densidade e escala de altura. Ajuste fluxo interno, albedo e profundidade óptica; o gráfico e o equilíbrio referem-se a 1 bar. A consulta de pressão não comprime o planeta. Não há deposição de água superficial nem crateras sólidas nesses mundos.

O modelo gigante é uma atmosfera cinza educativa: `T₁⁴ = 2,725⁴ + (0,5 + 0,75τ) × [Fsolar(1 − A)/4 + Finterno]/σ`. Na camada consultada, `T(P) = T₁ × (P/1 bar)^(2/7)`. Densidade e escala de altura usam gás ideal H₂/He e gravidade constante. Os perfis são aproximados; fluxo interno e retenção térmica são parâmetros do modelo, não uma previsão do interior ou do clima. Urano e Netuno usam perfis de gigantes de gelo. Planetas personalizados com raio ≥ 15.000 km, massa ≥ 10 Terras e densidade de 100 a 3.000 kg/m³ recebem um perfil gigante genérico.

## Vida, população e tecnologia

O painel apresenta **chance de vida**, **habitabilidade**, biosfera, evolução natural, população, capacidade de suporte e tecnologia. São regras determinísticas de jogo, não probabilidades científicas.

A Terra começa com 8 bilhões de habitantes, biosfera complexa e tecnologia espacial (4/6). Outros mundos começam vazios. A chance de vida combina água líquida, temperatura, pressão e gravidade. Os fatores têm faixas ideais próximas da Terra: 12 a 18 °C, pressão entre 1/1,1 e 1,1 bar e gravidade entre 8,81 e 10,81 m/s². A habitabilidade também considera oxigênio, calculado pela pressão parcial: de 0,19 a 0,23 bar (19 a 23% numa atmosfera seca de 1 bar). Os quadros indicam se cada fator está dentro da faixa ideal do jogo.

Com chance de vida acima de 45%, a biosfera e a evolução acumulam progresso até surgir uma civilização. Populações crescem até a capacidade do mundo quando há suporte, e declinam em ambientes hostis. Tecnologia progride da fase pré-industrial à interestelar e pode regredir durante crises. A pontuação exibida nunca ultrapassa o estágio atual por arredondamento: 6/6 exige alcançar o limiar interestelar. Impactos causam perdas de habitantes e biosfera, além do aquecimento, e podem reduzir a tecnologia. A gravidade e o aquecimento preservam o modelo físico; a gravidade do desastre para a civilização é uma regra de jogo baseada na energia por área do mundo, `d = 1 − exp(−E/(área × 2 × 10¹⁰ J/m²))`. A população perde essa fração, preservando um piso de sobrevivência de uma parte por milhão; a biosfera complexa perde 97% de `d`. O conhecimento recua até um nível, sem ser apagado na mesma proporção das cidades. Microrganismos têm resistência própria, com sobrevivência imediata `exp(−E/(área × 3 × 10¹² J/m²))`, e podem persistir após o colapso da vida complexa. A recuperação depende das condições posteriores. Esses coeficientes são de balanceamento, não estimativas de vítimas reais.

Cada impacto também deixa pressão ecológica e danos de infraestrutura. A primeira limita recursos e desacelera a regeneração da biosfera; os segundos reduzem a capacidade de suporte e a pesquisa. Condições ambientais favoráveis permitem recuperação ecológica gradual. A reconstrução depende de sobreviventes, suporte e tecnologia; não acontece automaticamente em uma colônia extinta. A habitabilidade física pode voltar a 100% enquanto essas sequelas continuam.

**O tempo agora é único: 1 ano = 365,25 dias.** O quadro **Avançar tempo (anos)** permanece no topo da tela ao sair da vista próxima de um planeta e continua disponível em todo o sistema estelar, inclusive nos sistemas extrasolares. Ele aceita de 1 a 10.000.000 de anos por avanço e atualiza o calendário e todos os mundos ativos, incluindo clima, vida, população, tecnologia e órbitas. No laboratório, o mesmo quadro registra o avanço como experimento para permitir desfazer. A data e a hora ficam visíveis dentro do laboratório e acompanham a data da visão geral. Um impacto pode esfriar e a chance voltar a 100%, mas tecnologia máxima não torna um equilíbrio hostil habitável automaticamente.

Os gráficos guardam amostras espaçadas em vez de uma por atualização de tela. O avanço longo registra pontos intermediários, e o gráfico de temperatura usa os mesmos anos decorridos do calendário. Arquivos antigos sem esse marcador continuam legíveis.

**Desfazer** restaura o cenário inteiro anterior ao experimento, incluindo velocidade e estado de pausa. A pausa temporária usada para mirar não fica presa depois de desfazer o lançamento. Civilizações e seus históricos acompanham os cenários JSON; o histórico de desfazer é apenas da sessão. Arquivos antigos sem civilização recebem o estado inicial ao abrir/evoluir o laboratório. Os arquivos existentes continuam compatíveis.

## Física e limites

O motor JavaScript usa Velocity Verlet com passos adaptativos de no máximo 0,25 dia. Unidades internas: UA, dia e massa solar. Corpos dinâmicos interagem gravitacionalmente; luas de catálogo seguem órbitas keplerianas aproximadas sem perturbações e não colidem. Luas criadas pelo usuário entram na física dinâmica.

Colisões usam os raios físicos e conservam massa e momento. No modelo do jogo, dois mundos sólidos sobrevivem quando a incidência no contato é de pelo menos 60° a partir da normal e a velocidade relativa alcança 1,3 vez a velocidade de escape mútua. Cada corpo conserva sua massa. A componente tangencial da velocidade relativa é preservada e a componente normal se inverte com metade da intensidade. Os demais contatos seguem o modelo de fusão inelástica. Os tamanhos ampliados na tela não definem o contato. O indicador `ΔE/E` acompanha a energia dos corpos dinâmicos desde a última edição/fusão. Há um modelo simplificado de ejeção e acreção para impactos grandes. Não há relatividade, magnetismo, hidrodinâmica de fragmentação, arrasto atmosférico, química, clima 3D ou simulação do interior dos planetas.

O limite é de 60 corpos dinâmicos, 1.000 corpos totais e cenários JSON de até 10 MB. Em encontros extremos, o motor limita o trabalho por atualização, e o tempo pode avançar menos que o solicitado. A simulação não tenta recuperar períodos em que a página esteve inativa. O ambiente evolui até o instante do contato, recebe o impacto e depois evolui pelo intervalo restante; relatórios e recuperação não contabilizam o período anterior ao impacto como se já fosse posterior a ele.

O laboratório ocupa a tela inteira, com botão para voltar à simulação, globo amplo e experimentos na lateral. Em telas pequenas, o conteúdo se organiza em uma coluna. Indicadores incluem explicações em linguagem simples; planetas, luas e anéis continuam inteiramente iluminados, sem sombras. Entrada no sistema de um planeta, close do impacto e retorno à visão geral usam transições suaves; a preferência de movimento reduzido é respeitada.

A renderização ajusta automaticamente a resolução das vistas de superfície e a amostragem dos efeitos volumétricos conforme o custo observado e recupera a qualidade quando há folga. O buffer WebGL é reutilizado entre corpos de tamanhos diferentes, evitando realocações a cada lua. Após perda e restauração do contexto WebGL, os recursos gráficos são reconstruídos sem apagar o cenário ou repetir explosões. Essa adaptação não altera trajetória, energia ou consequências. O detalhe geológico usa mapas locais de albedo, preparados uma vez e reutilizados durante o arraste. Os efeitos de clima, civilização e impacto continuam dinâmicos. No laboratório, a resolução acompanha a densidade de pixels da tela; a cena ao fundo deixa de ser redesenhada enquanto a observação está aberta, mantendo a física ativa.

## Estrelas e oceanos

No **Observatório cinematográfico**, compare as manchas e os arcos de [Proxima Centauri](../images/observatorio-proxima.webp), as grandes células de convecção de [Kochab](../images/observatorio-kochab.webp) e a coroa azulada de [HD 97048](../images/observatorio-hd97048.webp). Raio e luminosidade orientam a aparência ilustrativa. Quando falta uma classe espectral reconhecida, o mapa e o sistema usam uma cor estimada sem alterar a classificação do catálogo.

Em [GJ 1214 b](../images/observatorio-gas.webp), as correntes se curvam ao redor das tempestades. Em [Proxima Centauri d](../images/observatorio-rock.webp), os veios e as bacias acompanham a rotação da crosta. A distribuição desses detalhes varia de um exoplaneta para outro e se mantém ao reabrir o cenário. Planetas, luas e anéis continuam inteiramente iluminados, sem sombras.

Os cometas e asteroides têm formas irregulares ilustrativas. Gire o [67P](../images/observatorio-67p.webp) para ver a união dos dois lobos. O brilho da nuvem de gás e poeira varia com a distância à estrela. As silhuetas não alteram os raios usados nas colisões.

Para acompanhar a atividade do [Sol](../images/observatorio-sol.webp), selecione a estrela e abra **Observatório cinematográfico**. Em 1×, a coroa cabe acima dos controles, inclusive [em tela estreita](../images/observatorio-sol-mobile.png). Aproxime para ver os grânulos e as manchas agrupadas. Ao girar a câmera, os filamentos e os arcos de plasma acompanham a estrela. Para observar uma ejeção de massa coronal, interrompa o passeio e mantenha a borda do Sol visível por cerca de 24 segundos. Os arcos se expandem, liberam uma frente de plasma e se dissipam. A frequência e a intensidade variam conforme o perfil estelar.

Na cena orbital e no Observatório, o brilho difuso acompanha a cor da estrela e os reflexos discretos aparecem quando ela sai do centro. No Observatório, o zoom ajusta gradualmente a exposição da fotosfera para preservar os detalhes. Planetas, luas e anéis continuam integralmente iluminados.

A animação é ilustrativa, usa o relógio visual e respeita a preferência de movimento reduzido. Ao afastar, os detalhes menores que um pixel dão lugar a células maiores. A coroa se dissipa antes do limite da imagem. Para verificar as estrelas em Linux com EGL/GLES, execute `ORBITA_STELLAR_ONLY=1 bash tests/gpu-render.sh`.

Na Terra, tons turquesa destacam águas rasas junto às costas e uma textura suave dá detalhe aos oceanos no close. As costas seguem a máscara geográfica existente; as profundidades são ilustrativas. O acabamento não substitui as cores de inundação, gelo, vapor ou poeira de impactos. Planetas, luas e anéis continuam totalmente iluminados, sem sombras.

[Prévia das estrelas e da Terra](../images/estrelas-ativas.svg), capturada pelo renderizador WebGL.

## Acabamento gráfico

[Compare a Via Láctea, Sagittarius A*, Júpiter e Saturno antes e depois](../images/graficos-antes-depois.webp) ou veja [as quatro cenas em tela de celular](../images/graficos-celular.webp). Na abertura, siga os filamentos azuis e os aglomerados rosados ao longo dos quatro braços da galáxia. Use **◉ Centro** para observar o disco de gás em movimento. Para ver os dois gigantes, entre no Sistema Solar e abra o Observatório.

[Compare o Sol, Netuno, Urano, Vênus e Titã antes e depois](../images/observatorio-antes-depois.svg). As imagens mostram o enquadramento inicial de cada versão no observatório, em 1× e com o relógio pausado.

![Vista da Via Láctea na abertura do simulador](../images/via-lactea.webp)

Para ver a [Via Láctea de perfil](../images/via-lactea-perfil.webp), escolha **Contemplar** e arraste a cena para cima até alinhar os braços. Uma faixa irregular de poeira atravessa o núcleo dourado. Ao [continuar o giro da câmera (vídeo de 8 s)](../images/via-lactea-giro.mp4), os filamentos azuis e os aglomerados rosados reaparecem do outro lado do disco. O brilho das estrelas ilustrativas se ajusta ao ângulo e ao zoom para que a faixa continue visível.

O céu de cada sistema acompanha você até o [Observatório no celular](../images/ceu-nebulosa-mobile.webp). Ao girar a câmera, a poeira próxima se desloca um pouco mais que as estrelas distantes. Com a preferência de movimento reduzido do dispositivo, o fundo permanece fixo. Para comparar as cenas, busque a estrela na Via Láctea e escolha **Explorar** ou **Entrar no Sistema Solar**.

| Estrela | Prévia do céu |
| --- | --- |
| Sol | [Estrelas e poeira discreta](../images/ceu-solar.webp) |
| KMT-2017-BLG-2331L | [Campo denso e poeira dourada na direção do centro](../images/ceu-centro.webp) |
| Proxima Centauri | [Nebulosa rosada com filamentos azuis](../images/ceu-nebulosa.webp) |
| V1400 Centauri | [Gás luminoso ao fundo de um sistema jovem](../images/ceu-jovem.webp) |
| CoRoT-31 | [Galáxias distantes em um céu mais escuro](../images/ceu-periferia.webp) |

Os cenários são ilustrações procedurais. A posição de catálogo em relação ao centro e ao plano galáctico orienta a escolha dos campos densos e das regiões mais externas da amostra visitável. Esses limites são visuais e ficam dentro da Via Láctea. V1400 Centauri tem indicação de juventude no catálogo. Nos demais sistemas próximos ao plano, o identificador da estrela varia as nuvens de forma reproduzível, sem indicar idade ou presença observada de nebulosas e regiões de formação estelar.

Na [cena orbital](../images/orbitas.webp), o rastro fica mais intenso perto da posição atual. Na vista geral do Sistema Solar, o jogo registra posições intermediárias dos planetas para manter o rastro suave mesmo a 365 dias por segundo. As elipses de referência continuam pontilhadas. A cauda azul dos cometas aponta para longe da estrela e a de poeira se curva com a velocidade projetada. São efeitos visuais. Os nomes dão prioridade à seleção e evitam cobrir os discos.

O observatório reserva espaço para os controles ao reenquadrar em 1×. Veja a [Terra com as nuvens e costas](../images/observatorio-terra.webp), as [faixas de Júpiter](../images/observatorio-jupiter.webp) e [Saturno com os anéis completos](../images/observatorio-saturno.webp). Há veios de gelo e depósitos minerais, filamentos nas atmosferas e um jato hexagonal no polo norte de Saturno. A iluminação permanece integral, inclusive no laboratório e nas comparações.

Em [Netuno](../images/observatorio-netuno.webp), nuvens claras contornam a tempestade oval e se dividem em dois filamentos. O vento continua circulando, com um limite para a deformação entre latitudes que preserva as nuvens durante sessões longas. [Urano](../images/observatorio-urano.webp) abre inclinado para mostrar a faixa de nuvens em torno do polo e a separação entre os anéis finos.

As frentes de nuvens de [Vênus](../images/observatorio-venus.webp) se ramificam e se curvam perto dos polos. Em [Titã](../images/observatorio-titan.webp), uma camada azulada acompanha a borda da névoa âmbar. Retirar a atmosfera no laboratório também remove esses efeitos. Planetas, luas e anéis permanecem iluminados por inteiro, sem sombras.

Marte abre no laboratório com a câmera voltada para um vale ilustrativo inspirado em Valles Marineris. Os canais se ramificam entre bordas ocres e depósitos de poeira. [Marte antes e depois, em três escalas](../images/marte-antes-depois.png).

Na Terra, frentes alongadas atravessam os oceanos e deixam trechos de costa descobertos. Em [Júpiter](../images/observatorio-jupiter.webp), filamentos azulados separam as faixas de nuvens. Pequenos redemoinhos giram em sentidos alternados ao lado da Grande Mancha Vermelha. [Saturno](../images/observatorio-saturno.webp) abre inclinado para mostrar o polo norte em tons prateados e os anéis passando à frente do equador. [Comparação anterior das atmosferas e dos anéis](../images/atmosferas-aneis-antes-depois.png).

Em Saturno, o anel C translúcido dá lugar ao anel B, mais denso e dourado. A divisão de Cassini separa essa região do anel A, mais frio na cor. Um fio de luz marca o anel F externo. A filtragem acompanha o tamanho projetado dos detalhes para reduzir serrilhado em ângulos rasantes. As atmosferas usam um halo em duas camadas e um brilho suave na borda, sem escurecer as superfícies. Retirar a atmosfera remove o halo. O fundo dos sistemas, do observatório e do laboratório tem estrelas de cores e tamanhos variados, com halos discretos nas mais brilhantes e desenho agrupado para reduzir chamadas de pintura.

Confira as [capturas atuais dos globos](../images/globos-atualizados.svg). Planetas, luas e anéis continuam inteiramente iluminados, sem sombras.

## Alterar o programa

**Para jogar**, abra `index.html` com a pasta `static/` ao lado. A edição em `dist/` reúne tudo em um único HTML. Ambas funcionam sem servidor e sem instalar pacotes.

**Para desenvolver**, use Node.js 24 e npm. Na primeira execução ou após uma mudança em `package-lock.json`, rode `npm ci`. As ferramentas de montagem e verificação são dependências de desenvolvimento. Depois dessa instalação, a montagem e os testes JavaScript funcionam offline.

| Comando | Resultado |
| --- | --- |
| `npm run build` | Monta os scripts, dados e workers e atualiza o HTML da raiz. |
| `npm run build -- --portable` | Atualiza também o arquivo único da pasta `dist/`. |
| `npm run check` | Executa ESLint, Prettier, Knip e `npm test`. O [GitHub Actions](../../.github/workflows/check.yml) usa o mesmo comando a cada envio e pull request. |
| `npm run lint` | Procura erros de JavaScript nos fontes, testes e ferramentas. |
| `npm run format:check` | Confere a formatação sem editar os arquivos. |
| `npm run format` | Aplica a formatação do projeto. |
| `npm run unused` | Procura arquivos, exportações e dependências sem uso com o Knip. |
| `npm run typecheck` | Verifica os módulos JavaScript e os [exemplos de contratos](../../tests/types/contracts.ts) sem gerar arquivos. |
| `npm test` | Verifica os tipos, reconstrói o jogo e executa as suítes JavaScript. |
| `node tests/modules.cjs` | Verifica as dependências entre camadas, a física e o isolamento de estado diretamente nos fontes. |

Os comandos `node build_offline.cjs` e `node tests/run.cjs` continuam disponíveis. Antes de rodar um teste isolado que lê `static/`, reconstrua os arquivos. A interface também pode ser aberta por `static/index.html`.

O código do jogo continua em JavaScript. As anotações JSDoc usam os [contratos compartilhados](../../src/types) para oferecer autocompletar no editor e detectar incompatibilidades. Veja [como alterar um contrato](../tecnica/arquitetura.md#contratos-de-dados).

### Onde editar

Edite o JavaScript em [src/](../../src). Cada módulo declara suas dependências com `import` e sua interface com `export`. Os arquivos JavaScript na raiz de `static/` são gerados e serão substituídos durante a montagem. A estrutura da tela e os estilos continuam em [static/index.html](../../static/index.html) e [static/style.css](../../static/style.css).

| Área | Fontes | Por onde começar |
| --- | --- | --- |
| Matemática e física | [src/core](../../src/core) | `physics/gravity.js` calcula energia e aceleração. `conics.js` e `satellites.js` propagam órbitas. |
| Regras da simulação | [src/domain](../../src/domain) | `collisions/contact.js` detecta encontros. Em `planets/`, `evolution.js` coordena clima e civilização e `interstellar.js` trata expedições. |
| Comandos e tempo | [src/application](../../src/application) | `simulation.js` coordena o motor. `commands/` contém criação e lançamento de corpos. `time-playback.js` interpola os quadros de reprodução. |
| Renderização | [src/rendering](../../src/rendering) | Comece por `planets/globe.js` e `galaxy/galaxy-renderer.js`. Os shaders planetários são reunidos em `planets/shaders.js`. |
| Telas e controles | [src/ui](../../src/ui) | `app/app.js` conecta os controles. `laboratory/lab-ui.js` monta o laboratório. `genesis.js` controla a câmera de colisão. |
| Integração | [src/infrastructure](../../src/infrastructure) | `browser/` liga os módulos à página, `workers/` processa mensagens e `persistence/scenario.js` valida e migra cenários. |

Para ver FPS, tempos, corpos, detritos e erro de energia, acrescente `?diagnostico=1` ao endereço do jogo no navegador. O painel vem desligado. O [guia de desempenho](../tecnica/desempenho.md) explica como comparar versões com `npm run benchmark`.

O [guia de arquitetura](../tecnica/arquitetura.md) acompanha uma ação da interface até a física e explica como acrescentar módulos, localizar dependências e testar mudanças.
Consulte também o [guia de unidades](../tecnica/unidades.md) para converter massas, distâncias, velocidades e tempos.

### Dados e materiais

- `data/initial-state.json`: semente orbital usada na reconstrução; `static/initial-state.js` é gerado a partir dela.
- `data/lab_profiles.json` e `data/comet_catalog.json`: presets usados na reconstrução.
- `data/star_catalog.json` reúne estrelas e sistemas exoplanetários.
- `data/moon_catalog.json`: catálogo e proveniência dos dados lunares usados na semente.
- `static/assets/earth-geography.png`: geografia local, embutida pelo montador em `planet-assets.js`.
- `static/assets/surfaces/` contém 19 mapas de albedo de 2048 × 1024 gerados pelo shader. A visão geral usa versões reduzidas em `planet-assets.js`. Os detalhes de `planet-surface-*.js` e `planet-clouds.js` são carregados sob demanda, inclusive durante a aproximação de uma colisão programada.

Ao mudar os materiais de base no shader, execute `bash tools/bake-surfaces.sh` antes de reconstruir. Essa etapa opcional de autoria usa a montagem JavaScript, Python 3 e EGL/GLES do sistema. As texturas prontas já acompanham o projeto; abrir, reconstruir e testar normalmente não exige ferramentas gráficas. `node tests/surface-maps.cjs` verifica se os mapas correspondem ao shader.

### Formatação e verificações adicionais

O Prettier 3 usa `.prettierrc.json` e respeita os arquivos gerados listados em `.prettierignore`. Os comandos de formatação incluem JavaScript, TypeScript, HTML, CSS e o fluxo de integração contínua. A verificação completa reconstrói os artefatos do jogo e mantém os fontes intactos. Os utilitários Python usam `ruff format --line-length 100 tools/*.py`.

Para validar os shaders em máquinas com renderização por software, execute `ORBITA_GPU_CATALOG_SIZE=32 ORBITA_GPU_SIZE=512 bash tests/gpu-render.sh`. Esses limites reduzem o tamanho dos quadros de teste e mantêm todos os sistemas do catálogo.

## Dados e referências

O catálogo incluído é o conjunto já presente no projeto, com 455 luas: 1 da Terra, 2 de Marte, 115 de Júpiter, 292 de Saturno, 29 de Urano e 16 de Netuno. Não representa uma contagem atualizada de descobertas. Fontes e designações são preservadas em `data/moon_catalog.json`.

Referências dos dados: [elementos planetários JPL](https://ssd.jpl.nasa.gov/planets/approx_pos.html), [elementos orbitais de satélites JPL](https://ssd.jpl.nasa.gov/sats/elem/), [parâmetros físicos JPL](https://ssd.jpl.nasa.gov/sats/phys_par/) e [fichas planetárias NASA/NSSDC](https://nssdc.gsfc.nasa.gov/planetary/factsheet/). A Terra usa geografia [Natural Earth, de domínio público](https://www.naturalearthdata.com/about/terms-of-use/). Cores, nuvens, crateras, anéis e superfícies dos outros mundos são ilustrações procedurais, não fotografias.

A Terra tem transições suaves de biomas e nuvens mais esparsas, com bordas suaves e filamentos irregulares, preservando a máscara geográfica. A Lua usa bacias de basalto ilustrativas e crateras em várias escalas, com bordas minerais e depósitos radiais. Júpiter tem faixas de larguras variadas e tempestades; o enquadramento inicial do laboratório mostra a mancha avermelhada. Saturno abre com os anéis mais visíveis. Mercúrio tem material próprio, sem repetir os mares lunares. Io, Europa, Ganymede, Callisto, Titan, Enceladus, Tethys, Dione, Rhea, Iapetus e Triton usam materiais distintos; as demais luas recebem terrenos determinísticos por nome. Planetas, luas e anéis permanecem iluminados por inteiro, sem lado escuro solar nem sombras projetadas, por preferência explícita do usuário. Urano e Netuno usam paletas próximas das reconstruções em luz visível da [Universidade de Oxford](https://www.ox.ac.uk/news/2024-01-05-new-images-reveal-what-neptune-and-uranus-really-look-0). Os padrões de superfície continuam ilustrativos, sem representar feições cartográficas reais das luas.

Titan começa em novos cenários com aproximadamente 94 K e 1,5 bar, conforme a [ficha ESA/Cassini–Huygens](https://www.esa.int/Science_Exploration/Space_Science/Cassini-Huygens/Facts_about_Titan/%28language%29/eng-GB). Albedo e retenção térmica são parâmetros educativos aproximados. Lagos de metano, química do nitrogênio e água subterrânea não são simulados. Reduzir a atmosfera de Titan ou Vênus no laboratório também reduz seu véu visual. Cenários salvos conservam o ambiente que já tinham.

Há uma [prévia e registro da revisão visual](../historico/revisao-visual.md). Para verificar compilação GLSL, textura e pixels reais em Linux com EGL/GLES e Python 3 do sistema, execute opcionalmente `ORBITA_GPU_CATALOG_SIZE=40 ORBITA_GPU_SIZE=512 bash tests/gpu-render.sh /tmp/orbita-renders`. Esse teste usa apenas módulos padrão de Node/Python e bibliotecas gráficas do sistema; não faz parte do programa nem é requisito para abrir o jogo. Os testes normais continuam sendo `node tests/run.cjs`.

O balanceamento distingue recuperação microbiana, ecossistemas complexos e infraestrutura. Vapor reforça o efeito estufa em mundos com água acima de 310 K; o equilíbrio é recalculado durante a evolução. Cobertura oceânica acima de 90% reduz gradualmente os recursos da população (até 65% da parcela natural num mundo totalmente oceânico), preservando a possibilidade de vida marinha. Habitats continuam fornecendo suporte artificial. Os indicadores da aba Vida mostram a medida atual, a nota (favorável, limitante ou crítica), o motivo e a meta para atingir 100% naquele fator do jogo.

### Consequências visíveis

Luzes noturnas procedurais acompanham população, tecnologia e infraestrutura. Elas apagam com destruição e voltam com a reconstrução; áreas próximas de crateras recebem apagões ligados aos danos remanescentes. As luzes não são um mapa real de cidades. Em gigantes, elas dependem de habitats. A vegetação perde verde com a degradação da biosfera e reaparece conforme ecossistemas, água líquida e temperatura permitem. Continentes e posições das luzes permanecem fixos no corpo.

A quantidade de poeira lançada na atmosfera depende da energia por área, da pressão, da inclinação e do material dos dois corpos. Água, gelo e contatos oblíquos reduzem a fração mineral suspensa. Colisões sucessivas podem acumular até 100% da carga. A poeira decai exponencialmente em uma escala de 1 a 20 anos, conforme o estresse ecológico, e reduz a temperatura de equilíbrio em até 18%. O modelo integra esse resfriamento mesmo em saltos de tempo. O vapor excedente é parte da água já contabilizada e pode condensar conforme o clima local.

A sobrevivência humana depende de oxigênio adequado ou de habitats, mesmo quando há condições para microrganismos.

### Avanço global de tempo

No quadro **Avançar tempo (anos)**, escolha **Sem vídeo · ir ao resultado** ou **Mostrar evolução acelerada**. Na reprodução, informe a duração em **segundos** ou **minutos** (de 1 segundo a 60 minutos). Por exemplo: **100.000 anos em 30 segundos**, ou **100.000 anos em 2 minutos**. O cálculo usa 100 etapas, enquanto a reprodução interpola o movimento, o calendário, o clima e as civilizações a cada quadro da tela. A posição orbital de planetas e luas acompanha o instante simulado de cada quadro, incluindo as revoluções completas entre etapas. Para distinguir as voltas da Terra em um salto de 1.000 anos, experimente uma duração de 5 minutos (cerca de 18 quadros por volta a 60 FPS). As luas de impacto giram de acordo com a data exibida em cada quadro. O cálculo da órbita inclui o afastamento gradual provocado pelas marés. Para os demais mundos, o vídeo limita a rotação visual a aproximadamente uma volta a cada seis segundos para evitar cintilação ao comprimir milhares de anos. A orientação final coincide com a calculada. A suavização não altera o resultado físico nem o arquivo salvo. A duração é aproximada e pode aumentar se o cálculo ou o navegador estiver lento. **Pular vídeo** conclui o avanço sem esperar o restante da reprodução. É uma animação ao vivo na cena, sem gerar um arquivo de vídeo. As duas opções usam os mesmos passos físicos e chegam ao mesmo resultado; preservam a pausa e a velocidade e permitem desfazer no laboratório. Planetas, luas e anéis permanecem integralmente iluminados e sem sombras.
[Prévia no computador](../images/avanco-tempo.png) · [Prévia no celular](../images/avanco-tempo-mobile.png).

A animação normal continua usando N-corpos com passos adaptativos. O botão de anos usa propagação kepleriana das órbitas instantâneas ao redor do corpo dominante, incluindo satélites, trajetórias elípticas e de escape; sem gravidade disponível, o movimento é inercial. O centro de massa segue seu movimento. Esses saltos usam uma aproximação de dois corpos e não calculam perturbações mútuas ou encontros futuros em detalhe durante os séculos saltados. Não são uma previsão N-corpos de milhares de anos. Meteoros locais que já estão em aproximação são processados pelo integrador de colisões antes do salto. A referência de energia é atualizada ao entrar no estado orbital aproximado.

O ambiente recebe amostras intermediárias em todos os mundos compatíveis, usando fluxo estelar médio orbital nos saltos solares para evitar amostrar sempre a mesma estação. A execução acontece num Web Worker embutido, com progresso e sem servidor; há execução local de reserva quando workers não estão disponíveis. Pausa e velocidade são preservadas. O avanço aparece nos relatórios e pode ser desfeito, restaurando a data, as órbitas e todos os mundos. Explosões de séculos atrás não são reproduzidas ao terminar o salto.

Cenários novos e salvos usam `clock_version: 2`. Arquivos antigos preservam seus ambientes, populações e tecnologias, mas suas idades e os marcadores históricos são alinhados ao calendário orbital existente ao carregar; o antigo relógio independente do laboratório deixa de acumular tempo separado.

### Atlas galáctico 3D no estilo do Sistema Solar

A visão **Galáxia** desenha objetos 3D em perspectiva, com esferas luminosas, seleção, nomes, órbitas de referência e painéis no mesmo estilo da visão solar. Arraste para girar, use a roda ou pinça para aproximar, Shift + arraste ou botão direito para deslocar o enquadramento. Dois dedos permitem mover e ampliar. **Visão geral**, **Perto do Sol**, **Vista de cima**, **+** e **−** reenquadram a cena. A câmera galáctica é independente da câmera solar. Selecionar uma estrela abre seus dados; os destinos com a marca **◉ Explorável** permitem entrar no cenário solar ou em 4.784 sistemas extrasolares.

A lista contém **4.899 estrelas contando o Sol**, reunindo a seleção original de 120 estrelas HYG v4.1, Proxima Centauri via SIMBAD, hospedeiras extrasolares via NASA Exoplanet Archive e V1400 Centauri via AAVSO VSX, incluindo Sirius, Canopus, Arcturus, Rigil Kentaurus, Vega, Rigel, Betelgeuse, Antares, Deneb e Polaris. A busca aceita nomes, constelações e os aliases Alfa/Alpha Centauri A/B/C. As posições cartesianas heliocêntricas J2000 são arredondadas a 0,01 pc na amostra HYG original; a expansão NASA preserva a precisão das coordenadas de origem. O módulo usa a matriz equatorial → galáctica definida pelo Hipparcos e desloca a origem para um centro galáctico ilustrativo, com Sol em (−8200, 0, 17) pc. Distâncias exibidas são normas das coordenadas arredondadas convertidas em anos-luz; magnitudes e classes espectrais vêm da amostra. Em geral ela traz somente o prefixo espectral, não uma classificação completa, massa ou velocidades individuais. Capella e Dubhe têm classificações compostas revisadas, com referências específicas nos registros: [Torres et al. (2009)](https://doi.org/10.1088/0004-637X/700/2/1349) e [SIMBAD/CDS](https://simbad.cds.unistra.fr/simbad/sim-basic?Ident=Dubhe), respectivamente. A cor usa a classe dominante G, preservando as posições HYG. A amostra HYG não traz incertezas. Proxima conserva a paralaxe e seu erro publicados no SIMBAD; estes dados não substituem efemérides atuais.

As estrelas famosas não são espalhadas artificialmente pela Via Láctea: ficam em sua vizinhança real do Sol. No enquadramento galáctico elas podem ser indistinguíveis. **Perto do Sol** ou escolher um nome na lista aproxima a vizinhança, com redução de sobreposição dos rótulos. Componentes binárias com posições arredondadas iguais continuam distinguíveis pela lista, sem inventar separações. Os painéis informam as limitações dos dados.

A estrutura ampla usa **6.500 objetos ilustrativos**, com IDs estáveis e posições 3D separadas dos objetos catalogados. Eles podem ser selecionados e são identificados como ilustrativos. Nenhum recebe dados inventados apresentados como observações. Essa camada desaparece gradualmente em enquadramentos locais. O modelo é uma base de objetos navegáveis para futuras intervenções; criação, remoção e gravidade mútua entre estrelas ainda não foram introduzidas.

**Pausar**, **Velocidade** e saltos de 100, 1.000 e 10.000 anos continuam no calendário compartilhado. A animação é ilustrativamente acelerada (uma volta do Sol a cada 900 dias de jogo). O catálogo acompanha uma rotação comum que preserva suas distâncias relativas, sem afirmar previsão de movimentos reais. A estrutura usa rotação diferencial. Não são efemérides de toda a galáxia. O Sistema Solar e os planetas continuam evoluindo no motor existente. A cena galáctica usa WebGL para o disco e as estrelas estruturais e Canvas 2D para os demais elementos.


### Catálogo expandido em 16/11/2026

**4.899 estrelas contando o Sol, 4.784 sistemas extrasolares e 6.330 corpos planetários extrasolares**, incluindo a reconstrução hipotética de J1407b. A expansão acrescenta 4.763 sistemas e 6.277 planetas provenientes do NASA Exoplanet Archive. Os sistemas anteriores e seus identificadores foram preservados.

Busque pelo nome da estrela **ou do planeta** (por exemplo, `Kepler-22 b`, `K2-18 b`, `WASP-12 b` ou `HR 8799`). A lista tem páginas de 80 resultados e contagens automáticas. O mapa prioriza o destino selecionado e limita rótulos simultâneos a 24 no desktop e até 12 no celular; todos os destinos continuam acessíveis pela busca. Planetas, luas e anéis permanecem iluminados por inteiro, sem sombras.

A seleção exclui registros controversos e dados insuficientes. Massas, raios, luminosidades e elementos orbitais ausentes podem usar aproximações explicitadas; fora de Alfa Centauri, os cenários planetários do catálogo começam com uma única estrela central. Não é uma efeméride nem garantia de estabilidade orbital de longo prazo. [Critérios, consulta reproduzível e proveniência](../astronomia/catalogo-expandido.md). [Prévia do catálogo](../images/catalogo-expandido.png).

### Fontes e atribuição do catálogo estelar

- **HYG v4.1**, David Nash / Astronomy Nexus: https://github.com/astronexus/HYG-Database — documentação: https://github.com/astronexus/HYG-Database/blob/main/hyg/README.md
- Amostra compacta de 120 nomes brilhantes: Bryan Curran, *celestial-cartography*, derivada de HYG v4.1: https://raw.githubusercontent.com/bryancurran/celestial-cartography/main/meta.json . A origem e os arredondamentos foram conferidos no script de preparação do projeto. Nenhum código Python foi incluído ou executado aqui.
- Dados HYG adaptados em `data/star_catalog.json` e `static/star-catalog.js`: **Creative Commons Attribution-ShareAlike 4.0**, https://creativecommons.org/licenses/by-sa/4.0/ . Alterações: seleção de campos, identificadores locais, conversão de eixos e representação visual. A atribuição também consta nos metadados embutidos no HTML.
- Matriz ICRS → galáctica: Hipparcos / ESA SP-1200, documentada em ERFA: https://github.com/liberfa/erfa/blob/master/src/icrs2g.c . Foram usados os coeficientes de rotação, não o código C da biblioteca.
- Contexto para expansão futura: Gaia, ESA: https://www.esa.int/Science_Exploration/Space_Science/Gaia_overview . Esta versão não contém o catálogo Gaia inteiro.

### Dinâmica dos braços espirais

O antigo modelo girava uma distribuição inicialmente espiral com velocidades diferentes em cada raio; isso enrolava os braços até apagar sua forma em poucas voltas. A estrutura agora usa uma **aproximação cinemática prescrita de ondas de densidade**: quatro braços logarítmicos giram com velocidade de padrão própria enquanto estrelas entram e saem dessas regiões. Não é uma integração N-corpos autoconsistente, nem prova de que esse seja o único mecanismo da Via Láctea. A literatura também descreve braços transitórios e outros mecanismos.

A curva de rotação vem da forma de um potencial logarítmico suavizado, `Phi = v0²/2 × ln(R² + (z/q)² + Rc²)`. Em unidades da frequência solar, `Omega(R) = sqrt(Rsol² + Rc²) / sqrt(R² + Rc²)`. A frequência epicíclica é `kappa = Omega × sqrt(2 × (R² + 2Rc²)/(R² + Rc²))`; a vertical é `nu = Omega/q`. As estrelas fazem pequenas oscilações radiais e verticais limitadas, com a correção tangencial de primeira ordem da aproximação epicíclica. A unidade de tempo continua ligada ao calendário compartilhado e à rotação visual acelerada já indicada na interface.

Para manter uma distribuição espiral sem prender cada estrela a um braço, a fase relativa uniforme avança como `u = u0 + (Omega − OmegaP)t`, e a posição angular usa `theta = OmegaP t − cot(pitch) ln(Rg/Rref) + u − A/m × sin(m u)`, além da pequena correção epicíclica. Como `dtheta/du = 1 − A cos(m u) > 0`, as partículas passam continuamente pelos braços, permanecendo mais concentradas neles. A intensidade A é suavizada perto do centro e varia gradualmente no disco; não há reposição, teletransporte, reconstrução dos objetos ou crescimento secular do raio.

Parâmetros de jogo: quatro braços, abertura de 15°, velocidade de padrão 0,70 da frequência solar, núcleo de 1.125 pc, raio solar de 8.200 pc, q=0,85 e concentração máxima A=0,82. São escolhas para estabilidade e aparência, inspiradas em modelos publicados; não constituem ajuste observacional completo da Via Láctea. Os objetos do HYG continuam seguindo sua transformação comum anterior, preservando as distâncias relativas do catálogo.

O teste de regressão mede a concentração de quatro braços e sua abertura após 0, 0,5, 1, 1,7, 2, 5, 20, 100 e 10.000 voltas solares visuais, também em diferentes faixas radiais. Verifica estrelas atravessando braços e regiões intermediárias, oscilações limitadas, continuidade de fase, saltos diretos e preservação dos dados de catálogo. Um controle com o antigo enrolamento diferencial confirma a perda da espiral que motivou a correção.

Referências:

- Dobbs & Baba, *Dawes Review 4: Spiral Structures in Disc Galaxies* (2014): https://ned.ipac.caltech.edu/level5/March15/Dobbs/Dobbs2.html . Revisão dos diferentes mecanismos, inclusive ondas de densidade e o problema de enrolamento de braços materiais.
- NASA/ESA, *Hubble Spies Galactic Traffic Jam*: https://science.nasa.gov/missions/hubble/hubble-spies-galactic-traffic-jam/ . Explicação do movimento da matéria através das regiões espirais.
- galpy, documentação do potencial logarítmico: https://docs.galpy.org/en/latest/reference/potentialloghalo.html . Foi usada a forma matemática; não há dependência de galpy ou Python.
- Pettitt et al., *The morphology of the Milky Way — I* (2014): https://arxiv.org/abs/1406.4150 . Contexto para modelos de braços e faixas de abertura; os parâmetros do jogo não são reprodução do ajuste do artigo.

Os braços ficam para trás em relação à rotação: seguindo um braço para raios maiores, seu ângulo diminui enquanto a galáxia gira no sentido angular positivo. Isso caracteriza braços *trailing*. O sentido horário/anti-horário na tela muda ao observar o disco pelo lado oposto. Testes verificam essa relação geométrica nas duas vistas. Referência: https://galaxiesbook.org/chapters/IV-04.-Internal-Evolution-in-Galaxies_3-Spiral-structure.html .

**Proxima Centauri** foi adicionada a partir de SIMBAD/CDS (consulta em 03/11/2026): https://simbad.cds.unistra.fr/simbad/sim-id?Ident=Proxima+Centauri . Coordenadas ICRS na época J2000: 14h29m42,9461331854s, −62°40′46,164680672″; paralaxe Gaia EDR3 de 768,0665 ± 0,0499 mas, convertida em distância pela relação d(pc)=1000/paralaxe(mas). A magnitude V adotada é 11,13 e o tipo espectral M5.5Ve. O registro guarda fonte, parâmetros de origem e coordenadas cartesianas derivadas, sem o arredondamento de 0,01 pc usado na amostra HYG. A busca ignora acentos e aceita Proxima Centauri, Próxima Centauro, Alfa/Alpha Centauri C, GJ 551 e HIP 70890. Os parâmetros de órbita ilustrativa continuam separados dos dados de referência.

### Enquadramento estelar estabilizado

Ao enquadrar uma estrela, a câmera acompanha sua posição e compensa seu deslocamento angular em torno do centro galáctico. Isso remove o giro aparente acelerado da vizinhança, especialmente na amostra de catálogo que compartilha a mesma rotação de referência. O tempo, as órbitas e os dados dos objetos continuam avançando. A rotação manual da câmera permanece independente dessa compensação.

Deslocar o enquadramento ou usar dois dedos mantém o referencial estabilizado e o deslocamento escolhido em relação à estrela. Trocar o alvo conserva a orientação atual da vista. Fechar a inspeção libera o acompanhamento preservando a orientação; Visão geral restaura o enquadramento galáctico e seu movimento visível. Movimentos relativos próprios do modelo estrutural continuam existindo. Uma estrela ilustrativa selecionada permanece visível mesmo quando o zoom oculta a camada estrutural distante.

Os testes verificam posições de tela da vizinhança durante o avanço, saltos e retorno do calendário, passagens de fase de 180°/360°, rotação manual, deslocamento, pinça, troca de alvo e liberação da câmera. Também confirmam que as posições do mundo e o catálogo não foram congelados ou alterados para obter a estabilização.

### Explorar exoplanetas reais

Na **Galáxia**, busque **explorável** para reunir o Sol e os 4.784 sistemas extrasolares. A marca **◉ Explorável · N** informa quantos planetas da amostra estão disponíveis. Selecione a estrela e use **Explorar**; clique nos planetas para inspecionar a superfície ou abrir o laboratório. O painel estelar lista os planetas e oferece um link para a fonte.

A amostra original contém **52 planetas em 19 sistemas**: Proxima Centauri (2), Pollux (1), Hamal (1), Algieba (1), Kochab (1), 51 Pegasi (1), 55 Cancri (5), TRAPPIST-1 (7), Kepler-186 (4) HD 209458 (1), TOI-700 (4), LHS 1140 (2) Kepler-10 (3), GJ 1214 (1), GJ 436 (1), HD 189733 (1), HD 219134 (4), Kepler-11 (6) e Kepler-20 (6). Os primeiros cinco já estavam no catálogo; os outros quatorze foram acrescentados com posições de referência do NASA Exoplanet Archive. Foi acrescentada a reconstrução explicitamente hipotética de J1407b em V1400 Centauri, totalizando **53 corpos planetários em 20 sistemas extrasolares**. Essa seleção original foi preservada na [expansão do catálogo](../astronomia/catalogo-expandido.md).

Entrar ou retornar à visão de um sistema extrasolar usa teto de **400 dias/s** em sistemas múltiplos e **35 dias/s** nos demais, preservando o estado de pausa; explorar um de seus planetas usa teto de **2 dias/s**, com desaceleração adaptativa conforme o enquadramento. O motor aplica gravidade, colisões, laboratório e saltos de tempo aos corpos do sistema ativo. Ao mudar de destino, o anterior fica **suspenso**, conservando corpos, calendário e experimentos. Voltar ao Sol recupera o cenário solar anterior. **Salvar** exporta também os sistemas visitados; **Abrir** restaura o conjunto. Reiniciar volta ao cenário solar e limpa os destinos visitados. Arquivos antigos continuam compatíveis.

Massas mínimas de velocidade radial são usadas como massas dinâmicas e identificadas como mínimas no inspetor. Massas ausentes usam densidade terrestre; raios ausentes usam densidade terrestre nos rochosos e um raio de Júpiter nos gigantes. Esses valores aparecem como **estimados**. Os períodos publicados são exibidos como referência; o motor integra as massas e os semieixos adotados, com diferenças por arredondamento e escolhas de solução. Planos e fases iniciais são ilustrativos, sem efemérides. A luminosidade aproximada de cada estrela alimenta o laboratório, inclusive nos saltos de anos.

Aparência, rotação e ambientes são modelos educativos: não são fotografias nem detecções de oceanos, atmosferas ou vida. Não foram criadas luas ou anéis extrasolares. Todos os mundos permanecem **inteiramente iluminados, sem lado noturno ou sombras**, também no laboratório. Proxima c e companheiros candidatos foram excluídos; Kepler-186 f, marcado como controverso no arquivo, também ficou de fora. Pollux conserva uma nota sobre a discussão de atividade estelar. Sistemas binários incluem somente a hospedeira indicada.

Dados, referências e limites da amostra estão em [Sistemas extrasolares exploráveis](../astronomia/exoplanetas.md); a [prévia dos materiais dos dez sistemas originais](../images/exoplanetas.svg) usa pixels do renderizador do jogo. A suíte `tests/exoplanets.cjs` verifica órbitas, fluxo estelar, materiais, laboratório, integração e persistência. A suíte de interface percorre os treze destinos e verifica salvar/abrir o conjunto.

### Sentido da rotação ao voltar dos sistemas

A compensação de rotação da câmera atua somente na vizinhança estelar (distância da câmera e zoom pretendido menores que 900 pc). Ao afastar a vista até 2.500 pc, a câmera deixa de acompanhar a estrela e volta suavemente ao centro galáctico, conservando a orientação. Assim, o movimento do Sol não faz mais a galáxia passear pela tela. O retorno de um sistema abre diretamente a visão geral centralizada, como na primeira entrada. A rotação dos braços mantém seu sentido; selecionar novamente uma estrela restaura a estabilização local.

A fase da animação galáctica também é preservada ao trocar de sistema: carregar o calendário local de outro destino não faz a galáxia saltar para trás. O avanço do sistema ativo continua movendo a animação. Salvar/abrir conserva essa fase junto aos sistemas visitados. Testes cobrem os dois lados do disco, transição de zoom, continuidade da câmera, treze destinos com calendários distintos e persistência. As superfícies dos planetas continuam integralmente iluminadas, sem sombras.

Na [vista inicial](../images/via-lactea.webp), o disco de luz, gás e poeira acompanha a mesma onda espiral das estrelas. Uma passagem WebGL estima a emissão do disco, da barra central e do halo ao longo da linha de visão. Cada componente tem uma espessura própria. O cálculo fica restrito ao volume da galáxia e usa uma textura de ruído gerada localmente. Outra passagem desenha as 6.500 estrelas ilustrativas. A poeira é um efeito visual exclusivo do atlas. A camada se desativa ao entrar em um sistema planetário. Planetas, luas e anéis permanecem inteiramente iluminados, sem sombras.

A opção **Nomes ao aproximar**, ligada por padrão, ativa os rótulos abaixo de 12.000 pc. A [vizinhança solar](../images/vizinhanca-solar.webp) prioriza destinos separados na tela. A busca mantém todos os destinos acessíveis. A regressão opcional `tests/galaxy-gpu.cjs` verifica os pixels do disco nos dois lados e de perfil, a seleção, a resolução, o zoom e a recuperação de contexto.

A navegação não usa mais a pausa obrigatória da abertura de arquivos: viajar entre sistemas conserva a pausa do jogador. **Abrir** um JSON continua carregando o cenário pausado. Os testes de interface cobrem navegação com tempo rodando e pausado a 7,25 dias/s, retorno à galáxia, superfície, laboratório, fechamento rápido, cancelamento da mira e desfazer meteoros.

O teto inicial depende do nível da navegação: **400 dias/s em sistemas com duas ou mais estrelas, 35 dias/s nos demais sistemas e 2 dias/s em planetas**. Com **Tempo adaptativo** ligado, a velocidade efetiva pode ficar abaixo desse teto conforme o enquadramento. O laboratório, a superfície e os botões de pausa não zeram a velocidade. As transições também funcionam quando o jogador está pausado, sem retomar o tempo por conta própria.

### Buraco negro no centro galáctico

Um anel de luz marfim contorna a silhueta de Sagittarius A*. Incline a câmera para ver como a luz do lado distante do disco forma um arco sobre o centro. Na frente, filamentos dourados e alaranjados cruzam a silhueta em velocidades diferentes. O brilho se concentra de um lado quando o disco é visto de perfil.

**Sagittarius A*** aparece no centro (0, 0, 0) da galáxia, com marcação selecionável e um anel luminoso. Use **◉ Centro**, clique no objeto ou procure **Sagittarius A***, **Sagitário**, **Sgr A***, **buraco negro** ou **horizonte** no catálogo. O botão **Aproximar horizonte de eventos** enquadra a representação em detalhe. A caixa **Mostrar guia do horizonte** liga/desliga a linha tracejada interna. **Visão geral** retorna ao atlas.

O horizonte em si não emite luz. A guia representa um limite teórico, distinto da silhueta escura aparente maior, delineada pelo gás luminoso. O modelo usa massa arredondada de **4 milhões de massas solares**, baseada nos [resultados do Event Horizon Telescope (2022)](https://eventhorizontelescope.org/publications/first-sagittarius-event-horizon-telescope-results-i-shadow-supermassive-black-hole). Para o modelo sem rotação, `Rs = 2GM/c² ≈ 11,8 milhões de km`; a silhueta aparente tem raio `sqrt(27)/2 × Rs`. Não são uma medição do giro nem uma reconstrução da fotografia do EHT.

O WebGL usa uma aproximação visual da lente gravitacional e reaproveita a textura de ruído da galáxia para desenhar os filamentos. O Canvas 2D desenha a guia do horizonte e oferece uma versão simplificada do disco. A escala é ampliada mesmo na aproximação. O efeito é ilustrativo, sem traçado relativístico de raios ou mudanças na dinâmica da galáxia. Pausar o tempo ou ativar a preferência de movimento reduzido interrompe a animação. Planetas, luas e anéis continuam inteiramente iluminados.

[Disco em movimento com a câmera inclinando (vídeo de 5 s)](../images/centro-galactico-giro.mp4) · [Aproximação com a guia do horizonte](../images/centro-galactico.webp) · [Atlas com o buraco negro central](../images/via-lactea.webp). Os testes cobrem posição central fixa, raio de Schwarzschild, enquadramento, seleção, guia, diferentes orientações, pausa, movimento reduzido e integração com o catálogo e o painel.

## Detalhes dos globos e nuvens

Os 19 materiais locais usam mapas de 2048 × 1024 pixels, com crateras de vários tamanhos, raios de material ejetado e terrenos próprios de cada lua. A aproximação revela granulação mineral, estratos e veios no gelo. As nuvens da Terra, as faixas dos gigantes e as atmosferas de Vênus e Titan se deslocam com ventos que variam por latitude, independentemente da rotação do solo. Na Terra, a deformação dos ventos é limitada para evitar que as nuvens virem faixas ao longo do tempo; a cobertura deixa continentes e oceanos mais visíveis. O movimento atmosférico é ilustrativo, usa segundos reais e continua na inspeção e na pausa da física; a preferência de movimento reduzido o desativa. Comparações usam atmosferas no mesmo instante visual.

Todas as vistas preservam a iluminação integral, sem lado noturno ou sombras projetadas.

## Laboratório Estelar

Na visão geral do Sistema Solar ou de um sistema extrasolar com uma estrela, aproxime a câmera com a roda, a pinça ou o botão **+**. O **Laboratório Estelar** abre automaticamente quando a estrela fica próxima e fecha ao afastar a câmera. Se fechar o painel manualmente, afaste-se e aproxime-se de novo para reabri-lo.

Selecione uma estrela e clique em **Laboratório Estelar**. Em sistemas múltiplos, a câmera acompanha a estrela escolhida. A bancada abre com **Experimentos** fechado. Abra essa aba para ajustar a estrela. Fechar a aba mantém a seleção. Para criar órbitas ou lançar colisões, selecione a estrela principal. **Desfazer experimento** restaura o cenário do sistema inteiro.

O painel à esquerda mostra o tipo da estrela selecionada, a massa em massas solares (M☉), o raio em raios solares (R☉) e quilômetros, a temperatura em kelvin, a luminosidade em unidades solares (L☉) e o período de rotação. A indicação **Estado atual** muda para **Previsão dos ajustes** durante uma prévia. No computador, os experimentos ficam à direita. No celular, feche **Experimentos** para voltar a ver o painel na parte inferior.

Na [bancada estelar](../images/laboratorio-estelar.png), abra **Experimentos → Dados e ajustes da estrela**, logo acima de **Gênese · colisão estelar**. A prévia aparece na própria cena orbital, com a câmera e a linha do tempo disponíveis. [No celular](../images/laboratorio-estelar-mobile.png), role o painel inferior para passar do relatório aos controles. Arraste as barras de **massa, raio, temperatura e luminosidade**. Para aplicar as mudanças ao sistema, clique em **Aplicar experimento**.

Pequenos ajustes de raio preservam a massa e a temperatura. Por exemplo, aumentar o raio solar em 20% eleva a luminosidade em 44%. Ao arrastar a luminosidade, a temperatura muda primeiro. Se os valores se afastarem muito da sequência principal, a bancada corrige as outras medidas só até a margem permitida. Para voltar à configuração anterior durante o arraste, retorne ao ponto de partida antes de soltar o mouse.

Digite a massa, o raio, a temperatura ou a rotação para fazer ajustes livres. Para simular uma gigante que cresce e esfria, use **Evolução estelar**. A tabela compara o início do experimento com a previsão ou o estado atual. Abra [Energia e temperatura](#energia-e-temperatura) para acompanhar um planeta ou uma lua.

A bancada usa sempre o **modo livre**. Você pode ultrapassar a velocidade de rotação que causaria a ruptura da estrela. O modelo calcula a luminosidade pelo raio e pela temperatura efetiva. Ao expandir a estrela, confira quais corpos serão absorvidos antes de aplicar. Os corpos dinâmicos transferem massa e momento ao centro. As luas de catálogo saem com o planeta hospedeiro. Erupções, arcos, ejeções de plasma e achatamento são ilustrativos.

Em **Tipo do corpo**, troque a estrela por um [buraco negro](#buracos-negros-e-captura-de-matéria), estrela de nêutrons, pulsar ou magnetar. A troca preserva a posição e a velocidade. Com a mesma massa, o buraco negro mantém a atração newtoniana e zera a emissão estelar. Para os outros três remanescentes, a estimativa térmica usa raio de 12 km e temperatura de um milhão de kelvin. Planetas, luas e anéis continuam totalmente iluminados na imagem, inclusive com fluxo zero.

Use **Aplicar experimento** e **Ver órbitas** para acompanhar o sistema. **Salvar** inclui o estado anterior à primeira intervenção. Ao reabrir esse JSON, volte à bancada e use **Desfazer experimento** para restaurar os corpos, a data, a velocidade e a pausa. Arquivos antigos continuam abrindo pausados. Sem WebGL, o aviso de vídeo oferece uma prévia 2D do laboratório no sistema ativo.

### Evolução estelar

Em **Experimentos → Dados e ajustes da estrela → Evolução estelar**, clique em **Acelerar prévia** ou arraste o controle de fase. Pause para comparar o raio, a temperatura e a luminosidade na tabela. Em **Energia e temperatura**, escolha um mundo e observe o fluxo previsto. **Voltar ao estado atual** cancela a prévia.

Com o Sol, avance até **Gigante vermelha** e confira o aviso de absorção de Mercúrio. Com Proxima Centauri, compare o aquecimento até a fase hipotética de anã azul. O [tempo indicado](../astronomia/energia-estelar.md#evolução-estelar) é ilustrativo e conta a partir do início do percurso.

**Aplicar evolução** altera a estrela e resolve as absorções na data orbital atual. Avance em dias para observar a resposta térmica dos mundos. Você pode salvar e continuar de uma fase intermediária. Uma edição manual aplicada inicia outro percurso. **Desfazer experimento** recupera o sistema anterior à primeira intervenção.

### Sistema binário

1. Selecione o Sol ou a estrela central de um sistema extrasolar. Abra **Laboratório Estelar → Experimentos → Sistema binário e múltiplo**. Para comparar instantes exatos, pause o relógio antes de começar.
2. Escolha a companheira e dê um nome a ela. Na [prévia](../images/companheira-estelar.png), ajuste massa, raio, temperatura, separação e fase inicial. A velocidade é relativa à circular. Use **1×** para uma órbita circular ou **0,8×** para começar no ponto mais distante de uma elipse. Também há perfis de **Buraco negro** e **Estrela de nêutrons**. Ajuste a massa de um desses corpos e confira o horizonte ou o raio calculado. Para experimentar com dois objetos compactos, primeiro transforme o corpo central em **Dados e ajustes da estrela**.
3. Clique em **Criar sistema binário**. Na [vista do par](../images/sistema-binario.png), o marcador verde indica o baricentro, o centro de massa comum. Os planetas e as luas conservam suas posições e velocidades iniciais. Use **+¼ volta** para comparar fases, **+1 volta** para acompanhar um ciclo estimado ou retome o relógio. Para períodos muito curtos ou superiores a 365 dias, use os avanços em dias.
4. Em **Fluxo em**, selecione a Terra ou outro planeta. As letras A e B identificam as contribuições de cada estrela. Abra [Energia e temperatura](#energia-e-temperatura) para ver a energia acumulada e a curva térmica do mundo escolhido. Planetas, luas e anéis ficam totalmente iluminados em qualquer orientação.
5. Use **Enquadrar par na vista orbital** para acompanhar as estrelas no sistema. Para voltar à bancada, selecione qualquer uma delas e clique em **Laboratório Estelar**. [Veja o painel no celular](../images/sistema-binario-mobile.png).

Com **Tempo adaptativo** ligado, o relógio compartilhado desacelera para que uma órbita circular em destaque leve pelo menos 24 segundos reais. Isso vale na bancada depois da criação e na vista orbital com o par bem enquadrado. Nos sistemas múltiplos, a órbita mais rápida em destaque limita o ritmo. Afaste a câmera na vista orbital para recuperar a velocidade gradualmente. **Velocidade** na criação ajusta a órbita física. Para mudar apenas a reprodução, desmarque **Tempo adaptativo** e ajuste **Velocidade máxima**.

A previsão mostra como a inclusão desvia a trajetória da primária e quanto sua velocidade muda. Ela indica órbita circular, elipse, escape ou risco de encontro. É possível criar uma trajetória de colisão e deixar o relógio avançar. Se os corpos já se sobrepõem na posição inicial, aumente a separação. Para testar uma [captura por marés](#buracos-negros-e-captura-de-matéria), reduza a velocidade.

Quando A e B são estrelas comuns ou anãs marrons, **Provocar colisão** coloca as estrelas em queda frontal. O relógio avança até perto do contato, com limite de 30 dias por comando. Se o par ainda estiver em aproximação, avance em dias ou retome o relógio. A fusão mostra a velocidade, a energia de impacto e a massa resultante. **Desfazer colisão** recupera o par, os mundos e o relógio anteriores à queda. Depois, **Desfazer experimento** volta ao estado anterior à primeira intervenção estelar. **Salvar** conserva as duas etapas.

Com os ajustes iniciais do Sol e da anã laranja, a volta leva cerca de 12 dias. As linhas são previsões de dois corpos e mudam com as perturbações. Para estudar encontros próximos, prefira passos em dias aos [saltos aproximados em anos](../astronomia/energia-estelar.md#sistemas-binários).

### Sistemas múltiplos

1. Depois de [criar o par](#sistema-binário), clique em **Adicionar companheira**. Ajuste o perfil, o nome e a órbita de C. A separação e a velocidade são medidas em relação ao baricentro de A e B. A prévia permite cancelar sem alterar o cenário.
2. Clique em **Adicionar 3º corpo**. Para incluir [uma quarta estrela](../images/quatro-estrelas.png) ou outras, repita o processo. A bancada sugere uma órbita mais larga a cada inclusão. Confira as distâncias antes de confirmar. A gravidade mútua pode desestabilizar as órbitas dos mundos e das estrelas.
3. Em **Órbita em foco**, alterne entre **A + B** e **AB + C**. Na [vista do trio](../images/sistema-multiplo.png), a linha tracejada mostra o movimento do centro de massa do par. Com os ajustes iniciais do Sol, os períodos estimados são de 12 e 105 dias. **+¼ volta** usa o período em foco.
4. Avance **+1 dia** e compare o [fluxo recebido pela Terra](../images/sistema-multiplo-mobile.png). Mesmo ao observar só A e B, todas as estrelas continuam atraindo os corpos e iluminando os mundos. Para estudar encontros, avance em dias. Os [saltos em anos](../astronomia/energia-estelar.md#sistemas-múltiplos) aproximam cada órbita separadamente.

A previsão procura encontros entre todos os pares, mesmo fora da órbita em foco. A porcentagem de perturbação compara a diferença entre as acelerações que as companheiras externas provocam em A e B com a atração mútua desse par. É uma medida do desvio naquele instante. Os corpos mudam de posição e uma aproximação prevista pode deixar de ocorrer.

Com WebGL, **Enquadrar sistema na vista orbital** mostra o conjunto. Selecione qualquer estrela para voltar à bancada. Quando disponível, **Provocar colisão de A e B** dirige o encontro do par interno. **Restaurar o sistema anterior** recupera todas as componentes e o relógio de antes da queda. **Desfazer experimento** volta ao cenário anterior à primeira intervenção.

### Energia e temperatura

1. Pause o Sistema Solar e abra **Experimentos → Dados e ajustes da estrela → Energia e temperatura**. Em **Mundo**, selecione **Terra**. A tabela ao final permite comparar o fluxo de todos os planetas de uma vez.
2. Em **Tipo do corpo**, escolha **Buraco negro** e mantenha a massa. O fluxo previsto do Sol cai a zero. A temperatura atual e a curva ficam intactas durante a prévia.
3. Clique em **Aplicar instantaneamente** e avance **+1 dia** ou **+30 dias** para ver o [resfriamento da Terra](../images/temperatura-estelar.png). A partir do cenário inicial a 15 °C, o modelo indica 10,71 °C após 30 dias. Troque o mundo para comparar a Lua e Júpiter no mesmo instante. [Veja a curva no celular sem WebGL](../images/temperatura-estelar-mobile.png).
4. Use **Desfazer experimento**. Com o Sol ainda do mesmo tamanho, ajuste a temperatura para **6.500 K** e clique em **Aplicar experimento**. No mesmo intervalo de 30 dias, a [Terra aquece](../images/aquecimento-estelar.png) até 17,71 °C. Para observar intervalos maiores, use **Avançar tempo (anos)** com a alteração já aplicada.

**W/m²** indica o fluxo incidente naquele instante. **MJ/m²** mostra a energia que chegou de cada fonte desde o começo da medição. Ao substituir uma fonte, a energia que ela já forneceu passa para **Fontes anteriores**. A medição continua se você apenas ajustar a temperatura da mesma estrela.

O **fluxo absorvido médio** considera a luz refletida pelo mundo e a área da esfera. Em mundos rochosos, inclui também os espelhos e o para-sol. O **equilíbrio** é a temperatura para a qual o corpo tende se as condições persistirem. Nos gigantes, a temperatura é estimada a 1 bar e o calor interno aparece em separado. As luas precisam de massa e raio conhecidos para ter uma curva. As [estimativas térmicas](../astronomia/energia-estelar.md) preservam a iluminação integral de planetas, luas e anéis.

**Salvar** conserva a energia acumulada, a temperatura inicial e até 180 amostras recentes do clima por mundo. Se o experimento foi salvo antes de existir essa medição, ela começa na data gravada no arquivo. **Desfazer experimento** restaura também o histórico anterior à primeira intervenção.

### Efeitos e histórico dos mundos

Depois de intervir na estrela, clique em **Acompanhar mundos** ou abra **Dados e ajustes da estrela → Energia e temperatura**. Escolha o mundo na lista. Em **Efeitos** e **Histórico**, arraste o globo para girar e use a roda ou a pinça para ampliar. Volte a **Clima** para reenquadrar a estrela.

- **Efeitos** compara o início da medição com o estado atual. Ao apagar o Sol, a [água da Terra congela](../images/congelamento-estelar-mobile.png). Ao aquecê-lo, [a crosta pode derreter](../images/fusao-estelar.png). A barra divide a água restante entre líquido, gelo e vapor. O vapor pode condensar outra vez. A perda para o espaço retira água e gases do inventário. Gigantes gasosos têm uma leitura atmosférica.
- **Chegadas da supernova** mostra os tempos de viagem na ordem das distâncias no momento da explosão. O sinal ✓ indica uma chegada já registrada. Experimente ejetar 80% da massa do Sol e avançar **+15 min**. No cenário inicial, [a luz já alcançou Marte](../images/chegadas-estelares.png) e a matéria ainda viaja até Mercúrio. Avance **+1 dia** e depois **+30 dias** para ver quais luas resistiram e se os [anéis de Saturno se dispersaram](../images/cinturao-estelar.png).
- **Chegadas da quilonova** mostra o início da luz e duas frentes de matéria. Em **Clima**, a linha **Quilonova** separa a energia da luz transitória daquela recebida das estrelas. Esses dados aparecem após uma [colisão em órbita livre](#quilonova) ou ao carregar um cenário com uma emissão em curso.
- **Histórico** reúne até 64 eventos recentes por corpo. Abra um [evento na linha do tempo](../images/historico-estelar.png) para comparar os valores anteriores e posteriores. Se uma lua se fragmentar, selecione o planeta e escolha a lua em **Registro**. **Salvar** conserva os eventos, os cinturões e as frentes em trânsito. Rever o filme preserva o relógio da simulação.

Um mundo em fuga continua no cenário. Acompanhe a distância ao centro, a temperatura e a habitabilidade. Uma população com habitats pode resistir ao frio por mais tempo. Danos extremos podem extingui-la. O [modelo ilustrativo](../astronomia/energia-estelar.md#frentes-e-consequências) mantém planetas, luas e anéis inteiramente iluminados em qualquer orientação.

### Lançar corpo contra a estrela

Em **Experimentos**, abra [Gênese · colisão estelar](../images/lancamento-estelar.png). Em **Projétil**, selecione Júpiter ou crie um corpo. Para adicionar uma companheira, escolha [Dois sóis ou Anã marrom](#dois-sóis-e-anã-marrom). Ajuste a velocidade e a incidência de 0° (frontal) a 90° (tangente). Use folga zero para atingir a estrela. Para uma passagem próxima, experimente **2 R★**. A linha tracejada mostra a trajetória na cena principal. [No celular](../images/lancamento-estelar-mobile.png), role o painel inferior para acessar os controles.

**Lançar em modo cinema** abre a [câmera de Gênese](../images/genese-estelar.png) na própria cena. [Veja a câmera no celular](../images/genese-estelar-mobile.png). Pressione Espaço para pausar ou continuar. Use **Voltar ao laboratório** para acompanhar o restante da aproximação na bancada. **Lançar na vista normal** mantém os painéis visíveis desde o início.

Na mira e durante o lançamento, arraste a cena para girar a câmera e use a roda do mouse ou a pinça de dois dedos para ajustar o zoom. Na vista normal, o lançamento mantém o enquadramento da mira. No cinema, esses gestos ativam a câmera livre, inclusive durante a pausa. Toque em **Câmera livre** para retomar o acompanhamento automático.

A bancada calcula a trajetória newtoniana de dois corpos a partir de seis vezes a soma dos raios. O voo usa tempo cinematográfico e mantém o calendário parado. O sistema recebe o resultado no primeiro contato ou ao fim da passagem. A repetição preserva o resultado. Com movimento reduzido, use **Rever impacto** ou **Rever passagem** para assistir à sequência.

O relatório apresenta a energia cinética relativa no centro de massa e o saldo do projétil. Para os lançamentos de **Projétil**, a fração ejetada é uma estimativa limitada a 45%, com ejeção isotrópica. O limite de Roche estima a fragmentação. Os fragmentos são visuais e uma passagem conserva o corpo como uma unidade. Na absorção, as luas saem com o planeta e ficam fora do saldo. Na passagem, acompanham o planeta. **Desfazer experimento** restaura o sistema anterior à primeira intervenção.

### Dois sóis e anã marrom

Selecione o Sol e abra **Laboratório Estelar → Experimentos → Gênese · colisão estelar**. Escolha um dos [dois cenários do vídeo](../images/encontros-estelares.mp4). A [mira](../images/mira-dois-sois.png) mostra os trajetos em torno do centro de massa. Os contornos indicam as posições no contato ou na aproximação máxima. Use **Nomes** para ocultar ou mostrar os rótulos. Girar a câmera e cancelar a mira preservam o sistema.

| Cenário | Companheira criada | Resultado do contato com o Sol nos ajustes iniciais |
| --- | --- | --- |
| **Dois sóis** | Gêmea solar de 1 M☉, 1 R☉ e 5.772 K, a 300 km/s | Uma estrela de 2 M☉ e 2 L☉, com temperatura efetiva de cerca de 6.115 K |
| **Anã marrom** | Corpo de 0,05 M☉, 0,1 R☉ e 1.600 K, a 350 km/s | O Sol chega a 1,05 M☉ e cerca de 5.906 K no [modelo ilustrativo](../astronomia/energia-estelar.md#colisões-estelares-e-anãs-marrons) |

1. Escolha **Contato** e clique em **Lançar em modo cinema**. [No celular](../images/mira-dois-sois-mobile.png), os atalhos de contato e passagem ficam abaixo das propriedades da companheira. Observe a [ponte de plasma](../images/dois-sois.png) e o [clarão](../images/contato-dois-sois.png). Pause, use câmera lenta, pule ao resultado ou reveja a sequência. **Lançar na vista normal** mantém os controles na bancada. Com movimento reduzido, a apresentação começa no resultado.
2. Volte ao laboratório para comparar as leituras [antes e depois](../images/ana-marrom-mobile.png). A estrela ganha a massa da companheira e pode alcançar mundos próximos ao crescer. A prévia avisa quais serão absorvidos. No caso da [anã marrom](../images/ana-marrom.png), a potência adicional representa aquecimento. A temperatura efetiva também depende da área que emite luz.
3. Use **Desfazer experimento**, escolha novamente a companheira e toque em **Passagem**. A folga passa para 2 R★. A gravidade desvia os corpos sem transferência de massa. Ao sair da apresentação, confira [os dois corpos na bancada](../images/passagem-ana-marrom-mobile.png). Avance **+1 dia** e acompanhe a separação e o fluxo em cada planeta. **Sem volta fechada** indica uma trajetória aberta na previsão de dois corpos.

Nos sistemas extrasolares, a estrela local continua como alvo. Cada lançamento estelar cria uma nova companheira. Para colidir duas componentes já em órbita, use **Provocar colisão** em [Sistema binário e múltiplo](#sistema-binário). O perfil **Anã marrom** também está disponível ali. **Desfazer colisão** recupera o par anterior à queda e **Desfazer experimento** volta ao início. **Salvar** preserva o resultado e os pontos de restauração.

A fusão comum conserva a massa do par. Para acrescentar uma explosão, arme a [supernova no próximo impacto](#provocar-supernova) antes de escolher a companheira na Gênese. Uma passagem deixa o disparo armado.

### Quilonova

Estrelas de nêutrons, pulsares e magnetares que se tocam em órbita livre podem emitir uma quilonova. O cálculo usa o ponto do encontro. Para conferir os efeitos, abra **Dados e ajustes da estrela → Energia e temperatura**. A colisão livre segue o relógio do sistema e entra no histórico de impactos. Para repetir esse encontro, salve o cenário antes do contato.

A matéria ejetada continua brilhando mesmo quando o centro vira um buraco negro. Veja os [limites do modelo e a curva de luz](../astronomia/quilonova.md).

### Provocar supernova

Abra [Experimentos → Provocar supernova](../images/supernova.png). Escolha a intensidade e o remanescente. [No celular](../images/supernova-mobile.png), role o painel inferior. Confira a massa prevista e pressione **Provocar supernova** para iniciar na bancada.

Para usar a Terra como gatilho, marque **Disparar no próximo impacto** e toque em **Escolher projétil em Gênese**. Escolha a Terra, deixe a folga em zero e lance na vista normal ou em modo cinema. Uma passagem próxima mantém o disparo armado na bancada. Sair do laboratório desarma a opção.

[Veja a sequência de 12 segundos com um pulsar](../images/supernova.mp4). A estrela pulsa e se contrai até o clarão. Durante a [explosão](../images/explosao-estelar.png), a onda azul ultrapassa os filamentos alaranjados. A [nebulosa](../images/nebulosa-estelar.png) se dispersa e revela o remanescente. Aumentar a intensidade amplia a expansão e o brilho do gás. [Veja a nebulosa no celular a 80%](../images/nebulosa-estelar-mobile.png).

Use **Câmera lenta · 0,25×** para acompanhar os rastros de matéria, pause para observar os detalhes ou selecione **Pular ao resultado**. Com movimento reduzido, a cena já começa no resultado. **Rever supernova** repete apenas a animação. Volte aos experimentos para consultar o relatório em **Dados e ajustes da estrela** ou desfazer a experiência.

No modo livre, a intensidade expulsa 20%, 50% ou 80% da massa central. Se houver impacto, o cálculo inclui a parcela incorporada do projétil. O clarão aplica o encontro e a explosão juntos. Cancelar antes dele preserva o cenário. A nova massa altera a gravidade quando o relógio volta a avançar. O gatilho e as escalas do filme são ilustrativos. No relógio da simulação, a luz e a matéria chegam em instantes distintos. Abra [Efeitos e histórico](#efeitos-e-histórico-dos-mundos) para acompanhar as consequências.

### Buracos negros e captura de matéria

Use **Abrir** para carregar o [cenário da Terra em órbita circular](../../data/terra-buraco-negro.json). Ele começa pausado e contém apenas a Terra e o buraco negro. Na vista orbital, aproxime a câmera até separar os dois corpos e gire para olhar de frente o plano da órbita. A matéria arrancada acompanha a velocidade relativa. Com pouca velocidade lateral, o fluxo cai quase em linha reta. Com mais velocidade, pode contornar o buraco negro e formar uma espiral. O sentido se inverte quando a órbita se inverte. A pausa congela as partículas.

Durante a transferência, o Laboratório Estelar enquadra a corrente e o buraco negro juntos. O vento estelar aparece como partículas mais dispersas. Para acompanhar uma passagem rápida, mantenha o **tempo adaptativo** ligado e aproxime a câmera. Depois da ruptura por maré, a trilha se apaga em até três períodos orbitais locais. O disco continua visível enquanto houver matéria suficiente. Um salto que ultrapasse essa fase pode mostrar diretamente o disco.

![Três correntes de maré com velocidade lateral crescente](../images/correntes-de-mare.png)

O diagrama usa os traçados do jogo com marcadores simplificados para a Terra e um buraco negro de 500 M☉ a 0,04 UA. Da esquerda para a direita, a velocidade lateral vale 0,009, 0,65 e 1 vez a circular. Planetas e luas perdem massa e encolhem durante o transbordamento. A cor sugere aquecimento. A [espiral e a cauda externa](../tecnica/arquitetura.md#encontros-e-acreção) são ilustrativas.

Para comparar as órbitas, abra **Dados e ajustes da estrela → Tipo do corpo → Buraco negro**. Sem alterar a massa, experimente **Aplicar instantaneamente** ou [**Assistir ao colapso**](../images/colapso-estelar.png). A sequência de oito segundos mostra a contração, a rotação do plasma e a distorção da luz. As duas opções dão o mesmo resultado físico. Selecione **Ver órbitas** e avance alguns dias. Depois desfaça, digite 2 M☉ no campo de massa e repita.

Para acompanhar uma captura, mantenha o Sol como estrela e abra [Sistema binário e múltiplo](#sistema-binário). Em **Companheira**, escolha **Buraco negro**. Com 5 M☉ e separação de 0,12 UA, compare a previsão enquanto altera **Velocidade · × circular**.

| Velocidade | Previsão inicial |
| --- | --- |
| 1× | O Sol e o buraco negro orbitam o centro de massa com captura fraca do vento estelar. |
| 0,32× | As marés rompem o Sol. Cerca de 0,56 M☉ ficam ligadas ao buraco negro e o restante escapa. |
| 0,2× | A trajetória leva à captura integral do Sol. |
| 1,6× | A companheira segue uma trajetória de escape. |

Clique em **Criar sistema binário** e avance com **+1 dia**. A estimativa de captura usa a órbita atual. O motor calcula a divisão da matéria quando o corpo cruza o limite de ruptura. O painel indica a taxa capturada, a massa recebida e a distância para transbordamento do lóbulo de Roche. A 0,06 UA do Sol com 11 ou 100 M☉, só há captura de vento. Para observar o transbordamento com 100 M☉, use 0,04 UA, velocidade circular e **+1 h**. O brilho da corrente é ilustrativo. Nessa órbita, a taxa inicial é de cerca de 6,2 × 10⁻¹⁰ M☉/ano. Em mil anos o Sol conserva mais de 99,9999% da massa se o par permanecer isolado.

**Tipo atual.** A bancada preserva o tipo de catálogo enquanto a estrela mantém as propriedades originais. Ao modificar a estrela, o campo **Tipo** acompanha a [classificação estimada](../astronomia/energia-estelar.md#ajustes-da-sequência-principal). Por exemplo, um Sol com 0,76 M☉, 0,80 R☉ e 4.895 K aparece como **Anã laranja · K**. O nome Sol continua identificando o mesmo corpo.

Se a estrela encolher até ficar dentro do lóbulo de Roche, a captura pode se restringir ao vento. A massa pode parecer constante por milhões de anos por causa do arredondamento. Confira a taxa anual no painel do sistema binário. Para explorar o envelhecimento nuclear, use **Evolução estelar**.

**Efeito na estrela.** Consulte a taxa anual e a descrição da doadora no painel do sistema binário. Anãs vermelhas, estrelas solares e outras estrelas da sequência principal encolhem e perdem brilho. O Sol esfria. Uma gigante pode perder o envelope, aquecer e expor o núcleo. A bancada identifica esse estágio mesmo após salvar e reabrir. **Destino possível** indica uma anã branca para estrelas de baixa massa ou uma estrela de nêutrons ou buraco negro após o colapso de um núcleo massivo. A supernova tipo Ia por acreção exigiria uma anã branca recebendo matéria. O relógio não dispara esses eventos automaticamente. Veja os [limites do modelo](../astronomia/buracos-negros.md#alimentação-contínua).

**Para acompanhar a perda do envelope**, use uma estrela isolada de 1 M☉, 80 R☉, 4.000 K e rotação de 400 dias no modo livre. Adicione um buraco negro de 100 M☉ a 2,7 UA com velocidade circular. Avance 100 anos e depois mais 500 anos. Nesse exemplo do modelo, a gigante passa por cerca de 0,95 M☉ e termina com um núcleo quente de 0,4 M☉. Aproximar demais os corpos pode levar à ruptura por marés antes de completar a transferência.

Dois buracos negros podem se fundir ao toque dos horizontes.

Ao voltar, consulte **Dados e ajustes da estrela**. [O relatório no celular](../images/acrecao-estelar-mobile.png) identifica a captura e separa a massa do buraco negro, a matéria em trânsito e o disco. A massa total já participa da gravidade. Use **+10 dias** para ver o gás estelar alimentar o disco e **+60 dias** para acompanhar a drenagem e o aumento do horizonte. Esses botões avançam o sistema inteiro, inclusive em pausa. O disco perde brilho até desaparecer. **Salvar** conserva a evolução em curso. **Desfazer experimento** restaura o cenário anterior à primeira intervenção.

Consulte os [critérios de captura e limites das aproximações](../astronomia/buracos-negros.md).

## Observatório cinematográfico

Selecione um planeta ou lua e abra **Observatório cinematográfico**. A vista ocupa toda a tela, com enquadramento amplo, nome e dados do mundo, passeio suave da câmera e botões para visitar os mundos da vista atual. Arrastar interrompe o passeio; **Iniciar passeio** o retoma. **−/+**, roda e pinça aproximam até 12×; **Reenquadrar** restaura a câmera. Escape fecha o observatório. **Contemplar**, no cabeçalho principal, recolhe os painéis; **Mostrar painéis** os restaura. O passeio e a atmosfera não alteram o tempo nem as órbitas da simulação.

Júpiter e Saturno agora usam atmosferas procedurais calculadas ao vivo: faixas com velocidades diferentes, filamentos em evolução e circulação na tempestade de Júpiter. O movimento é perceptível em poucos segundos, inclusive com a física pausada e durante o uso do laboratório. A rotação física mantém seus períodos originais; os ventos visuais são acelerados para observação. Movimento reduzido desativa tanto os ventos quanto o passeio automático. Comparações mantêm o mesmo instante atmosférico.

A interface usa painéis compactos, tons de azul profundo e detalhes dourados. A vista de observação adapta o canvas à janela e pode usar até 1536 pixels de resolução interna, com redução automática quando a renderização fica lenta. Planetas, luas e anéis continuam integralmente iluminados, sem sombras ou terminador solar.

A Grande Mancha Vermelha mantém posição e contorno oval em relação ao globo de Júpiter. Os ventos das faixas passam ao redor dela; a circulação interna continua animada sem esticar ou desfazer a tempestade. A rotação do planeta e o passeio da câmera ainda podem levá-la para o lado oposto. A regressão gráfica verifica sua presença, área e formato até uma hora de animação atmosférica.

O laboratório usa um seletor discreto sobre a cena orbital com **Vida**, **Civilização** e **Experimentos**. Aproximar revela o menu; afastar o recolhe. Escape fecha os controles. A câmera e a navegação permanecem ativas; planetas, luas e anéis ficam integralmente iluminados, sem sombras.

Em **Experimentos → Esferas de terraformação**, escolha o material e informe a espessura da camada global em metros ou a massa em kg. Os dois campos se atualizam juntos. Por exemplo, lance 1000 m de água e depois 250 m de oxigênio. Para gases, a espessura representa o volume a 20 °C e 1 bar dividido pela área do planeta. A prévia converte a carga em volume e camada global de água ou em aumento de pressão seca no planeta selecionado. Os atalhos preenchem a massa para 1 cm ou 1 m de água e para +0,01 ou +0,1 bar de gás. O lançamento representa uma entrega instantânea e suave. Água chega a 20 °C e se distribui entre líquido, gelo e vapor. Gases aumentam a pressão seca conforme a massa entregue, a gravidade e a área do mundo. O₂ enriquece a atmosfera em oxigênio e N₂ dilui a fração existente e conserva a pressão parcial de O₂ no instante da entrega. O resultado mostra a pressão seca antes e depois em bar. A porcentagem de adequação da pressão na aba Vida mede habitabilidade. Esferas mais massivas aparecem maiores em escala visual comprimida. O aquecimento adicional pelo CO₂ depende da pressão acumulada das entregas, com ganhos decrescentes. Dividir a mesma massa em várias esferas nas mesmas condições produz o mesmo equilíbrio. Cenários antigos conservam o aquecimento já registrado como referência para novas entregas. A curva é uma aproximação do jogo. A temperatura converge para o novo equilíbrio ao avançar o tempo.

Em **Experimentos → Espelhos orbitais**, ajuste a luz estelar adicional e consulte a temperatura de destino antes de aplicar. Ao aplicar um ganho acima de 0%, painéis refletores aparecem em órbita do planeta. Ganhos maiores mostram mais painéis, e aplicar 0% os desliga. Os espelhos são uma intervenção fictícia persistente. A pressão seca permanece igual, mas o aquecimento gradual pode transformar água em vapor e alterar a pressão total. Use 0% para desligar.

Em **Experimentos → ⛱️ Para-sol orbital**, escolha a porcentagem de luz bloqueada. Para experimentar em Vênus, aplique **99%**, avance o tempo e acompanhe **Pressão** e **CO₂ condensado**. A membrana dourada aparece ao lado do globo, com separação ilustrativa e iluminação integral. A pressão responde à temperatura: o modelo aproxima o equilíbrio de fases do CO₂ e conserva o gás depositado na superfície. A leitura em bar equivalentes indica a pressão que esse depósito exerceria se voltasse ao ar. Use **0%** para recolher o para-sol e observar o reaquecimento. O modelo considera o CO₂ original de Vênus e o entregue por esferas. Outros gases permanecem no ar; os tempos de resfriamento são ilustrativos.

![Vênus com o para-sol orbital dourado implantado](../images/venus-para-sol.webp)

Colisões entre corpos dinâmicos estão sempre ativas, inclusive ao carregar cenários antigos. Em **Experimentos → Gênese · colisões de mundos**, consulte o histórico de impactos. Desfazer restaura todo o cenário, inclusive calendário e outros corpos (até oito intervenções nesta sessão). A área **Vida** reúne os indicadores de população e habitabilidade e termina com o quadro **Gravidade**. Avançar anos continua evoluindo todo o sistema.

A [prévia esquemática do menu orbital](../images/laboratorio-bancada.svg) documenta a organização; não é uma captura do navegador. `docs/laboratorio-preview.png` é uma captura histórica da interface anterior. Os testes `tests/lab-research.cjs` e `tests/ui-earth.cjs` cobrem as esferas, o efeito estufa, a mistura de gases, as abas, a persistência, a validação e o comando Desfazer.


Exoplanetas usam paletas ilustrativas variadas e estáveis por nome: gigantes gasosos sem a Grande Mancha de Júpiter e rochosos com tons minerais distintos. Todos permanecem iluminados, sem sombras.

No modo de sistema, estrelas usam cores da classe espectral do catálogo e tamanhos visuais escalados pelo raio físico (escala comprimida para facilitar a navegação). A seleção mostra a classe espectral e uma família aproximada pelo raio. Planetas continuam iluminados sem sombras.

A textura do terreno mantém amostragem estável também na borda do globo: o shader evita derivadas de textura inválidas junto ao espaço transparente, impedindo cintilação entre quadros iguais. A correção preserva a iluminação integral, sem sombras.

Em mundos inundados, crateras permanecem registradas no histórico físico, mas a água encobre as marcas rochosas submersas. Poeira suspensa mantém o oceano visualmente distinto do solo; impactos não removem o reservatório de água. Aquecimento suficiente ainda pode mudar a água para vapor, conforme o modelo térmico. A iluminação continua integral, sem sombras.

O laboratório abre ao aproximar um planeta ou lua no sistema. A cena orbital permanece visível; os botões Vida, Civilização e Experimentos abrem um painel deslizante. Clique de novo no botão ativo para recolher o painel. A iluminação permanece integral, sem sombras.

O laboratório agora é um menu sobre a própria cena orbital: aproximar revela as opções e afastar as recolhe, sem trocar câmera, perspectiva, rotação ou escala. Roda, pinça, arraste e atalhos continuam navegando no espaço. A seleção de impactos usa o planeta da cena principal.

### Impactos na cena orbital

O laboratório é acessado pelo zoom; o antigo botão foi removido. A cauda incandescente cresce em brilho e extensão com a densidade do ar na altitude do meteoro e com sua velocidade em relação ao alvo. Na Lua, a rocha chega sem cauda. [Prévia anterior ao novo efeito de aquecimento na Terra e na Lua](../images/entrada-atmosferica.png). O contato produz clarão localizado, pluma turbulenta com lóbulos e jatos, frente de condensação que acompanha a curvatura do planeta e fragmentos balísticos com rastros. A onda atmosférica não aparece no vácuo. Rocha, vapor de água e gigantes mantêm materiais distintos. O detalhe se adapta ao desempenho e movimento reduzido evita flashes intensos e partículas. A câmera permanece livre, sem zoom automático, e os mundos continuam integralmente iluminados, sem sombras.

A animação de impacto agora separa a escavação, a coroa de material ejetado, a ascensão turbulenta e a dispersão. O volume tem circulação na borda da pluma, lóbulos irregulares, uma frente de poeira rente ao solo e dissolução progressiva. No oceano, o spray se abre para os lados e um jato central sobe quando a cavidade se fecha. Na Lua, a poeira se abre num cone oco com filamentos irregulares. A gravidade do alvo curva a cortina para baixo enquanto o material mais lento volta à superfície. A forma do cone teve como referência as [observações de Dimorphos pelo Hubble](https://science.nasa.gov/missions/hubble/hubble-captures-movie-of-dart-asteroid-impact-debris/). Esses efeitos são visuais e estilizados: não geram novas colisões nem dano adicional.

No close WebGL de uma cratera, a borda irregular e os blocos nos depósitos de ejeção acompanham o giro do terreno. No interior, os canais de rocha fundida perdem o brilho conforme o impacto esfria. Ao afastar a câmera ou girar a cratera em direção à borda do globo, os blocos e canais se misturam gradualmente aos depósitos mais largos. [Percurso do close à órbita](../images/cratera-lunar-transicao.png) · [Ver a mesma cratera lunar quente e fria](../images/cratera-lunar-detalhe.png).

Na rocha, a cratera se abre do centro para a borda. Os depósitos aparecem primeiro junto à borda e depois ao longo dos raios de ejeção. No oceano, um anel de espuma acompanha a abertura e o fechamento da cavidade, e a água ressurge no centro. Nos gigantes gasosos, a frente abre a névoa superior e revela uma camada de nuvens mais profunda, que volta a ficar encoberta. São fases ilustrativas do impacto.

A qualidade adaptativa limita partículas, segmentos e amostras volumétricas. Movimento reduzido remove filamentos, coroas, fragmentos e clarões intensos, com entrada e saída suaves da pluma. O enquadramento da textura acompanha o alcance do volume, sem mover a câmera. Planetas, luas e anéis continuam integralmente iluminados, sem terminador ou sombras projetadas.

Na aproximação, o asteroide tem contorno irregular. A cauda de plasma acompanha a velocidade relativa projetada pela câmera. Depois do contato, uma cortina translúcida se ergue da borda da cratera. Na água ela se abre em lâminas claras de spray. Na rocha e no solo lunar, suas dobras carregam poeira mineral. A borda da cortina cai mais cedo em mundos de maior gravidade. As gotas fundidas perdem o brilho e os blocos de rocha continuam visíveis na descida. Na chegada ao solo eles levantam grãos, e na água produzem pequenos anéis que acompanham a inclinação da superfície. [Comparar o spray terrestre e a poeira lunar](../images/cortinas-de-impacto.png) · [Ver as plumas por material](../images/impactos-cinematograficos.svg).

Na fusão entre mundos, o material fundido se concentra nas dobras da cortina de ejeção. A borda dessas dobras se enrola e se estende em filamentos incandescentes acima do vapor. Num choque frontal a cortina se abre ao redor do contato, e num choque oblíquo ela se alonga na direção do movimento. Quando os dois mundos se separam após um contato rasante, cada um leva uma faixa de aquecimento na face atingida. Dentro da faixa, veios estreitos perdem o brilho primeiro e deixam um rastro acobreado que se apaga aos poucos. Planetas, luas e anéis mantêm a iluminação integral, sem sombras. [Prévia do vapor na colisão da Lua com a Terra](../images/vapor-planetario.png).

A frente de choque desloca as coordenadas das nuvens, concentra vapor na borda e abre uma clareira transitória atrás dela. A pluma usa ruído deformado em três dimensões, bordas suaves, 32–64 amostras por raio e enquadramento de renderização proporcional ao tamanho da explosão, sem alterar a câmera. Espaço fora da pluma tem densidade zero; os planetas permanecem sem sombras.

[Sequência da onda nas nuvens e dispersão da pluma](../images/onda-nuvens.svg): quatro capturas com câmera e vento fixos para evidenciar o efeito do impacto. Para reproduzir as prévias e verificar cinco fases de cada material: `ORBITA_IMPACT_ONLY=1 bash tests/gpu-render.sh /tmp/orbita-impact-upgrade`, seguido de `node tools/preview-impacts.cjs /tmp/orbita-impact-upgrade`.

### Cometas e composição dos impactos

[Entrada, impacto e formação lunar](../images/impactos-e-acrecao.png). As duas primeiras fileiras comparam um meteoro rochoso e um cometa com 70% de gelo no mesmo local, com a mesma energia. A névoa azulada do cometa aparece antes da entrada na atmosfera. No choque, o vapor de gelo ultrapassa a coluna de poeira. A fração de metal prolonga o brilho dos fragmentos de rocha fundida. Essas cores e durações são escolhas visuais.

A última fileira acompanha um exemplo de acreção em três instantes. Os veios quentes percorrem os braços de poeira em direção ao núcleo. Conforme o material se incorpora, os braços se desfazem e a crosta esfria. A iluminação de planetas, luas e anéis permanece uniforme em todos os ângulos.

No laboratório, escolha meteoro rochoso, metálico ou cometa gelado e personalize as frações em massa de água/gelo, rocha e metal (total 100%). Densidade independente permite representar porosidade. A composição persiste ao salvar durante o voo. Água é adicionada apenas no contato, com quantidade registrada no histórico, e sua fase depende das condições do mundo. Rocha e metal contribuem para a massa incorporada; não há química mineral. Meteoros pequenos conservam a fusão integral, sem escape de vapor; impactos grandes podem ejetar massa pelo modelo de detritos; gigantes não ganham oceano superficial. O aquecimento e os danos do impacto continuam ativos. Iluminação permanece sem sombras.

### Ecologia, catástrofes e energia civilizacional
O laboratório acompanha microrganismos, vegetação/fotossíntese, fauna e vida inteligente separadamente. Água líquida e clima favorecem os produtores; fotossíntese acumula oxigênio gradualmente, e fauna depende de produtores e pressão parcial de oxigênio. Habitabilidade inclui sequelas ecológicas: resfriar o planeta não restaura sua cadeia alimentar. Grandes impactos destroem fauna, infraestrutura e população, interrompem a evolução e deixam uma escala de recuperação persistente. Poeira decai uma vez por passo, em anos, enquanto a recuperação ecológica pode levar centenas de milhares a milhões de anos.

Prioridades equilibrada, ecológica, reconstrução e pesquisa permitem orientar o desenvolvimento. O indicador principal usa Kardashev–Sagan, K=(log10(P em watts)−6)/10; a potência estimada depende da população, conhecimento e infraestrutura operacional. Conhecimento antigo continua armazenado para compatibilidade e relatórios, mas não equivale a Kardashev. A Terra inicial fica perto de K=0,73; projetos estelares permitem alcançar o tipo II. A primeira etapa interestelar acrescenta um registro global de energia e expedições a outros sistemas; a expansão industrial por setores permite chegar ao tipo III (veja a campanha abaixo).

As taxas são parâmetros de jogo, não cronologias científicas: origem microbiana lenta, surgimento de produtores e animais em escala de milhões de anos, recuperação de espécies sobreviventes mais rápida. Vida inteligente é uma possibilidade determinística do jogo, não um destino biológico universal. A atmosfera usa um balanço simplificado de O₂, sem ciclo completo de carbono, nutrientes ou reações químicas. Cada salto permite até 10 milhões de anos. O cenário aceita até 1 bilhão de anos acumulados. Perto desse limite, o relógio perde precisão em intervalos de poucos segundos.

Referências conceituais: [Kardashev, artigo original](https://technosearch.seti.org/wp-content/uploads/2018-09/Kardashev_CTA102.pdf), [NASA: impacto de Chicxulub](https://science.nasa.gov/earth/earth-observatory/sediment-swirls-off-the-yucatan-149114/).

O campo de avanço fica acima do planeta no laboratório e permite digitar de 1 a 10.000.000 de anos por operação, incluindo valores fracionários, independentemente do menu aberto.

### Projetos espaciais escolhidos pelo jogador
No laboratório do planeta, abra **Civilização**. Em **Tipo I · Planetária** ficam a rede de satélites (K 0,7) e as usinas orbitais (K 0,95). Em **Tipo II · Estelar** ficam os coletores estelares (K 1,05) e o enxame de Dyson (K 1,5). Cada obra depende da anterior. A capacidade industrial se acumula com população, conhecimento e infraestrutura. As obras cobram pontos uma vez, podem ser pausadas e continuam com o relógio compartilhado. Os prazos são parâmetros de jogo.

A produção cresce com a fração construída e conservação. Sem população sustentada, a obra para e a conservação decai; sem estrela, os coletores não produzem energia. Energia espacial se soma ao cálculo de Kardashev, sem injetar todo esse calor no planeta. A coleta estelar combinada de vários mundos é limitada a 60% da luminosidade. Não se modelam mineração física, transporte de energia ou alterações da emissão estelar.

Satélites e usinas aparecem ampliados em torno dos mundos; coletores e enxames aparecem junto à estrela. São símbolos visuais em órbita, não novos corpos gravitacionais. Há oclusão atrás do globo, sem sombras ou hemisférios escurecidos; a representação combina o globo WebGL e componentes em Canvas. Salvar, carregar, desfazer e comparações preservam o estágio construído. [Prévia esquemática com a geometria dos componentes](../images/projetos-espaciais.svg).

As construções possuem silhuetas diferentes: satélites com painéis azuis e antenas, usinas com módulos anulares e radiadores, coletores em anel e Dyson com grandes faixas industriais cruzadas. Trilhas orbitais e oclusão mostram profundidade. A animação visual usa tempo de exibição, continua durante a pausa e não altera a física; comparações e preferência por movimento reduzido mantêm os componentes fixos.

A aproximação de estrelas usa tamanho físico projetado, limite de distância fora da superfície e câmera centrada sem atraso. O rastro do Sol não é desenhado na vista centrada nele; sua dinâmica gravitacional permanece ativa.

O Dyson agora forma uma armação esférica de quatro anéis industriais espessos, com faces metálicas, bordas luminosas e painéis de coleta. Os segmentos surgem conforme a construção avança e giram lentamente como um conjunto. Visual inspirado na referência de [anéis de Dyson da Forbes](https://forbes.com.br/forbes-tech/2024/05/60-civilizacoes-alienigenas-avancadas-podem-existir-na-via-lactea-dizem-cientistas/), sem incorporar imagens externas ao jogo.

### Civilização interestelar · expedições e postos

Na aba **Civilização**, abra **Tipo II · Estelar**. A seção **Expedições** fica abaixo do enxame de Dyson e mostra o requisito que falta para lançar, o custo, a duração da viagem e as missões em andamento. Escolha um sistema na lista ou use **Escolher destino no mapa**. Os resumos das três etapas ficam visíveis mesmo quando elas estão recolhidas. A potência global soma os watts registrados dos mundos habitados, postos e setores antes de calcular K. Mundos fora da tela conservam a última leitura, enquanto postos, obras e setores continuam evoluindo.

Para lançar uma **nave-semente**, um único mundo no sistema ativo precisa ter Dyson completo, K ≥ 2, pelo menos 1 milhão de habitantes, suporte acima de 0,5 e 250.000 pontos industriais. O lançamento desconta esses pontos uma vez do mundo elegível, identificado no painel. Selecione outro destino explorável. Não é possível enviar uma segunda missão ao mesmo destino ou enviar para um sistema já registrado como habitado. Para trocar a origem, entre nesse sistema.

A viagem usa a distância cartesiana entre estrelas no catálogo, em anos-luz, a **0,1 c**. Não usa a rotação ilustrativa acelerada do mapa. A duração é distância / 0,1, em anos; aceleração, relatividade e movimento próprio não são modelados. Não há consumo adicional durante o voo. Os custos, requisitos e capacidades das naves são regras fictícias de jogo.

As missões compartilham um relógio persistente, independente das datas locais dos sistemas. Ele avança pelo tempo físico efetivamente simulado, inclusive passos do laboratório e saltos em segundo plano. Pausar interrompe a passagem automática; **Avançar 100 anos** é uma operação explícita que mantém a pausa. Trocar de sistema não adianta nem reinicia uma viagem.

A chegada estabelece um **posto orbital**, indicado na lista de expedições e na estrela selecionada. Abra **Tipo III · Galáctica** para construir indústria, coletores e Dyson no posto. Os postos produzem energia e podem lançar novas expedições após completar Dyson. Não geram população planetária. Visitar um sistema não estabelece um posto.

Salvar conserva o registro global e as missões, inclusive em voo; arquivos antigos começam sem expedições. Reiniciar limpa a progressão interestelar. Desfazer um experimento restaura também o registro interestelar ao instante do cenário anterior. Os planetas, luas e anéis permanecem integralmente iluminados, sem sombras.

Verificação: `node tests/interstellar.cjs` cobre requisitos, custo único, distância, chegada, soma energética, migração, validação e relógio. `tests/ui-earth.cjs` cobre o painel e a continuidade da missão ao trocar de sistema. A suíte completa inclui os dois testes: `node tests/run.cjs`.


### Campanha jogável até Kardashev III

Em **Civilização → Tipo II · Estelar**, o botão **Começar no Tipo II** equipa a Terra com Dyson e 2 milhões de pontos industriais, preservando os mundos. Esse atalho opcional requer o Sistema Solar, Sol presente e população terrestre sustentada. Pode ser usado antes da primeira expedição. A etapa **Tipo III · Galáctica** reúne a gestão dos postos, os territórios e o atalho para o mapa galáctico.

1. Envie naves-semente a três estrelas diferentes (250.000 pontos por nave). Avance o tempo até a chegada.
2. Em cada posto, construa **indústria → coletores → Dyson**. A indústria aumenta a renda de 100 para 1.000 pontos/ano; o estoque máximo é 2 milhões. As obras custam 10.000 / 100.000 / 1 milhão e duram 100 / 1.000 / 5.000 anos. Espere a renda necessária entre obras. Os postos continuam produzindo fora da tela.
3. Com três postos Dyson ativos, clique em **Orion · Conquistar** no mapa de territórios. Cada setor custa 1,5 milhão de pontos de um posto Dyson disponível, escolhido automaticamente. Um estaleiro conduz uma expansão por vez.
4. Avance em intervalos de até **100.000 anos**. Após integrar um setor, conquiste seus vizinhos no ciclo de 12 setores. A produção cresce durante a integração; seis setores completos bastam para superar **10³⁶ W**, exibindo a conquista de **Kardashev III**. É possível continuar até os doze.

Os setores são regiões estratégicas ilustrativas, cada uma agregando 1 bilhão de estrelas fora do catálogo individual, com luminosidade média de um Sol e coleta de 50,1%. A integração leva de 100 a 210 mil anos conforme o setor. Essa abstração de jogo não simula bilhões de órbitas, guerra ou viagens individuais. A produção agregada não duplica os mundos do catálogo. Remover a estrela de um estaleiro pausa sua expansão; territórios já integrados mantêm sua energia.

Na vista geral da galáxia, territórios em expansão têm contornos dourados, territórios integrados ficam verdes e nós industriais aparecem conforme o progresso. Rotas e marcas identificam estrelas alcançadas. De perto, postos exibem estação, módulos industriais, coletores e anéis de Dyson; um estaleiro ocupado acrescenta doca e naves. Planetas, luas e anéis permanecem integralmente iluminados, sem sombras. [Prévia da geometria do estaleiro](../images/conquista-galactica.svg) (ilustrativa, gerada pelos comandos de desenho do jogo).

**Salvar cenário** conserva campanha, territórios, progresso, indústria e expedições. Arquivos antigos recebem uma lista vazia de setores; reiniciar limpa a campanha. Testes: `node tests/galactic-strategy.cjs`, `node tests/space-visuals.cjs` e `node tests/ui-earth.cjs`. O teste estratégico percorre as regras desde a entrada no tipo II até o III; os testes existentes verificam o relógio físico e o worker. Suíte completa: `node tests/run.cjs`.


### J1407b · trinta anéis para explorar

Pesquise **J1407b**, **J1407**, **V1400 Centauri**, **V1400 Cen** ou **Super Saturno** na Galáxia. Selecione **Explorar V1400 Centauri** e escolha J1407b. A inspeção de superfície enquadra todo o conjunto; arraste para observar a inclinação e aproxime para ver o gigante gasoso e as faixas. São **30 anéis visuais** com divisões, densidades e tons próprios, geometria tridimensional e oclusão pelo globo, sempre iluminados por inteiro, sem sombras. A escala radial dos anéis é comprimida para manter o planeta visível; não representa suas proporções físicas.

A estrela está em **Centauro**, em **AR J2000 14h 07m 47,93s / declinação −39° 45′ 42,7″** (211,94971° / −39,76186°), conforme [AAVSO VSX](https://vsx.aavso.org/index.php?oid=283111&view=detail.top). As coordenadas cartesianas do catálogo são calculadas a partir dessa direção e da distância aproximada de **139 pc / 453 anos-luz**, adotada por [Kenworthy et al. (2020)](https://arxiv.org/html/1912.03314v1). Esse estudo também fornece o raio estelar de 1,039 raios solares e a luminosidade de 0,40 solar usados no jogo. Massa estelar aproximada: 0,9 solar; classe espectral K5IV(e) Li. A posição de referência é real; a rotação acelerada do mapa não é uma efeméride.

**J1407b permanece uma hipótese, não um planeta confirmado.** O [modelo de Kenworthy e Mamajek (2015)](https://arxiv.org/abs/1501.05652) interpreta o eclipse de 2007 com **37 anéis**, estendendo-se a aproximadamente 90 milhões de km do centro. O jogo representa 30 faixas artísticas a pedido do usuário, sem afirmar que elas foram fotografadas ou que sua quantidade foi medida diretamente. [Klaassen et al. (2025)](https://arxiv.org/abs/2512.13254) reportam a não detecção da fonte candidata nas observações ALMA de 2024. A natureza do objeto e sua órbita continuam incertas.

Para exploração, o cenário adota **20 massas de Júpiter, 1,5 raio de Júpiter, semieixo de 8 UA e excentricidade 0,2**, com período calculado pela gravidade do modelo. Esses valores são escolhas ilustrativas, não uma solução orbital observada. A associação gravitacional com a estrela é parte dessa reconstrução. As notas de hipótese aparecem na seleção do sistema e nos dados do planeta.

A [prévia de J1407b](../images/j1407b.svg) mostra duas vistas do jogo com os anéis inteiramente iluminados. Para contar as 30 faixas na imagem e verificar se a iluminação permanece igual ao deslocar ou remover a estrela, execute `ORBITA_J1407_ONLY=1 bash tests/gpu-render.sh /tmp/orbita-j1407`. Acrescente `ORBITA_GPU_SIZE=512` no início do comando para repetir a verificação em resolução intermediária. As suítes de galáxia, exoplanetas e interface cobrem busca, posição no catálogo, exploração e salvamento.


### Colisões gigantes · da Lua ao anel

Em **Laboratório Planetário → Experimentos → Lançar outro corpo**, o alvo é sempre o planeta explorado. Escolha uma lua, planeta ou asteroide de massa igual ou menor; o próprio alvo e detritos não aparecem na lista. Ajuste velocidade de 1 a 100 km/s e ângulo de 0 a 65 graus. **Lançar corpo contra o alvo** reposiciona o projétil perto do alvo, libera a lua do catálogo para a física dinâmica e inicia a simulação devagar. Se o projétil tiver luas, elas mantêm a posição e a velocidade que tinham no instante do lançamento e passam a seguir trajetórias independentes. Quando o conjunto excede o limite de 60 corpos dinâmicos, as luas com órbitas elípticas válidas em torno do Sol podem continuar no catálogo nessas órbitas. Ângulos altos podem produzir uma passagem sem contato. O experimento modifica o cenário; salve antes caso queira guardar a configuração original.

No contato, o motor ejeta até 35% da massa combinada. O histórico mostra as porcentagens que retornam à superfície, entram em órbita e escapam da gravidade do remanescente. O cálculo usa uma distribuição simplificada de velocidades de lançamento. A velocidade relativa do choque define a extensão dessa distribuição. A gravidade e o momento angular separam os três destinos. Na vista de perto, a poeira acompanha o arco de retorno e o caminho de fuga. Com o tempo adaptativo ligado, a aproximação dá alguns segundos para seguir a queda. O material ligado se espalha ao redor do planeta e a faixa se afina enquanto assenta. [Sequência no jogo, em horas simuladas](../images/detritos-lua-terra.webp) · [Diagrama das trajetórias](../images/destino-detritos.svg).

A faixa de retorno percorre um arco balístico e devolve sua massa ao remanescente quando reencontra a superfície. A faixa de escape segue uma trajetória aberta em relação ao remanescente. Cada faixa é representada por seu centro de massa. O material com energia negativa e momento angular suficiente se distribui em 24 pacotes que perdem movimento radial e formam um disco. A simulação contabiliza o recuo do remanescente e guarda a massa e o momento linear de lançamento de cada faixa. As trajetórias são aproximações locais que usam a gravidade do remanescente no instante da ejeção.

Após um impacto, o laboratório acompanha seis fases: espiral de ejeção, disco quente de vapor e rocha, achatamento com chuva de magma, acreção, nascimento da lua e resfriamento com afastamento. O disco transfere momento angular para a faixa externa. O material interno retorna ao planeta. Além do limite de Roche fluido, os pacotes se fundem em conjunções quando suas órbitas se tocam e a velocidade relativa fica abaixo da velocidade de escape do par. Na vista normal, cada fusão mostra os grãos se reunindo em torno dos dois aglomerados e um brilho breve na junção. O sobrevivente conserva seu desenho mineral e cresce pelo volume incorporado. Com **Tempo adaptativo** ligado, o comando **Acompanhar evolução · +30 dias** permite rever os encontros do intervalo em ordem. [Dois encontros do mesmo aglomerado no standalone](../images/acrecao-lua-terra.webp). A lua resultante nasce a cerca de 20 mil km do centro de um planeta do tamanho da Terra, a 2.200 K. O disco desaparece quando sua massa foi absorvida. O tempo simulado controla a cor da crosta e a expansão gradual da órbita. Use **Acompanhar evolução · +30 dias** para avançar o encontro e o laboratório para acompanhar o resfriamento por anos.

**Como o ângulo muda o resultado.** No modelo, um encontro frontal lança uma fração maior da velocidade na direção radial. Material abaixo da velocidade de escape pode subir e cair de volta sem formar disco. Num encontro oblíquo, uma parcela maior pode conservar velocidade tangencial suficiente para circularizar acima da superfície. A relação entre ângulo e velocidade tangencial é uma aproximação do jogo. Simulações de impactos gigantes mostram que o momento angular e as condições iniciais influenciam a massa disponível em órbita. [Canup, 2014](https://pubmed.ncbi.nlm.nih.gov/25114302/).

[Prévia da pluma e da fusão lunar](../images/impacto-e-fusao.png). A fileira superior mostra Marte atingindo a Terra a 12 km/s e 25°. A inferior amplia um exemplo de encontro entre dois aglomerados. O contato aquece a crosta, abre fissuras luminosas e dispersa gotas de rocha fundida. O brilho diminui à medida que os fragmentos se incorporam. A sequência é uma representação visual dos contatos registrados pelo simulador. As gotas não acrescentam massa ao sistema. Planetas, luas e anéis continuam iluminados por inteiro.

No lançamento de Marte contra a Terra a 12 km/s e 25°, procure a placa alaranjada na ponta do braço aos **3 s**. Aos **6 s**, ela já contornou parte da Terra. A quina quebrada e o veio claro acompanham seu giro desde a saída do vapor. O rastro começa estreito junto à placa e se alarga em direção à corrente. Entre **6 e 9 s**, a faixa interna avança e abre um vão entre dois grupos. A pausa da apresentação congela as placas e a poeira, e o detalhe baixo conserva a peça principal. [Sequência sem rótulos nas duas câmeras](../images/pluma-braco.webp) · [Quadros de 1, 3, 6 e 9 s, com a segunda câmera girada 54°](../images/pluma-ejecao-orbital.webp).

Na comparação animada, a coluna esquerda mostra a versão anterior e a direita mostra a atual. A linha de cima acompanha o lançamento a 25°. A de baixo mostra o controle frontal a 0° na câmera girada 54°. [Comparação antes e depois](../images/nuvem-antes-depois.webp).

No disco externo, a poeira rareia enquanto concentrações de rocha se aproximam ao longo da órbita. Esses pequenos aglomerados repartem o volume sólido de cada pacote simulado. Os encontros entre os pacotes determinam a massa da lua resultante.

**Onde uma lua pode crescer.** No modelo de disco de Salmon e Canup, as marés desfazem agregados fluidos na região interna. O disco se espalha, entrega material além do limite de Roche e prolonga a alimentação da lua por até cerca de um século nos cenários estudados. O jogo estima a distância crítica ao centro por `2,44 × raio do planeta × (densidade média do planeta / densidade dos detritos)^(1/3)`. Para fragmentos de silicato de 3.300 kg/m³ em torno da Terra, isso dá cerca de 18.400 km. A faixa externa do jogo representa material já transportado além dessa distância. Seu crescimento exige encontros entre pacotes. [Salmon e Canup, 2012](https://doi.org/10.1088/0004-637X/760/1/83).

**Quanto tempo leva.** O experimento Lua–Terra explora o crescimento a partir de detritos. A duração depende dos períodos orbitais e dos encontros entre os pacotes. Para a origem da Lua terrestre também existem simulações hidrodinâmicas nas quais parte do material ejetado permanece coesa e entra diretamente em órbita como um grande satélite, em questão de horas. Essa via exigiria modelar a deformação e a autogravidade do material durante o choque. [Kegerreis et al., 2022](https://arxiv.org/abs/2210.01814).

**Limites do modelo:** é uma regra de jogo, não uma previsão científica da colisão Terra–Lua. Os pacotes e as luas condensadas usam órbitas keplerianas sem interação mútua, como as luas de catálogo. As três faixas orbitais aproximam a redistribuição de momento angular. A simulação acompanha a fuga e o retorno balístico, mas não resolve a hidrodinâmica do impacto, o transporte viscoso do disco ou a ablação na reentrada. A massa total é conservada na ejeção e na acreção; o momento linear é conservado no instante da ejeção, mas a aproximação orbital posterior não garante conservação global de momento ou energia. Impactos gigantes usam uma compressão arredondada, seguida de rebote amortecido e retorno à esfera. Essa animação tem tempo de apresentação comprimido e conserva o volume visual do remanescente; não calcula hidrodinâmica ou o tempo físico de relaxação. Os pacotes contam no limite de 1000 corpos; o lançamento exige espaço para eles.

Verificação: `node tests/debris.cjs` e `node tests/run.cjs`. [Prévia esquemática da evolução](../images/colisao-acrecao.svg), com posições extraídas do motor da simulação.


### Recomposição após colisões gigantes

O impacto Lua → Terra produz uma **deformação arredondada e temporária**: o globo se comprime na direção do contato, expande transversalmente e volta à esfera com um rebote menor. A deformação preserva o volume do planeta remanescente; a massa e o raio perdidos na ejeção continuam determinados pelo modelo físico. Não fica um pedaço faltando. A duração é cinematográfica, sem pretender prever a relaxação hidrodinâmica real.

A superfície mantém bacias de material fundido, fissuras incandescentes e cicatrizes minerais que esfriam com o tempo simulado. Até quatro marcas grandes giram com o planeta. Cenários antigos com fraturas salvas também exibem uma esfera completa. A regra vale na cena principal, superfície, laboratório e comparação. Movimento reduzido omite a deformação. Planetas, luas e anéis continuam integralmente iluminados, sem sombras.

Os detritos saem do contato e se espalham no disco antes da acreção. O modelo orbital simplificado permanece; os fragmentos representam pacotes de massa. Verificação gráfica: `ORBITA_FRACTURE_ONLY=1 bash tests/gpu-render.sh /tmp/orbita-fracture` verifica contornos completos, impactos sucessivos, materiais e iluminação; `ORBITA_CONTACT_ONLY=1 bash tests/gpu-render.sh /tmp/orbita-contact` verifica deformação transitória, ausência de buracos e recuperação completa. [Capturas reais da recomposição](../images/fratura-planetaria.svg).

Os fragmentos maiores de acreção usam o mesmo renderizador WebGL dos planetas e luas: superfície esférica com textura mineral, terreno craterado e fissuras incandescentes que esfriam com o tempo. A alternativa sem WebGL mantém a representação esquemática. Fragmentos finos se concentram gradualmente nos grupos destinados a formar luas. Os materiais permanecem integralmente iluminados, sem sombras ou hemisfério escurecido.

[Prévia do fragmento quente renderizado](../images/fragmento-quente.png) · [fragmento resfriado](../images/fragmento-frio.png). Verificação gráfica específica: `ORBITA_FRAGMENT_ONLY=1 bash tests/gpu-render.sh`.

O modelo representa o vapor e a dissipação por pacotes de massa. A espessura da nuvem diminui durante a condensação. O cálculo de conjunções permite avançar o relógio sem perder encontros entre pacotes. Discos de arquivos anteriores mantêm sua evolução original.

A ejeção usa 1.728 partículas visuais por lote, com distribuição de tamanhos, espessura tridimensional, resfriamento individual e rastros curtos calculados pela própria trajetória. Poeira translúcida acrescenta volume sem escurecer os corpos. Os pares de aglomerados têm tempos de aproximação diferentes, preservando as etapas e o volume agregado. [Prévia interativa da formação lunar](../images/acrecao-animada.html). Abra localmente com WebGL para percorrer a ejeção, a acreção e o afastamento usando o motor do jogo.

Na acreção por pacotes, a lua de impacto conserva o identificador e o desenho mineral do último aglomerado. A temperatura do laboratório controla a extensão das áreas fundidas e o brilho das fissuras. [Ver o mesmo corpo antes da última fusão, ao nascer e após 5.000 anos simulados](../images/lua-formacao-resfriamento.webp).


Colisões com ejeção de massa ou projétil de raio ≥ 8% do alvo usam o efeito de colisão grande: clarão de contato dimensionado pelo raio do projétil, deformação passageira, cicatrizes e detritos persistentes. Elas não reproduzem a aproximação fictícia de meteoro, a pluma volumétrica local ou o zoom automático de cratera. Meteoros menores mantêm sua sequência cinematográfica. A iluminação permanece integral, sem sombras.

A transição de colisões grandes combina a compressão e recomposição do globo, a onda de choque na superfície e uma cortina curva de material ejetado durante os primeiros segundos. Verificação gráfica: `ORBITA_CONTACT_ONLY=1 bash tests/gpu-render.sh` compara o contato, a deformação, o rebote e a esfera recuperada.

### Gênese · colisões de mundos

**Para ver a sequência completa**, abra a Terra no cenário inicial e escolha **Laboratório Planetário → Experimentos → Gênese · colisões de mundos**. Selecione **Lua**, velocidade inicial de **12 km/s**, ângulo de **25°** e **Lançar em modo cinema**. A atração gravitacional muda a velocidade até o contato. [Veja as capturas do jogo, da aproximação à lua recém-formada](../images/genese.html).

1. Observe onde os dois mundos se tocam. A junção se ilumina e lança jatos laterais. Na Lua, as fissuras se abrem a partir da zona comprimida. Na Terra, a onda atravessa a superfície, o oceano e as nuvens. A tela mostra quanto material retorna, entra em órbita ou escapa.
2. Após três segundos, escolha **Rever impacto** para ver o contato em close a **0,25×**. Arraste a barra para parar em qualquer ponto dos três primeiros segundos da apresentação. Arraste a cena para girar a câmera. **Voltar à cena** ou **Esc** recupera a câmera e a pausa anteriores. O relógio do sistema fica parado durante a repetição, sem aplicar o impacto outra vez.
3. Cerca de 14 segundos após o contato, escolha **Assistir à formação das luas**. Esse comando avança **todo o cenário**, inclusive calendário, órbitas, clima e civilizações. A apresentação desacelera o movimento orbital para mostrar a chuva de magma, a condensação e cada encontro gravado pelo motor.
4. A câmera termina na órbita calculada e o relógio pausa. Use **Retomar** para voltar ao laboratório com o tempo em movimento. **Esc** sai da cena ao vivo. **Desfazer** no laboratório restaura o cenário anterior ao lançamento.

[Veja o primeiro segundo do impacto em câmera lenta](../images/genese-impacto.mp4) ou [consulte os controles de repetição](../images/genese-repeticao.png). O close fica disponível no modo cinema quando um mundo incorpora o outro, até começar a formação das luas. Encontros rasantes que preservam os dois corpos e a preferência por movimento reduzido mantêm a vista aberta. A repetição fica disponível apenas na sessão de cinema. Os jatos e as fissuras ilustram a compressão calculada para a cena. Planetas, luas e anéis permanecem inteiramente iluminados, sem sombras.

Arraste para girar a câmera e use a roda para mudar a distância. O botão de câmera alterna entre o controle livre e o automático. É possível pausar durante a fusão dos aglomerados. Com movimento reduzido, a câmera permanece aberta e a simulação dispensa os closes animados.

Neste exemplo, sete fusões deixam uma lua de aproximadamente **620 km de raio** após cerca de **58 dias** simulados. Experimente **Marte** nas mesmas condições para observar a queda dos aglomerados. Um choque frontal pode deixar apenas material em retorno ou em fuga. Um contato rasante pode preservar os dois mundos.

![A pluma curva e a frente de aquecimento na colisão da Lua com a Terra](../images/genese-pluma.png)

#### Aproximação e vista normal

Em **Maré na aproximação**, ajuste a rigidez relativa, o alongamento máximo e a distância de início. Por padrão, a maré começa quando os centros chegam a três raios do maior mundo. Cada corpo responde à diferença entre a atração no lado próximo e no lado distante, dividida pela sua própria gravidade superficial. A figura sólida alonga-se ao longo da linha dos centros e conserva o volume. A atmosfera e os oceanos formam um bojo voltado para o companheiro.

Durante a aproximação, a deformação abre fissuras. A intensidade da maré e os segundos simulados de exposição determinam quanto da rocha exposta ganha brilho de lava. Assim, dois encontros à mesma distância podem mostrar superfícies diferentes. Na passagem rápida aparecem poucas marcas. Na prolongada, mais trechos das fissuras se iluminam e surgem campos de lava. O brilho acompanha a rotação do terreno. A iluminação do globo continua integral, sem sombras. [Comparação de duas aproximações da Lua e da Terra](../images/mare-lua.png)

O aquecimento de maré é um efeito visual ilustrativo. Pausar congela sua progressão e salvar conserva a exposição do encontro. A temperatura média do laboratório e a transferência de massa seguem o modelo de contato. Dentro do limite de Roche estimado, grãos podem começar a se desprender visualmente do corpo de menor massa.

Em **Laboratório Planetário → Experimentos → Gênese · colisões de mundos**, escolha o corpo e use **Lançar na vista normal**. O projétil, o impacto, os detritos e as luas aparecem na vista normal, com o laboratório e os controles usuais disponíveis. Use **Acompanhar evolução · +30 dias** para avançar a formação de luas sem abrir outra tela. O passo avança todo o sistema, inclusive calendário, clima e civilizações.

**Relógio das luas.** Na vista normal, a posição dos aglomerados, a órbita da lua e a rotação da superfície acompanham o tempo simulado. Com **Tempo adaptativo** desligado, cada avanço de 30 dias mostra o resultado imediatamente. A lua pode ter períodos diferentes para girar sobre o eixo e dar uma volta no planeta. Em velocidades altas, várias voltas podem acontecer entre dois quadros.

Com **Tempo adaptativo** ligado, **Acompanhar evolução · +30 dias** pode reproduzir os encontros do intervalo em câmera lenta. A poeira se dilui quando a corrente se alarga. As rochas se comprimem no contato, a junção aquece e parte do material sai em leques. O calendário já mostra o resultado do avanço. Para voltar à posição atual, desmarque **Tempo adaptativo**. O avanço comum do laboratório e a preferência por movimento reduzido mostram diretamente o resultado. A animação preserva a massa e as órbitas salvas.

[Prévia do disco e da primeira fusão](../images/disco-fusao-lunar.mp4) · Lua contra a Terra a 12 km/s e 25°. A captura em Canvas 2D isola os detritos e amplia o primeiro encontro. No jogo, o controle da câmera continua com o jogador. Para verificar a continuidade do avanço, o instante do contato e a conservação de volume durante a fusão, execute `node tests/debris-visuals.cjs`.

Durante a fusão, ainda é possível reconhecer a superfície do mundo lançado. Ela se achata na direção do choque e, nos encontros oblíquos, desliza ao longo do alvo. Uma faixa incandescente acompanha a junção das superfícies enquanto o vapor se expande. O próprio globo oculta o material que mergulha nele. Essa transição dura alguns segundos de apresentação e preserva a iluminação integral dos mundos. [Comparar os mesmos instantes de Marte contra a Terra, antes e depois](../images/colisao-marte-terra.png).

No primeiro contato, um mundo terraformado mostra o mar, o gelo e a vegetação que tinha antes da colisão, inclusive quando é o corpo lançado. No planeta atingido, a evaporação e a perda de vegetação aparecem à medida que a frente de choque atravessa a superfície. [Ver Marte terraformado como alvo e como projétil](../images/marte-terraformado-contato.webp).

Quando o choque ejeta material sólido, alguns blocos atravessam as aberturas entre as dobras da pluma. A crosta mineral e os veios incandescentes permitem seguir o giro de cada bloco até que o vapor mais denso volte a encobri-lo. Entre dois gigantes gasosos, a pluma conserva a aparência atmosférica. [Blocos e vapor perto de 2,50 s de apresentação](../images/pluma-filamentos.webp).

Nas colisões entre mundos, a base do vapor permanece junto ao contato. No choque frontal, a pluma se abre em leque. Quando um impacto oblíquo lança material sólido, a emissão contínua de poeira desenha um braço. A ponta avança enquanto a base ainda recebe material. A parte ligada ao planeta se curva, a poeira em fuga se afasta e aparecem intervalos entre os fragmentos à medida que o vapor se dispersa. O braço segue as trajetórias dos detritos daquele encontro. [Marte contra a Terra a 12 km/s e 25°, do contato à dispersão](../images/pluma-braco.webp) · [Lançamento frontal nas mesmas câmeras, aos 1, 3, 6 e 9 s](../images/pluma-frontal.webp).

A agregação é uma aproximação de jogo com conservação de massa, não uma simulação hidrodinâmica. Salvar e reabrir conserva o resultado físico, os detritos e seus prazos. Planetas, luas e anéis permanecem inteiramente iluminados, **sem sombras**.

#### Da pluma à órbita

O clarão nasce na junção das superfícies. A frente de choque se propaga sobre o globo enquanto o vapor emissivo se expande, com filamentos mais quentes na base e turbulência na borda. A direção tangencial do encontro curva a ejeção. O renderizador adapta a quantidade de amostras à qualidade gráfica. A estrela pode mudar de direção ou desaparecer e os mundos continuam inteiramente iluminados, sem sombras.

O modelo distribui as velocidades de lançamento até 1,35 vez a velocidade relativa no impacto. A massa ejetada é limitada para que a energia cinética dessa distribuição consuma no máximo 82% da energia relativa disponível. É uma aproximação de jogo. A velocidade de escape e a componente lateral separam o material em retorno, órbita e fuga.

Os pacotes ligados partem do contato com a velocidade de lançamento. A expansão separa o movimento radial, a rotação e a altura acima do plano. O vapor interno se mantém temporariamente acima da superfície por uma aproximação da pressão, perde sustentação e volta em chuva de magma. O raio de reentrada acompanha o crescimento do planeta. As gotas desenhadas representam a massa desses pacotes e não acrescentam massa extra.

Os núcleos externos podem se unir quando as órbitas se aproximam e a velocidade relativa permite a captura. O motor verifica o limite de Roche após cada fusão e devolve o material instável ao planeta. A câmera acompanha os resultados desse cálculo. Os testes de trajetória, energia e chuva estão em `node tests/ejecta-flow.cjs`. Use `node tests/genesis.cjs` para verificar as duas sequências, a pausa e a persistência.

Nos impactos com o reservatório profundo, uma frente parte do contato e transforma gradualmente a superfície em material fundido. Eventos antigos sem esse reservatório conservam a transição térmica de dez segundos. O dano, a massa e a temperatura física são aplicados no contato; essa transição visual não adia as consequências da simulação. Faixas translúcidas de poeira conectam os fragmentos, o material quente deixa rastros e os núcleos em fusão emitem um pulso curto com uma frente de poeira no plano orbital.

Na **Câmera de cinema**, a borda da pluma se enrola enquanto o vapor sobe. Ao escolher **Assistir à formação das luas**, a câmera acompanha um núcleo de perto. Dois braços de poeira giram ao redor dele e os grãos espiralam para dentro. A rotação é uma representação visual da acreção. O motor continua responsável pela massa, pelas órbitas e pelos encontros.

A câmera acompanha cada par até a fusão, mesmo quando um salto de tempo reúne vários encontros. O clarão e as gotas de rocha fundida partem do contato. Quando todo o material retorna ao planeta, a apresentação termina com **Sem lua em órbita**. Na formação de uma lua, a câmera passa quatro segundos enquadrando o planeta e o novo satélite com o calendário parado. Em seguida a simulação pausa automaticamente. Arrastar ativa a **Câmera livre**. É possível pausar durante as fusões. Planetas, luas e anéis permanecem integralmente iluminados, sem sombras.

[Prévia do redemoinho e da fusão em dois closes](../images/redemoinho-fusao.mp4) · Marte contra a Terra a 12 km/s e 25°. A captura isola os detritos em Canvas 2D. Nesse exemplo os aglomerados retornam ao planeta. Para acompanhar a formação de uma lua até o fim, lance a Lua contra a Terra com a mesma velocidade e o mesmo ângulo.

As prévias de [contato](../images/genese-contato.png), [ruptura](../images/genese-ruptura.png), [expansão](../images/genese-expansao.png) e [fusão](../images/genese-fusao.png) são capturas do renderizador real. A verificação de GPU compara o primeiro quadro com e sem a emissão na junção, testa a ocultação do jato atrás dos mundos e verifica a pausa, a recuperação da forma e a dissipação do vapor. Para testar o close e o retorno à cena no Chrome, execute `node tools/preview-genesis.cjs docs/images Lua --replay` com depuração local na porta 9223.

#### Colisões e nascimento de luas · acabamento visual

O planeta remanescente recupera sua **forma esférica** após uma breve deformação. A bacia de impacto tem estratos minerais, placas de basalto e canais de magma sobre a superfície contínua. O resfriamento deixa uma cicatriz mineral detalhada, sem recorte permanente. A ejeção usa um leque de vapor com filamentos e densidade irregular. Materiais, planetas, luas e anéis continuam inteiramente iluminados, **sem sombras**, independentemente da estrela.

O disco combina faixas de poeira translúcida, grãos finos e rochas maiores esparsas. Espirais de material alimentam os núcleos; cada fusão solta uma nuvem irregular. A câmera aproxima os aglomerados para mostrar a acreção. O plano final mostra o satélite do catálogo com a temperatura do laboratório e a posição da órbita salva. Durante o modo cinema, o movimento dos aglomerados acompanha a apresentação. Ao voltar ao laboratório, a lua acompanha o relógio do cenário. Colisões sucessivas conservam a identidade das luas de cada impacto, inclusive ao salvar e reabrir.

As texturas de poeira são pequenas e reutilizadas; a quantidade de amostras se adapta à qualidade gráfica. Pausar congela a sequência, e movimento reduzido omite os rastros e pulsos transitórios. A formação continua sendo uma aproximação prescrita de jogo, com conservação de massa, não uma simulação hidrodinâmica.

Verificação: `node tests/run.cjs`, `ORBITA_CONTACT_ONLY=1 bash tests/gpu-render.sh`, `ORBITA_FRACTURE_ONLY=1 bash tests/gpu-render.sh` e `ORBITA_FRAGMENT_ONLY=1 bash tests/gpu-render.sh`. As [prévias de Gênese](../images/genese.html) podem ser regeneradas com `node tools/preview-genesis.cjs`, usando Chrome local com depuração na porta 9223; o script percorre contato, acreção, pausa, conclusão e tela pequena no arquivo standalone.

### Impactos com fluxo e acomodação

A compressão do planeta agora tem uma única recuperação amortecida, sem oscilações repetidas. Sua intensidade considera a energia do impacto em relação à ligação gravitacional e o tamanho do projétil; o ritmo usa uma escala derivada de raio e gravidade, comprimida para a apresentação. O remanescente conserva o volume visual e termina esférico. Isso continua sendo uma aproximação visual, não uma solução hidrodinâmica.

A bacia quente aparece a partir do contato. Canais de material fundido se espalham e giram pela superfície, enquanto uma frente de aquecimento percorre o globo. O movimento desacelera e converge exatamente para a cicatriz persistente, sem trocar de textura no final. Fragmentos em trajetórias de retorno produzem pequenos clarões ao atingir a superfície; esses clarões são visuais e não adicionam massa ou dano.

A pausa de Gênese congela a sequência; movimento reduzido desativa fluxo, deformação e clarões de retorno. As superfícies continuam inteiramente iluminadas, sem sombras. Os testes gráficos de contato verificam o fluxo com geometria fixa, repetição idêntica na pausa e acomodação exata sobre o material final. [Fluxo do material fundido](../images/fluxo-impacto.svg) · [sequência de recomposição](../images/fratura-planetaria.svg) · [capturas de Gênese](../images/genese.html).


### Oceano de magma e resfriamento após grandes impactos

A incandescência começa no contato e se espalha pela superfície em aproximadamente nove segundos de apresentação. Quando há energia suficiente, a rocha fundida substitui oceanos e continentes por um oceano de magma com regiões alaranjadas, canais mais quentes e textura em movimento. Ao esfriar, aparecem ilhas de crosta mineral entre o magma e, depois, fissuras residuais. A superfície refundida permanece registrada. As superfícies seguem inteiramente iluminadas, sem sombras, em todas as vistas do renderizador compartilhado.

A câmera de Gênese mantém a escala do globo durante o contato e o aquecimento. Ela só abre o enquadramento quando se inicia **Assistir à formação das luas**. O resfriamento não altera massa ou raio; a fusão dos corpos e a ejeção continuam sendo as únicas mudanças de tamanho desse experimento.

O modelo educativo destina 10% da energia dissipada à camada aquecida. A profundidade cresce com o impacto, até o limite de 70% da massa do remanescente. O retorno de detritos aquece a superfície com uma parcela da energia de reentrada, limitada a 2% da energia do choque no conjunto, sem duplicar massa, água ou danos. São usados calor específico de 1.200 J/(kg·K), calor latente de 400 kJ/kg e intervalo de fusão de 1.400–2.000 K. A entalpia relaxa para o equilíbrio em uma escala fixa estimada com a capacidade térmica e perdas de referência entre 280 e 30.000 W/m², conforme água e atmosfera no momento do choque. O modelo simplifica a composição mineral, a pressão interna, a convecção, a vaporização de silicatos e o escape atmosférico. Gigantes gasosos mantêm seu modelo atmosférico separado.

O magma esfria com o **tempo simulado**. No exemplo Lua → Terra a 12 km/s e 25°, a temperatura chega a cerca de 2.788 K no choque e 2.877 K com o retorno de detritos nos primeiros dias. A escala térmica é de cerca de 128 mil anos. A incandescência persiste durante a formação das luas. O cenário salvo conserva o reservatório térmico, a crosta refundida e os retornos já ocorridos.

A motivação física vem de estudos de [fusão por grandes impactos (Tonks e Melosh, 1993)](https://ntrs.nasa.gov/citations/19930049222) e de [resfriamento de oceanos de magma com atmosfera (Lebrun et al., 2013)](https://agupubs.onlinelibrary.wiley.com/doi/10.1002/jgre.20068). A quantidade fundida depende da energia, tamanho e condições do alvo; uma atmosfera de vapor pode prolongar o estado fundido por cerca de um milhão de anos nos cenários desse segundo estudo.

[Prévia real: aquecimento, magma e nova crosta](../images/oceano-magma.svg). Verificação: `node tests/magma.cjs`, `node tests/run.cjs` e `ORBITA_MAGMA_ONLY=1 bash tests/gpu-render.sh /tmp/orbita-magma`.

## Evolução gráfica dos planetas

Execute `python3 tools/planet-evolution.py` na raiz do projeto. O campo `iterations` em `tools/planet-evolution.config.json` define a quantidade de rodadas, inicialmente três. O comando usa Node.js, Python 3 com Pillow, EGL/GLES, a fonte DejaVu Sans e uma CLI Codex autenticada.

O ciclo captura uma baseline dos oito planetas solares, dos exoplanetas rochoso e gasoso, de J1407b e do planeta personalizado. Cada rodada abre três sessões independentes do Codex para a crítica por corpo, a edição do renderer e a comparação visual. O jogo mantém planetas e anéis inteiramente iluminados. A câmera, o tempo e os exemplares da galeria permanecem fixos nas comparações.

Cada execução grava suas imagens, pareceres, cópias do renderer, resultados dos testes e relatório em um novo diretório de `artifacts/evolucao/`, ignorado pelo Git. O orquestrador reconstrói o HTML offline, executa os testes de renderização e das vistas do jogo e preserva a versão escolhida pelo crítico. Uma aprovação visual permite que a próxima rodada refine essa versão até atingir a contagem configurada.

[Compare a imagem inicial com o resultado da terceira rodada](../images/evolucao-planetas.png).

Se uma candidata falhar durante a compilação ou nos testes, a última versão validada volta ao jogo. A cópia da candidata fica na pasta da rodada para diagnóstico. Depois de corrigi-la, `python3 tools/planet-evolution.py --retry-candidate --output CAMINHO_DA_EXECUCAO` retoma a validação dessa rodada.


### Atlas de nuvens terrestres

A Terra usa um atlas RGB esférico de 2048 × 1024: bancos baixos com clareiras, frentes finitas com núcleos de convecção e cirros translúcidos. O gerador offline determinístico é `node tools/bake-earth-clouds.cjs`; depois execute `node build_offline.cjs`. O mapa geográfico e a máscara de água continuam independentes das nuvens. A cobertura atenua costa e reflexos por profundidade óptica, sem sombras solares. O relógio meteorológico movimenta as máscaras sem mover continentes; comparações mantêm o tempo meteorológico fixo. A paralaxe de 2, 7 e 11 km aparece gradualmente no zoom próximo em qualidade alta.

Quando o WebGL está indisponível, o renderizador da Terra também consegue projetar o globo em Canvas 2D. Ele reutiliza o mesmo atlas, filtra as texturas na emenda de longitude e suaviza o contorno do planeta em um buffer de até 384 pixels. A superfície segue iluminada por inteiro. Essa alternativa é limitada à Terra e a alguns efeitos, sem reproduzir todos os materiais e impactos do shader. A meta de aumento máximo de 10% no p95 ainda exige medição em dispositivo gráfico real.

Verificação adicional: `node tests/earth-clouds.cjs` cobre canais independentes, atlas preto, convecção densa e atmosfera zero no Canvas. [Prévia renderizada da Terra](../images/observatorio-terra.webp) · [Atlas de nuvens](../../static/assets/earth-clouds.png).
