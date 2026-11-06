# Órbita · Standalone

Jogo de simulação orbital, terraformação e civilizações em português, feito em HTML, CSS e JavaScript. Todo o programa roda no navegador, sem servidor, instalação de pacotes ou conexão com a internet.

## Preferência permanente para futuras IAs

Mesmo em experimentos com autonomia para melhorar o jogo, **não adicionar sombras aos planetas ou luas, lado noturno escurecido, terminador solar ou sombras projetadas entre planetas e anéis**. Manter as superfícies inteiramente visíveis em qualquer orientação. A liberdade para melhorar gráficos não revoga essa preferência; somente um pedido explícito posterior do usuário pode alterá-la. A instrução também está em `AGENTS.md`.

## Abrir

Abra **Abrir Orbita.html** com dois cliques. **WebGL habilitado no navegador é obrigatório**; a versão gráfica simplificada foi removida. Se a renderização estiver indisponível, o jogo mostra uma orientação para ativar a aceleração gráfica. A recuperação automática após perda do contexto permanece disponível, sem apagar o cenário. Esse é o programa completo: estilos, imagens, catálogo e motor de simulação estão embutidos. Você pode copiar somente esse arquivo para outro computador.

O jogo abre na **Galáxia**, com o Sol e os dezenove sistemas extrasolares identificados por marcas **◉** clicáveis, também presentes no catálogo. Selecione um destino e use **Explorar**. O mesmo painel de navegação oferece **← sistema estelar** ao explorar um planeta e **← Galáxia** na visão do sistema.

No Linux, `./run.sh` abre o mesmo arquivo no navegador padrão. Cada aba mantém seu próprio cenário. Use **Salvar** antes de fechar; **Abrir** restaura um cenário JSON pausado.

## Navegação e tempo

- Arraste a cena para girar a câmera; use a roda ou pinça para aproximar.
- Na exploração das luas, a roda, a pinça e **−/+** permitem aproximar o planeta até preencher a tela; seu tamanho passa a acompanhar a projeção física durante a aproximação.
- Clique em um planeta para explorar suas luas. **← Sistema Solar** retorna à visão geral.
- O programa começa com velocidade máxima de **35 dias/s**. Entrar em um planeta ajusta esse teto para **2 dias/s**; entrar ou voltar à visão do sistema estelar ajusta para **35 dias/s**, tanto no Sistema Solar quanto nos sistemas extrasolares. Essas transições preservam a pausa manual. Abrir/fechar o laboratório preserva o teto manual de velocidade. Inspecionar a superfície congela somente a rotação visual do globo; o tempo físico continua.
- **Tempo adaptativo** começa ligado: aproximar desacelera o relógio compartilhado conforme o tamanho do globo e o movimento aparente das luas/planetas. Um globo em detalhe leva pelo menos um minuto real para completar uma rotação; órbitas bem enquadradas têm limites de movimento para facilitar a observação. A frenagem antecipa a chegada do zoom, e a velocidade se recupera gradualmente ao afastar. Vale para roda, pinça, botões, acompanhamento e navegação, inclusive em sistemas extrasolares. **Velocidade máxima** continua sendo o teto manual; **Efetiva** mostra dias, horas ou minutos simulados por segundo real. Desmarque **Tempo adaptativo** para usar diretamente o teto. A pausa manual é preservada. O laboratório, o observatório e a galáxia usam a velocidade manual; passos e saltos explícitos de tempo mantêm suas durações. A adaptação é uma preferência da sessão, não altera os períodos físicos nem cria relógios separados para as luas.
- A rotação **visual** do globo fica parada no laboratório. Arraste para levar a superfície na direção da mão; roda, pinça e botões **−/+** aproximam de 1× a 12×. **Reenquadrar**, duplo clique ou `Home` restauram a vista. Com o globo em foco, use setas (com `Shift` para movimentos menores) e `+`/`−`. O movimento tem desaceleração curta, desativada ao mirar e com movimento reduzido. Meteoro, gravidade e tempo físico continuam evoluindo. Na cena principal, a rotação também fica parada durante a aproximação e a animação do impacto; depois retoma.
- **Espaço** pausa/retoma fora dos diálogos; `H` retorna à visão geral. O laboratório tem seus próprios controles de pausa e avanço de 30 dias.
- O calendário começa na data de abertura, às 00h no calendário UTC aproximado. As posições orbitais iniciais são aproximações de J2000, não efemérides atuais. O JSON conserva a data inicial.

## Criar e substituir corpos

**Adicionar corpo** oferece planetas, luas, cometas, asteroides, estrelas de nêutrons, buracos negros, pulsares e magnetares. Configure massa, raio, cor e órbita ou posição/velocidade. Os novos tipos usam a mesma gravidade newtoniana; discos, halos e feixes são ilustrativos.

Em **Ação**, escolha um planeta para substituir. O novo corpo mantém a posição e a velocidade do anterior. Suas luas permanecem apenas se o novo corpo também for um planeta; o estado ambiental e a civilização anteriores são descartados. Dentro do sistema de um planeta, a criação fica restrita a luas.

O cenário inicial contém 469 corpos, incluindo 455 luas de catálogo e cinco cometas famosos. A busca permite encontrar satélites; **Enquadrar todas** mostra também luas distantes. Remover um planeta remove suas luas. É possível remover o Sol; os corpos restantes mantêm suas velocidades e continuam sujeitos à gravidade mútua. A comparação de órbitas calcula o cenário de referência em um Web Worker local, com alternativa em JavaScript quando ele não está disponível.

## Escolher onde o meteoro cai

1. Abra **Laboratório planetário → Lançar meteoro → Escolher no globo**.
2. O tempo pausa para mirar. Arraste para ver o outro lado e clique na superfície. O espaço e os anéis não são alvos.
3. Ajuste latitude/longitude diretamente se preferir. Norte/leste são positivos; sul/oeste, negativos. **Enquadrar ponto escolhido** traz a mira para a frente.
4. Configure diâmetro, densidade e velocidade, e lance. A seleção termina e a física retoma a 0,1 dia/s para acompanhar o lançamento; ao fechar o laboratório, a velocidade anterior ao lançamento é restaurada. **Concluir seleção** sem lançar restaura a execução anterior, preservando uma pausa manual.

A rotação visual fica congelada para a mira, o rastro, a explosão e a cratera permanecerem visíveis. Isso não paralisa a trajetória nem altera o período de rotação usado pelo cálculo físico do alvo. O lançamento compensa a rotação prevista até a chegada usando uma estimativa gravitacional do tempo de voo. Luas preservam o período usado pelo globo ao sair do catálogo para a física dinâmica, inclusive depois de salvar/carregar. O lançamento contra uma lua começa perto dela, usando 20% do raio de Hill como referência e uma distância mínima de 1,5 vez o raio de contato; partir sempre a 200.000 km deixava o projétil à mercê do planeta. Perturbações podem desviar o contato. Nos testes incluídos, cinco alvos na Terra, Marte, Júpiter e Urano tiveram erro inferior a 0,1° com projéteis de 10 km a 20 km/s. Outros seis casos — Io, Europa, Titan, Triton, Phobos e Lua — tiveram erro máximo de 0,000477° com projéteis de 1 km (0,1 km em Phobos) a 20 km/s. Esses resultados não garantem a mesma precisão em qualquer cenário.

O relatório guarda as coordenadas planejadas; o evento e a cratera usam o contato real. Ele conserva amostras de antes e imediatamente depois, com diferenças de temperatura, pressão, população, biosfera, tecnologia e habitabilidade. O estado atual aparece separado quando o tempo avança, sem reescrever o resultado imediato. Registros antigos conservam apenas as informações que já possuíam. A trajetória de um meteoro em voo acompanha o JSON salvo.

A câmera de impacto em close, ativada por padrão, acompanha a aproximação em câmera lenta, o contato, a escavação, a subida da pluma e a queda do material. Ela se afasta conforme a pluma cresce; **Voltar ao globo** desliga o close. A rotação visual permanece congelada. O enquadramento não altera a órbita nem o dano do impacto.

Com **Câmera de impacto em close** marcada, cada novo meteoro rearma o enquadramento para sua própria colisão. Arrastar, reenquadrar ou usar **Voltar ao globo** interrompe somente o close atual. Desmarcar a caixa desativa os próximos closes até marcá-la novamente. Lançamentos sucessivos continuam acrescentando crateras nos terrenos sólidos compatíveis; as crateras anteriores são preservadas. Os testes cobrem seis lançamentos seguidos em Marte e seis na Lua, além dos pixels de três crateras sucessivas em Marte.

A pluma é um volume procedural calculado no WebGL por amostras ao longo dos raios de visão, com iluminação, absorção e ocultação pelo planeta. Fragmentos seguem arcos balísticos em coordenadas 3D, retornam ao solo e ficam escondidos quando passam atrás da esfera. Solo rochoso recebe poeira, material ejetado e cratera com borda e contraste de relevo; oceanos recebem vapor e ondas, sem uma mancha de lava permanente sobre a água; gigantes recebem plumas atmosféricas. Em mundos sem atmosfera ou com pressão seca inferior a 0,02 bar, o efeito usa ejeção e expansão de vapor mais dispersas, sem a mesma nuvem convectiva. A distinção oceano/continente na Terra usa a mesma imagem geográfica do globo. A onda de choque transporta a camada de nuvens sobre a esfera, comprime a frente e abre uma clareira temporária em sua passagem; não desloca o terreno. O efeito é amortecido antes de terminar e não é aplicado em mundos sem atmosfera. A deformação das nuvens é visual, sem alterar o balanço climático. Os visuais são estilizados, não uma simulação hidrodinâmica.

Rastro incandescente, clarão, pluma, fragmentos e onda de choque aparecem também no laboratório. Os efeitos acompanham o globo congelado e são ocultados no lado oposto. A animação transitória dura de 10 a 28 segundos reais, conforme a energia do impacto e não reaparece ao carregar/desfazer. Até oito crateras recentes são desenhadas juntas, com borda, material ejetado e brilho de resfriamento. Gigantes recebem efeitos atmosféricos sem crateras sólidas. A preferência de movimento reduzido é respeitada. Tamanho, brilho e duração acompanham a energia e a proporção do impacto no planeta. O brilho da cratera esfria tanto com o tempo físico quanto ao avançar os anos de jogo. Esses efeitos visuais não acrescentam dano à física do jogo.

## Ambiente e terraformação

Nos mundos rochosos e gelados, o laboratório permite adicionar água, ajustar pressão, efeito estufa e albedo e lançar meteoros. Água acrescenta massa e calor sensível, com limite de 1% da massa inicial. Na Terra, a inundação visual considera os oceanos originais e avança sobre a fração continental restante; cobertura líquida de 100% encobre todos os continentes. O relevo de inundação é ilustrativo, sem altimetria real. A iluminação permanece integral e sem sombras. Os estados de gelo/líquido/vapor, temperatura e pressão alimentam o jogo. Dez por cento da energia de impacto aquece a camada térmica global. A estimativa de cratera é de ordem de grandeza; impactos globais podem ficar fora dela.

Júpiter, Saturno, Urano e Netuno usam atmosferas próprias. Explore camadas de **1 a 100 bar**, com temperatura, densidade e escala de altura. Ajuste fluxo interno, albedo e profundidade óptica; o gráfico e o equilíbrio referem-se a 1 bar. A consulta de pressão não comprime o planeta. Não há deposição de água superficial nem crateras sólidas nesses mundos.

O modelo gigante é uma atmosfera cinza educativa: `T₁⁴ = 2,725⁴ + (0,5 + 0,75τ) × [Fsolar(1 − A)/4 + Finterno]/σ`. Na camada consultada, `T(P) = T₁ × (P/1 bar)^(2/7)`. Densidade e escala de altura usam gás ideal H₂/He e gravidade constante. Os perfis são aproximados; fluxo interno e retenção térmica são parâmetros do modelo, não uma previsão do interior ou do clima. Urano e Netuno usam perfis de gigantes de gelo. Planetas personalizados com raio ≥ 15.000 km, massa ≥ 10 Terras e densidade de 100 a 3.000 kg/m³ recebem um perfil gigante genérico.

## Vida, população e tecnologia

O painel apresenta **chance de vida**, **habitabilidade**, biosfera, evolução natural, população, capacidade de suporte e tecnologia. São regras determinísticas de jogo, não probabilidades científicas.

A Terra começa com 8 bilhões de habitantes, biosfera complexa e tecnologia espacial (4/6). Outros mundos começam vazios. A chance de vida combina água líquida, temperatura, pressão e gravidade. Os fatores têm faixas ideais próximas da Terra: 12 a 18 °C, pressão entre 1/1,1 e 1,1 bar e gravidade entre 8,81 e 10,81 m/s². A habitabilidade também considera oxigênio, calculado pela pressão parcial: de 0,19 a 0,23 bar (19 a 23% numa atmosfera seca de 1 bar). O painel sugere o que melhorar.

Com chance de vida acima de 45%, a biosfera e a evolução acumulam progresso até surgir uma civilização. Populações crescem até a capacidade do mundo quando há suporte, e declinam em ambientes hostis. Tecnologia progride da fase pré-industrial à interestelar e pode regredir durante crises. A pontuação exibida nunca ultrapassa o estágio atual por arredondamento: 6/6 exige alcançar o limiar interestelar. Impactos causam perdas de habitantes e biosfera, além do aquecimento, e podem reduzir a tecnologia. A gravidade e o aquecimento preservam o modelo físico; a gravidade do desastre para a civilização é uma regra de jogo baseada na energia por área do mundo, `d = 1 − exp(−E/(área × 2 × 10¹⁰ J/m²))`. A população perde essa fração, preservando um piso de sobrevivência de uma parte por milhão; a biosfera complexa perde 97% de `d`. O conhecimento recua até um nível, sem ser apagado na mesma proporção das cidades. Microrganismos têm resistência própria, com sobrevivência imediata `exp(−E/(área × 3 × 10¹² J/m²))`, e podem persistir após o colapso da vida complexa. A recuperação depende das condições posteriores. Esses coeficientes são de balanceamento, não estimativas de vítimas reais.

Cada impacto também deixa pressão ecológica e danos de infraestrutura. A primeira limita recursos e desacelera a regeneração da biosfera; os segundos reduzem a capacidade de suporte e a pesquisa. Condições ambientais favoráveis permitem recuperação ecológica gradual. A reconstrução depende de sobreviventes, suporte e tecnologia; não acontece automaticamente em uma colônia extinta. A habitabilidade física pode voltar a 100% enquanto essas sequelas continuam.

**Enviar colônia** adiciona habitantes com tecnologia escolhida. Habitats fechados e cidades flutuantes podem sustentar populações em mundos hostis e gigantes, sem criar uma biosfera natural neles. A infraestrutura vai de 0 a 100% como um índice de suporte artificial; não é área literal de cobertura. Habitats não repovoam sozinhos uma colônia extinta. O sandbox não cobra custos de construção ou transporte.

**O tempo agora é único: 1 ano = 365,25 dias.** **Avançar todo o sistema** avança 100, 1.000 ou 10.000 anos no calendário e em todos os mundos, incluindo clima, vida, população, tecnologia e órbitas. A data e a hora ficam visíveis dentro do laboratório e acompanham a data da visão geral. Um impacto pode esfriar e a chance voltar a 100%, mas tecnologia máxima não torna um equilíbrio hostil habitável automaticamente.

Os gráficos guardam amostras espaçadas em vez de uma por atualização de tela. O avanço longo registra pontos intermediários, e o gráfico de temperatura usa os mesmos anos decorridos do calendário. Arquivos antigos sem esse marcador continuam legíveis.

**Desfazer** restaura o cenário inteiro anterior ao experimento, incluindo velocidade e estado de pausa. A pausa temporária usada para mirar não fica presa depois de desfazer o lançamento. Civilizações e seus históricos acompanham os cenários JSON; o histórico de desfazer é apenas da sessão. Arquivos antigos sem civilização recebem o estado inicial ao abrir/evoluir o laboratório. Os arquivos existentes continuam compatíveis.

## Física e limites

O motor JavaScript usa Velocity Verlet com passos adaptativos de no máximo 0,25 dia. Unidades internas: UA, dia e massa solar. Corpos dinâmicos interagem gravitacionalmente; luas de catálogo seguem órbitas keplerianas aproximadas sem perturbações e não colidem. Luas criadas pelo usuário entram na física dinâmica.

Colisões usam contato dos raios físicos e fusão inelástica, conservando massa e momento. Os tamanhos ampliados na tela não definem o contato. O indicador `ΔE/E` acompanha a energia dos corpos dinâmicos desde a última edição/fusão. Não há relatividade, magnetismo, fragmentação material, arrasto atmosférico, química, clima 3D ou simulação do interior dos planetas.

O limite é de 60 corpos dinâmicos, 1.000 corpos totais e cenários JSON de até 10 MB. Em encontros extremos, o motor limita o trabalho por atualização, e o tempo pode avançar menos que o solicitado. A simulação não tenta recuperar períodos em que a página esteve inativa. O ambiente evolui até o instante do contato, recebe o impacto e depois evolui pelo intervalo restante; relatórios e recuperação não contabilizam o período anterior ao impacto como se já fosse posterior a ele.

O laboratório ocupa a tela inteira, com botão para voltar à simulação, globo amplo e experimentos na lateral. Em telas pequenas, o conteúdo se organiza em uma coluna. Indicadores incluem explicações em linguagem simples; planetas, luas e anéis continuam inteiramente iluminados, sem sombras. Entrada no sistema de um planeta, close do impacto e retorno à visão geral usam transições suaves; a preferência de movimento reduzido é respeitada.

A renderização ajusta automaticamente a resolução das vistas de superfície e a amostragem dos efeitos volumétricos conforme o custo observado e recupera a qualidade quando há folga. O buffer WebGL é reutilizado entre corpos de tamanhos diferentes, evitando realocações a cada lua. Após perda e restauração do contexto WebGL, os recursos gráficos são reconstruídos sem apagar o cenário ou repetir explosões. Essa adaptação não altera trajetória, energia ou consequências. O detalhe geológico usa mapas locais de albedo, preparados uma vez e reutilizados durante o arraste. Os efeitos de clima, civilização e impacto continuam dinâmicos. No laboratório, a resolução acompanha a densidade de pixels da tela; a cena ao fundo deixa de ser redesenhada enquanto a observação está aberta, mantendo a física ativa.

## Estrelas e oceanos

O Sol e as outras estrelas têm granulação animada, manchas de atividade, coroa com filamentos e arcos de plasma. As cores acompanham a estrela selecionada. A animação é ilustrativa, segue o relógio visual e para com a preferência de movimento reduzido; não muda a física. O detalhe fino diminui ao afastar para evitar cintilação. A coroa desaparece suavemente antes do limite da imagem.

Na Terra, tons turquesa destacam águas rasas junto às costas e uma textura suave dá detalhe aos oceanos no close. As costas seguem a máscara geográfica existente; as profundidades são ilustrativas. O acabamento não substitui as cores de inundação, gelo, vapor ou poeira de impactos. Planetas, luas e anéis continuam totalmente iluminados, sem sombras.

[Prévia das estrelas e da Terra](docs/estrelas-ativas.svg), capturada pelo renderizador WebGL.

## Acabamento gráfico

Os anéis de Saturno têm zonas de gelo e poeira com cores e transparências distintas, divisão de Cassini e uma divisão fina externa. A filtragem acompanha o tamanho projetado dos detalhes para reduzir serrilhado em ângulos rasantes. As atmosferas usam um halo em duas camadas e um brilho suave na borda, sem escurecer as superfícies. Retirar a atmosfera remove o halo. O fundo dos sistemas, do observatório e do laboratório tem estrelas de cores e tamanhos variados, com halos discretos nas mais brilhantes e desenho agrupado para reduzir chamadas de pintura.

Confira as [capturas atuais dos globos](docs/globos-atualizados.svg). Planetas, luas e anéis continuam inteiramente iluminados, sem sombras.

## Alterar o programa

O HTML já está pronto para usar. **Node.js só é necessário para reconstruir e testar os fontes**, sem instalar pacotes:

```bash
node build_offline.cjs
node tests/run.cjs
```

O primeiro comando embute os arquivos de `static/` em **Abrir Orbita.html**. O segundo reconstrói e executa as 30 suítes JavaScript, incluindo colisões, mira, rotação visual, jogo, persistência, comparação e interface com DOM/WebGL simulados. A interface também pode ser aberta por `static/index.html`; o motor continua local mesmo se esses arquivos forem hospedados por HTTP.

- `static/local-engine.js`: integração, criação/remoção e cenários.
- `static/lab.js`: ambiente, alvos de meteoro e regras de civilizações.
- `static/planet-renderer.js`: globos WebGL, efeitos e bloqueio de rotação visual.
- `static/lab-ui.js` e `static/app.js`: laboratório e navegação.
- `initial-state.json`: semente orbital usada na reconstrução; `static/initial-state.js` é gerado a partir dela.
- `lab_profiles.json` e `comet_catalog.json`: presets usados na reconstrução.
- `moon_catalog.json`: catálogo e proveniência dos dados lunares usados na semente.
- `static/assets/earth-geography.png`: geografia local, embutida pelo montador em `planet-assets.js`.
- `static/assets/surfaces/`: 19 mapas de albedo de 2048 × 1024, gerados pelo shader e embutidos no mesmo HTML; o manifesto registra sua origem procedural.

Ao mudar os materiais de base no shader, execute `bash tools/bake-surfaces.sh` antes de reconstruir. Essa etapa opcional de autoria usa Node, Python 3 e EGL/GLES do sistema, sem pacotes adicionais. As texturas prontas já acompanham o projeto; abrir, reconstruir e testar normalmente não exige ferramentas gráficas. `node tests/surface-maps.cjs` verifica se os mapas correspondem ao shader.

## Dados e referências

O catálogo incluído é o conjunto já presente no projeto, com 455 luas: 1 da Terra, 2 de Marte, 115 de Júpiter, 292 de Saturno, 29 de Urano e 16 de Netuno. Não representa uma contagem atualizada de descobertas. Fontes e designações são preservadas em `moon_catalog.json`.

Referências dos dados: [elementos planetários JPL](https://ssd.jpl.nasa.gov/planets/approx_pos.html), [elementos orbitais de satélites JPL](https://ssd.jpl.nasa.gov/sats/elem/), [parâmetros físicos JPL](https://ssd.jpl.nasa.gov/sats/phys_par/) e [fichas planetárias NASA/NSSDC](https://nssdc.gsfc.nasa.gov/planetary/factsheet/). A Terra usa geografia [Natural Earth, de domínio público](https://www.naturalearthdata.com/about/terms-of-use/). Cores, nuvens, crateras, anéis e superfícies dos outros mundos são ilustrações procedurais, não fotografias.

A Terra tem transições suaves de biomas e nuvens mais esparsas, com bordas suaves e filamentos irregulares, preservando a máscara geográfica. A Lua usa bacias de basalto ilustrativas e crateras em várias escalas, com bordas minerais e depósitos radiais. Júpiter tem faixas de larguras variadas e tempestades; o enquadramento inicial do laboratório mostra a mancha avermelhada. Saturno abre com os anéis mais visíveis. Mercúrio tem material próprio, sem repetir os mares lunares. Io, Europa, Ganymede, Callisto, Titan, Enceladus, Tethys, Dione, Rhea, Iapetus e Triton usam materiais distintos; as demais luas recebem terrenos determinísticos por nome. Planetas, luas e anéis permanecem iluminados por inteiro, sem lado escuro solar nem sombras projetadas, por preferência explícita do usuário. Urano e Netuno usam paletas próximas das reconstruções em luz visível da [Universidade de Oxford](https://www.ox.ac.uk/news/2024-01-05-new-images-reveal-what-neptune-and-uranus-really-look-0). Os padrões de superfície continuam ilustrativos, sem representar feições cartográficas reais das luas.

Titan começa em novos cenários com aproximadamente 94 K e 1,5 bar, conforme a [ficha ESA/Cassini–Huygens](https://www.esa.int/Science_Exploration/Space_Science/Cassini-Huygens/Facts_about_Titan/%28language%29/eng-GB). Albedo e retenção térmica são parâmetros educativos aproximados. Lagos de metano, química do nitrogênio e água subterrânea não são simulados. Reduzir a atmosfera de Titan ou Vênus no laboratório também reduz seu véu visual. Cenários salvos conservam o ambiente que já tinham.

Há uma [prévia e registro da revisão visual](docs/revisao-visual.md). Para verificar compilação GLSL, textura e pixels reais em Linux com EGL/GLES e Python 3 do sistema, execute opcionalmente `bash tests/gpu-render.sh /tmp/orbita-renders`. Esse teste usa apenas módulos padrão de Node/Python e bibliotecas gráficas do sistema; não faz parte do programa nem é requisito para abrir o jogo. Os testes normais continuam sendo `node tests/run.cjs`.

O balanceamento distingue recuperação microbiana, ecossistemas complexos e infraestrutura. Vapor reforça o efeito estufa em mundos com água acima de 310 K; o equilíbrio é recalculado durante a evolução. Cobertura oceânica acima de 90% reduz gradualmente os recursos da população (até 65% da parcela natural num mundo totalmente oceânico), preservando a possibilidade de vida marinha. Habitats continuam fornecendo suporte artificial. Indicadores trazem os textos favorável, limitante e crítico junto às cores.

### Consequências visíveis e comparação

Luzes noturnas procedurais acompanham população, tecnologia e infraestrutura. Elas apagam com destruição e voltam com a reconstrução; áreas próximas de crateras recebem apagões ligados aos danos remanescentes. As luzes não são um mapa real de cidades. Em gigantes, elas dependem de habitats. A vegetação perde verde com a degradação da biosfera e reaparece conforme ecossistemas, água líquida e temperatura permitem. Continentes e posições das luzes permanecem fixos no corpo.

Impactos em mundos rochosos com atmosfera injetam poeira: `injeção = (1 − exp(−E/(área × 10⁹ J/m²))) × (1 − exp(−pressão seca/0,05 bar))`. Eventos sucessivos acumulam poeira até o limite de 100%. A carga assenta exponencialmente com tempo típico de 40 dias térmicos (cerca de 0,11 ano do calendário) e reduz o equilíbrio térmico em até 18%. O aquecimento inicial do impacto continua presente: a temperatura responde gradualmente ao equilíbrio reduzido. Aparência e clima usam a mesma carga persistida. Vácuo não retém essa poeira; impactos em gigantes mantêm o modelo atmosférico próprio. Estes tempos e coeficientes são regras fictícias de balanceamento.

O relatório explica suporte de sobrevivência, excesso de população para os recursos, poeira e sequelas ecológicas ou de infraestrutura. A sobrevivência humana depende de oxigênio adequado ou de habitats, mesmo quando há condições para microrganismos.

**Comparar antes e agora**, no resultado do último experimento, mostra dois globos e indicadores. O estado anterior conserva ambiente, biosfera, civilização e crateras sem duplicar o histórico de experimentos. As duas vistas usam a mesma câmera e iluminação atuais para comparar as consequências persistentes, sem reproduzir a explosão nem modificar o cenário. A comparação é salva no JSON. Registros antigos sem imagem continuam mostrando os indicadores disponíveis.

### Avanço global de tempo

A animação normal continua usando N-corpos com passos adaptativos. O botão de anos usa propagação kepleriana das órbitas instantâneas ao redor do corpo dominante, incluindo satélites, trajetórias elípticas e de escape; sem gravidade disponível, o movimento é inercial. O centro de massa segue seu movimento. Esses saltos usam uma aproximação de dois corpos e não calculam perturbações mútuas ou encontros futuros em detalhe durante os séculos saltados. Não são uma previsão N-corpos de milhares de anos. Meteoros locais que já estão em aproximação são processados pelo integrador de colisões antes do salto. A referência de energia é atualizada ao entrar no estado orbital aproximado.

O ambiente recebe amostras intermediárias em todos os mundos compatíveis, usando fluxo estelar médio orbital nos saltos solares para evitar amostrar sempre a mesma estação. A execução acontece num Web Worker embutido, com progresso e sem servidor; há execução local de reserva quando workers não estão disponíveis. Pausa e velocidade são preservadas. O avanço aparece nos relatórios e pode ser desfeito, restaurando a data, as órbitas e todos os mundos. Explosões de séculos atrás não são reproduzidas ao terminar o salto.

Cenários novos e salvos usam `clock_version: 2`. Arquivos antigos preservam seus ambientes, populações e tecnologias, mas suas idades e os marcadores históricos são alinhados ao calendário orbital existente ao carregar; o antigo relógio independente do laboratório deixa de acumular tempo separado.

### Atlas galáctico 3D no estilo do Sistema Solar

A visão **Galáxia** desenha objetos 3D em perspectiva, com esferas luminosas, seleção, nomes, órbitas de referência e painéis no mesmo estilo da visão solar. Arraste para girar, use a roda ou pinça para aproximar, Shift + arraste ou botão direito para deslocar o enquadramento. Dois dedos permitem mover e ampliar. **Visão geral**, **Perto do Sol**, **Vista de cima**, **+** e **−** reenquadram a cena. A câmera galáctica é independente da câmera solar. Selecionar uma estrela abre seus dados; os destinos com a marca **◉ Explorável** permitem entrar no cenário solar ou em dezenove sistemas extrasolares.

A lista contém **120 estrelas de referência HYG v4.1, Proxima Centauri via SIMBAD, quatorze hospedeiras extrasolares via NASA Exoplanet Archive e o Sol (136 objetos)**, incluindo Sirius, Canopus, Arcturus, Rigil Kentaurus, Vega, Rigel, Betelgeuse, Antares, Deneb e Polaris. A busca aceita nomes, constelações e os aliases Alfa/Alpha Centauri A/B. As posições cartesianas heliocêntricas J2000 são arredondadas a 0,01 pc na amostra. O módulo usa a matriz equatorial → galáctica definida pelo Hipparcos e desloca a origem para um centro galáctico ilustrativo, com Sol em (−8200, 0, 17) pc. Distâncias exibidas são normas das coordenadas arredondadas convertidas em anos-luz; magnitudes e classes espectrais vêm da amostra. Em geral ela traz somente o prefixo espectral, não uma classificação completa, massa ou velocidades individuais. Capella e Dubhe têm classificações compostas revisadas, com referências específicas nos registros: [Torres et al. (2009)](https://doi.org/10.1088/0004-637X/700/2/1349) e [SIMBAD/CDS](https://simbad.cds.unistra.fr/simbad/sim-basic?Ident=Dubhe), respectivamente. A cor usa a classe dominante G, preservando as posições HYG. A amostra HYG não traz incertezas. Proxima conserva a paralaxe e seu erro publicados no SIMBAD; estes dados não substituem efemérides atuais.

As estrelas famosas não são espalhadas artificialmente pela Via Láctea: ficam em sua vizinhança real do Sol. No enquadramento galáctico elas podem ser indistinguíveis. **Perto do Sol** ou escolher um nome na lista aproxima a vizinhança, com redução de sobreposição dos rótulos. Componentes binárias com posições arredondadas iguais continuam distinguíveis pela lista, sem inventar separações. Os painéis informam as limitações dos dados.

A estrutura ampla usa **6.500 objetos ilustrativos**, com IDs estáveis e posições 3D separadas dos objetos catalogados. Eles podem ser selecionados e são identificados como ilustrativos. Nenhum recebe dados inventados apresentados como observações. Essa camada desaparece gradualmente em enquadramentos locais. O modelo é uma base de objetos navegáveis para futuras intervenções; criação, remoção e gravidade mútua entre estrelas ainda não foram introduzidas.

**Pausar**, **Velocidade** e saltos de 100, 1.000 e 10.000 anos continuam no calendário compartilhado. A animação é ilustrativamente acelerada (uma volta do Sol a cada 900 dias de jogo); o catálogo acompanha uma rotação comum que preserva suas distâncias relativas, sem afirmar previsão de movimentos reais. A estrutura usa rotação diferencial. Não são efemérides de toda a galáxia. O Sistema Solar e os planetas continuam evoluindo no motor existente. A cena galáctica usa WebGL para as estrelas estruturais e Canvas 2D para os demais elementos.

### Fontes e atribuição do catálogo estelar

- **HYG v4.1**, David Nash / Astronomy Nexus: https://github.com/astronexus/HYG-Database — documentação: https://github.com/astronexus/HYG-Database/blob/main/hyg/README.md
- Amostra compacta de 120 nomes brilhantes: Bryan Curran, *celestial-cartography*, derivada de HYG v4.1: https://raw.githubusercontent.com/bryancurran/celestial-cartography/main/meta.json . A origem e os arredondamentos foram conferidos no script de preparação do projeto. Nenhum código Python foi incluído ou executado aqui.
- Dados HYG adaptados em `star_catalog.json` e `static/star-catalog.js`: **Creative Commons Attribution-ShareAlike 4.0**, https://creativecommons.org/licenses/by-sa/4.0/ . Alterações: seleção de campos, identificadores locais, conversão de eixos e representação visual. A atribuição também consta nos metadados embutidos no HTML.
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

Na **Galáxia**, busque **explorável** para reunir o Sol e os dezenove sistemas extrasolares. A marca **◉ Explorável · N** informa quantos planetas da amostra estão disponíveis. Selecione a estrela e use **Explorar**; clique nos planetas para inspecionar a superfície ou abrir o laboratório. O painel estelar lista os planetas e oferece um link para a fonte.

São **52 planetas em 19 sistemas**: Proxima Centauri (2), Pollux (1), Hamal (1), Algieba (1), Kochab (1), 51 Pegasi (1), 55 Cancri (5), TRAPPIST-1 (7), Kepler-186 (4) HD 209458 (1), TOI-700 (4), LHS 1140 (2) Kepler-10 (3), GJ 1214 (1), GJ 436 (1), HD 189733 (1), HD 219134 (4), Kepler-11 (6) e Kepler-20 (6). Os primeiros cinco já estavam no catálogo; os outros quatorze foram acrescentados com posições de referência do NASA Exoplanet Archive. Não foram atribuídos planetas inventados às estrelas restantes.

Entrar ou retornar à visão de um sistema extrasolar usa teto de **35 dias/s**, preservando o estado de pausa; explorar um de seus planetas usa teto de **2 dias/s**, com desaceleração adaptativa conforme o enquadramento. O motor aplica gravidade, colisões, laboratório e saltos de tempo aos corpos do sistema ativo. Ao mudar de destino, o anterior fica **suspenso**, conservando corpos, calendário e experimentos. Voltar ao Sol recupera o cenário solar anterior. **Salvar** exporta também os sistemas visitados; **Abrir** restaura o conjunto. Reiniciar volta ao cenário solar e limpa os destinos visitados. Arquivos antigos continuam compatíveis.

Massas mínimas de velocidade radial são usadas como massas dinâmicas e identificadas como mínimas no inspetor. Massas ausentes usam densidade terrestre; raios ausentes usam densidade terrestre nos rochosos e um raio de Júpiter nos gigantes. Esses valores aparecem como **estimados**. Os períodos publicados são exibidos como referência; o motor integra as massas e os semieixos adotados, com diferenças por arredondamento e escolhas de solução. Planos e fases iniciais são ilustrativos, sem efemérides. A luminosidade aproximada de cada estrela alimenta o laboratório, inclusive nos saltos de anos.

Aparência, rotação e ambientes são modelos educativos: não são fotografias nem detecções de oceanos, atmosferas ou vida. Não foram criadas luas ou anéis extrasolares. Todos os mundos permanecem **inteiramente iluminados, sem lado noturno ou sombras**, também no laboratório. Proxima c e companheiros candidatos foram excluídos; Kepler-186 f, marcado como controverso no arquivo, também ficou de fora. Pollux conserva uma nota sobre a discussão de atividade estelar. Sistemas binários incluem somente a hospedeira indicada.

Dados, referências e limites da amostra estão em [docs/exoplanetas.md](docs/exoplanetas.md); a [prévia dos materiais dos dez sistemas originais](previews/exoplanetas.svg) usa pixels do renderizador do jogo. A suíte `tests/exoplanets.cjs` verifica órbitas, fluxo estelar, materiais, laboratório, integração e persistência. A suíte de interface percorre os treze destinos e verifica salvar/abrir o conjunto.

### Sentido da rotação ao voltar dos sistemas

A compensação de rotação da câmera atua somente na vizinhança estelar (distância da câmera e zoom pretendido menores que 900 pc). Ao afastar a vista até 2.500 pc, a câmera deixa de acompanhar a estrela e volta suavemente ao centro galáctico, conservando a orientação. Assim, o movimento do Sol não faz mais a galáxia passear pela tela. O retorno de um sistema abre diretamente a visão geral centralizada, como na primeira entrada. A rotação dos braços mantém seu sentido; selecionar novamente uma estrela restaura a estabilização local.

A fase da animação galáctica também é preservada ao trocar de sistema: carregar o calendário local de outro destino não faz a galáxia saltar para trás. O avanço do sistema ativo continua movendo a animação. Salvar/abrir conserva essa fase junto aos sistemas visitados. Testes cobrem os dois lados do disco, transição de zoom, continuidade da câmera, treze destinos com calendários distintos e persistência. As superfícies dos planetas continuam integralmente iluminadas, sem sombras.

A [prévia da galáxia inicial](previews/galaxia-inicial.svg) mostra a entrada sem nomes sobrepostos nem órbitas de referência. Os braços têm luz difusa azul-violeta, estrelas mais delicadas e um núcleo quente. O brilho dos braços reutiliza uma pequena textura em memória, evitando recriar centenas de gradientes a cada quadro. As 6.500 estrelas ilustrativas usam uma camada WebGL própria, com uma única chamada de desenho e sem copiar a imagem inteira de volta para o Canvas. A camada desaparece ao entrar no Sistema Solar. Se o contexto for perdido, o jogo exibe um aviso até a recuperação dos recursos gráficos. Frequências orbitais e parâmetros fixos são reutilizados, e a projeção calcula a orientação da câmera uma vez por quadro. O brilho usa menos amostras sobrepostas, preservando o disco luminoso. Os painéis galácticos usam fundo próprio sem refazer o desfoque do campo estelar, e o marcador do Sol se move por transformação visual. Nenhum objeto ou órbita foi removido. A regressão opcional `tests/galaxy-gpu.cjs` gera uma página para validar pixels reais, seleção, redimensionamento, DPR, aproximação e recuperação de contexto no navegador. O catálogo mantém todos os destinos acessíveis; a opção **Nomes ao aproximar**, ligada por padrão, mostra automaticamente os rótulos e suas marcas clicáveis quando a câmera fica a menos de 12.000 pc. A visão ampla permanece sem nomes, e desligar a opção também os oculta no zoom. A [prévia do mapa aproximado](previews/galaxia-mapa.svg) mostra os destinos identificados. Os testes verificam a abertura limpa, os nomes no zoom, o centro estável após afastar do Sol e a volta dos sistemas. Planetas, luas e anéis continuam inteiramente iluminados, sem sombras.

A navegação não usa mais a pausa obrigatória da abertura de arquivos: viajar entre sistemas conserva a pausa do jogador e usa teto de 35 dias/s ao entrar na visão estelar. **Abrir** um JSON continua carregando o cenário pausado. Os testes de interface cobrem navegação com tempo rodando e pausado a 7,25 dias/s, retorno à galáxia, superfície, laboratório, fechamento rápido, cancelamento da mira e desfazer meteoros.

O teto inicial depende do nível da navegação: **sistema estelar = 35 dias/s; planeta = 2 dias/s**. Com **Tempo adaptativo** ligado, a velocidade efetiva pode ficar abaixo desse teto conforme o enquadramento. O laboratório, a superfície e os botões de pausa não zeram a velocidade. As transições também funcionam quando o jogador está pausado, sem retomar o tempo por conta própria.

### Buraco negro no centro galáctico

O núcleo usa uma silhueta circular estável, anel contínuo em tons de marfim e dourado e um disco de gás suave com uma faixa frontal discreta. Na visão ampla, o símbolo é menor para se integrar à luz do centro galáctico. O brilho varia sem deformar o contorno; a pausa e o movimento reduzido continuam respeitados. O desenho usa menos traçados que a versão segmentada anterior. Esses efeitos são locais ao buraco negro: planetas, luas e anéis permanecem sem sombras.

**Sagittarius A*** aparece no centro (0, 0, 0) da galáxia, com marcação selecionável e um anel luminoso. Use **◉ Centro**, clique no objeto ou procure **Sagittarius A***, **Sagitário**, **Sgr A***, **buraco negro** ou **horizonte** no catálogo. O botão **Aproximar horizonte de eventos** enquadra a representação em detalhe. A caixa **Mostrar guia do horizonte** liga/desliga a linha tracejada interna. **Visão geral** retorna ao atlas.

O horizonte em si não emite luz. A guia representa um limite teórico, distinto da silhueta escura aparente maior, delineada pelo gás luminoso. O modelo usa massa arredondada de **4 milhões de massas solares**, baseada nos [resultados do Event Horizon Telescope (2022)](https://eventhorizontelescope.org/publications/first-sagittarius-event-horizon-telescope-results-i-shadow-supermassive-black-hole). Para o modelo sem rotação, `Rs = 2GM/c² ≈ 11,8 milhões de km`; a silhueta aparente tem raio `sqrt(27)/2 × Rs`. Não são uma medição do giro nem uma reconstrução da fotografia do EHT.

O disco, a animação e a escala ampliada são ilustrativos, sem traçado relativístico de raios ou alteração da dinâmica galáctica prescrita. O horizonte físico é pequeno demais para aparecer na escala do atlas; o símbolo permanece ampliado também na aproximação. O tempo pausado paralisa a animação e a preferência de movimento reduzido é respeitada. Os elementos do buraco negro são desenhados em Canvas 2D junto à cena WebGL, preservando os planetas, luas e anéis totalmente iluminados.

[Prévia da aproximação](previews/sagittarius-a.svg) · [prévia do atlas com o buraco negro central](previews/galaxia-inicial.svg). Os testes cobrem posição central fixa, raio de Schwarzschild, enquadramento, seleção, guia, diferentes orientações, pausa, movimento reduzido e integração com o catálogo e o painel.

## Detalhes dos globos e nuvens

Os 19 materiais locais usam mapas de 2048 × 1024 pixels, com crateras de vários tamanhos, raios de material ejetado e terrenos próprios de cada lua. A aproximação revela granulação mineral, estratos e veios no gelo. As nuvens da Terra, as faixas dos gigantes e as atmosferas de Vênus e Titan se deslocam com ventos que variam por latitude, independentemente da rotação do solo. Na Terra, a deformação dos ventos é limitada para evitar que as nuvens virem faixas ao longo do tempo; a cobertura deixa continentes e oceanos mais visíveis. O movimento atmosférico é ilustrativo, usa segundos reais e continua na inspeção e na pausa da física; a preferência de movimento reduzido o desativa. Comparações usam atmosferas no mesmo instante visual.

Todas as vistas preservam a iluminação integral, sem lado noturno ou sombras projetadas.

## Observatório cinematográfico

Selecione um planeta ou lua e abra **Observatório cinematográfico**. A vista ocupa toda a tela, com enquadramento amplo, nome e dados do mundo, passeio suave da câmera e botões para visitar os mundos da vista atual. Arrastar interrompe o passeio; **Iniciar passeio** o retoma. **−/+**, roda e pinça aproximam até 12×; **Reenquadrar** restaura a câmera. Escape fecha o observatório. **Contemplar**, no cabeçalho principal, recolhe os painéis; **Mostrar painéis** os restaura. O passeio e a atmosfera não alteram o tempo nem as órbitas da simulação.

Júpiter e Saturno agora usam atmosferas procedurais calculadas ao vivo: faixas com velocidades diferentes, filamentos em evolução e circulação na tempestade de Júpiter. O movimento é perceptível em poucos segundos, inclusive com a física pausada e durante o uso do laboratório. A rotação física mantém seus períodos originais; os ventos visuais são acelerados para observação. Movimento reduzido desativa tanto os ventos quanto o passeio automático. Comparações mantêm o mesmo instante atmosférico.

A interface usa painéis compactos, tons de azul profundo e detalhes dourados. A vista de observação adapta o canvas à janela e pode usar até 1536 pixels de resolução interna, com redução automática quando a renderização fica lenta. Planetas, luas e anéis continuam integralmente iluminados, sem sombras ou terminador solar.

A Grande Mancha Vermelha mantém posição e contorno oval em relação ao globo de Júpiter. Os ventos das faixas passam ao redor dela; a circulação interna continua animada sem esticar ou desfazer a tempestade. A rotação do planeta e o passeio da câmera ainda podem levá-la para o lado oposto. A regressão gráfica verifica sua presença, área e formato até uma hora de animação atmosférica.

O laboratório usa um seletor discreto sobre a cena orbital com **Experimentos**, **Resultados** e **Vida**. Aproximar revela o menu; afastar o recolhe. Escape fecha os controles. A câmera e a navegação permanecem ativas; planetas, luas e anéis ficam integralmente iluminados, sem sombras.

**Protocolos de investigação** preenchem controles sem executar intervenções automaticamente: glaciação, efeito estufa, camada de água de 10 m, sobrevivência microbiana, habitats para colônia, choque térmico e sondagem de gigantes a 10 bar. Revise os valores e aplique a intervenção no formulário. Os protocolos dependem do tipo de mundo e não garantem um resultado habitável.

**Pulsos térmicos** adicionam ou retiram até 500 K da média do mundo, respeitando a faixa final de 2,725–2000 K. A energia equivalente usa a capacidade térmica do modelo no instante do pulso; o clima volta a responder ao equilíbrio ao avançar o tempo. Trata-se de uma intervenção educativa abstrata, sem tecnologia de engenharia simulada. Funciona também na referência de 1 bar dos gigantes.

**Semear vida microbiana** adiciona de 0,1 a 100 pontos percentuais ao índice fictício de microrganismos em mundos rochosos ou gelados, limitado a 100%. Não adiciona oxigênio, habitantes ou vida complexa. A evolução existente determina a sobrevivência ao avançar os anos. Gigantes não aceitam essa semeadura.

Em **Resultados**, o caderno conserva as últimas 24 intervenções por mundo, além do relatório, gráfico térmico e comparação visual antes/agora. Salvar e abrir conserva o caderno e os novos experimentos. Desfazer restaura todo o cenário, inclusive calendário e outros corpos (até oito intervenções nesta sessão). A área **Vida** reúne os indicadores, fatores limitantes, população e recomendações. Avançar anos continua evoluindo todo o sistema.

A [prévia esquemática do menu orbital](previews/laboratorio-bancada.svg) documenta a organização; não é uma captura do navegador. `docs/laboratorio-preview.png` é uma captura histórica da interface anterior. Os testes `tests/lab-research.cjs` e `tests/ui-earth.cjs` cobrem pulsos, recuperação térmica, semeadura, protocolos, abas, persistência, validação e desfazer.


Exoplanetas usam paletas ilustrativas variadas e estáveis por nome: gigantes gasosos sem a Grande Mancha de Júpiter e rochosos com tons minerais distintos. Todos permanecem iluminados, sem sombras.

No modo de sistema, estrelas usam cores da classe espectral do catálogo e tamanhos visuais escalados pelo raio físico (escala comprimida para facilitar a navegação). A seleção mostra a classe espectral e uma família aproximada pelo raio. Planetas continuam iluminados sem sombras.

A textura do terreno mantém amostragem estável também na borda do globo: o shader evita derivadas de textura inválidas junto ao espaço transparente, impedindo cintilação entre quadros iguais. A correção preserva a iluminação integral, sem sombras.

Em mundos inundados, crateras permanecem registradas no histórico físico, mas a água encobre as marcas rochosas submersas. Poeira suspensa mantém o oceano visualmente distinto do solo; impactos não removem o reservatório de água. Aquecimento suficiente ainda pode mudar a água para vapor, conforme o modelo térmico. A iluminação continua integral, sem sombras.

O laboratório abre ao aproximar um planeta ou lua no sistema. A cena orbital permanece visível; o seletor Explorar oferece Vida, Experimentos e Resultados sob demanda. A iluminação permanece integral, sem sombras.

O laboratório agora é um menu sobre a própria cena orbital: aproximar revela as opções e afastar as recolhe, sem trocar câmera, perspectiva, rotação ou escala. Roda, pinça, arraste e atalhos continuam navegando no espaço. A seleção de impactos usa o planeta da cena principal.

### Impactos na cena orbital

O laboratório é acessado pelo zoom; o antigo botão foi removido. Meteoros têm cauda incandescente na trajetória da cena, seguida de clarão localizado, pluma turbulenta com lóbulos e jatos, frente de condensação que acompanha a curvatura do planeta e fragmentos balísticos com rastros. A onda atmosférica não aparece no vácuo. Rocha, vapor de água e gigantes mantêm materiais distintos. O detalhe se adapta ao desempenho e movimento reduzido evita flashes intensos e partículas. A câmera permanece livre, sem zoom automático, e os mundos continuam integralmente iluminados, sem sombras.

[Prévia das plumas por material](previews/impactos-cinematograficos.svg), capturada pelo renderizador GLSL real. A prévia mostra a camada volumétrica; caudas, rastros e a frente adicional de condensação são compostos na cena pelo Canvas.

A frente de choque desloca as coordenadas das nuvens, concentra vapor na borda e abre uma clareira transitória atrás dela. A pluma usa ruído deformado em três dimensões, bordas suaves, 32–64 amostras por raio e enquadramento de renderização proporcional ao tamanho da explosão, sem alterar a câmera. Espaço fora da pluma tem densidade zero; os planetas permanecem sem sombras.

[Sequência da onda nas nuvens e dispersão da pluma](previews/onda-nuvens.svg): quatro capturas com câmera e vento fixos para evidenciar o efeito do impacto.

### Cometas e composição dos impactos
No laboratório, escolha meteoro rochoso, metálico ou cometa gelado e personalize as frações em massa de água/gelo, rocha e metal (total 100%). Densidade independente permite representar porosidade. A composição persiste ao salvar durante o voo. Água é adicionada apenas no contato, com quantidade registrada no histórico, e sua fase depende das condições do mundo. Rocha e metal contribuem para a massa incorporada; não há química mineral. O modelo conserva a fusão integral existente, sem ejeção ou escape de vapor; gigantes não ganham oceano superficial. O aquecimento e os danos do impacto continuam ativos. Iluminação permanece sem sombras.

### Ecologia, catástrofes e energia civilizacional
O laboratório acompanha microrganismos, vegetação/fotossíntese, fauna e vida inteligente separadamente. Água líquida e clima favorecem os produtores; fotossíntese acumula oxigênio gradualmente, e fauna depende de produtores e pressão parcial de oxigênio. Habitabilidade inclui sequelas ecológicas: resfriar o planeta não restaura sua cadeia alimentar. Grandes impactos destroem fauna, infraestrutura e população, interrompem a evolução e deixam uma escala de recuperação persistente. Poeira decai uma vez por passo, em anos, enquanto a recuperação ecológica pode levar centenas de milhares a milhões de anos.

Prioridades equilibrada, ecológica, reconstrução e pesquisa permitem orientar o desenvolvimento. O indicador principal usa Kardashev–Sagan, K=(log10(P em watts)−6)/10; a potência estimada depende da população, conhecimento e infraestrutura operacional. Conhecimento antigo continua armazenado para compatibilidade e relatórios, mas não equivale a Kardashev. A Terra inicial fica perto de K=0,73; projetos estelares permitem alcançar o tipo II; civilizações galácticas não são simuladas.

As taxas são parâmetros de jogo, não cronologias científicas: origem microbiana lenta, surgimento de produtores e animais em escala de milhões de anos, recuperação de espécies sobreviventes mais rápida. Vida inteligente é uma possibilidade determinística do jogo, não um destino biológico universal. A atmosfera usa um balanço simplificado de O₂, sem ciclo completo de carbono, nutrientes ou reações químicas. Os saltos permitem até 1 milhão de anos para preservar o relógio e as órbitas compartilhadas.

Referências conceituais: [Kardashev, artigo original](https://technosearch.seti.org/wp-content/uploads/2018-09/Kardashev_CTA102.pdf), [NASA: impacto de Chicxulub](https://science.nasa.gov/earth/earth-observatory/sediment-swirls-off-the-yucatan-149114/).

O campo de avanço fica acima do planeta no laboratório e permite digitar de 1 a 1.000.000 de anos por operação, incluindo valores fracionários, independentemente do menu aberto.

### Projetos espaciais escolhidos pelo jogador
No menu do planeta, escolha **Projetos espaciais**: rede de satélites (K 0,7), usinas orbitais (K 0,95), coletores estelares (K 1,05) e enxame de Dyson (K 1,5). Cada etapa depende da anterior. Capacidade industrial abstrata acumula com população, conhecimento e infraestrutura; obras cobram pontos uma vez, podem ser pausadas e continuam com o relógio compartilhado. Desbloquear não constrói automaticamente. Os prazos são parâmetros de jogo.

A produção cresce com a fração construída e conservação. Sem população sustentada, a obra para e a conservação decai; sem estrela, os coletores não produzem energia. Energia espacial se soma ao cálculo de Kardashev, sem injetar todo esse calor no planeta. A coleta estelar combinada de vários mundos é limitada a 60% da luminosidade. Não se modelam mineração física, transporte de energia ou alterações da emissão estelar.

Satélites e usinas aparecem ampliados em torno dos mundos; coletores e enxames aparecem junto à estrela. São símbolos visuais em órbita, não novos corpos gravitacionais. Há oclusão atrás do globo, sem sombras ou hemisférios escurecidos; a representação combina o globo WebGL e componentes em Canvas. Salvar, carregar, desfazer e comparações preservam o estágio construído. [Prévia esquemática com a geometria dos componentes](previews/projetos-espaciais.svg).

As construções possuem silhuetas diferentes: satélites com painéis azuis e antenas, usinas com módulos anulares e radiadores, coletores em anel e Dyson com grandes faixas industriais cruzadas. Trilhas orbitais e oclusão mostram profundidade. A animação visual usa tempo de exibição, continua durante a pausa e não altera a física; comparações e preferência por movimento reduzido mantêm os componentes fixos.

A aproximação de estrelas usa tamanho físico projetado, limite de distância fora da superfície e câmera centrada sem atraso. O rastro do Sol não é desenhado na vista centrada nele; sua dinâmica gravitacional permanece ativa.

O Dyson agora forma uma armação esférica de quatro anéis industriais espessos, com faces metálicas, bordas luminosas e painéis de coleta. Os segmentos surgem conforme a construção avança e giram lentamente como um conjunto. Visual inspirado na referência de [anéis de Dyson da Forbes](https://forbes.com.br/forbes-tech/2024/05/60-civilizacoes-alienigenas-avancadas-podem-existir-na-via-lactea-dizem-cientistas/), sem incorporar imagens externas ao jogo.
