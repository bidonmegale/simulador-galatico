# Revisão visual e correções do Galaxy Simulator

**Preferência posterior do usuário:** as sombras desta revisão foram retiradas. Planetas, luas e anéis devem permanecer inteiramente visíveis. Futuras IAs com autonomia devem seguir `AGENTS.md` e não reintroduzir lado escuro ou sombras projetadas. As prévias abaixo refletem essa preferência.

## Cenas do arquivo local

Capturas do HTML autônomo no Chrome com WebGL e o relógio pausado. As formações do céu são ilustrativas. A geometria visual não altera as órbitas nem a mira.

[Antes e depois da Via Láctea, do centro galáctico e dos gigantes gasosos](../images/graficos-antes-depois.webp). Os recortes mostram cada planeta na posição inicial do Observatório, em 1×. O novo ângulo de Saturno revela o polo norte e a passagem dos anéis à frente do planeta.

[As quatro cenas em tela de celular](../images/graficos-celular.webp) mostram o enquadramento em uma janela de 390 × 844 pixels, com os controles visíveis.

![Onda espiral e núcleo da Via Láctea](../images/via-lactea.webp)

[Estrelas próximas ao Sol](../images/vizinhanca-solar.webp) · [Sagittarius A* com guia do horizonte](../images/centro-galactico.webp) · [Órbitas e cometas](../images/orbitas.webp)

![Terra com luz integral e nuvens filtradas na emenda de longitude](../images/observatorio-terra.webp)

![Júpiter com filamentos na atmosfera](../images/observatorio-jupiter.webp)

![Saturno no enquadramento inicial do observatório](../images/observatorio-saturno.webp)

![Sol com arcos de plasma no enquadramento inicial](../images/observatorio-sol.webp)

[Antes e depois no observatório](../images/observatorio-antes-depois.svg). As colunas mostram o enquadramento de abertura de cada versão em 1×. O ângulo de rotação pode variar entre capturas.

Na [tela de celular](../images/observatorio-sol-mobile.png), o enquadramento também reserva espaço para a coroa. [Netuno](../images/observatorio-netuno.webp) exibe a tempestade e os filamentos de gelo. A inclinação de [Urano](../images/observatorio-urano.webp) mostra a faixa polar junto dos anéis. As vistas de [Vênus](../images/observatorio-venus.webp) e [Titã](../images/observatorio-titan.webp) registram as duas atmosferas densas com iluminação integral.

## Comparação dos quatro planetas

Cada par usa o mesmo ângulo, zoom e instante da simulação e das nuvens. A primeira linha de Marte mostra o disco com 54 pixels de diâmetro, a segunda mostra o globo inteiro e a terceira aproxima o centro do vale em 2,5×. O laboratório e a vista de superfície abrem Marte voltado para essa formação ilustrativa.

![Marte antes e depois, do disco de 54 pixels aos canais do vale](../images/marte-antes-depois.png)

Na Terra, a frente de nuvens atravessa o sul do oceano Índico. Em Júpiter, dá para seguir a faixa que se curva junto ao oval e forma redemoinhos à esquerda nesta vista. Em Saturno, a divisão de Cassini separa a faixa larga e clara do anel externo.

![Terra, Júpiter e Saturno antes e depois no mesmo enquadramento](../images/atmosferas-aneis-antes-depois.png)

## Estrelas ativas e águas costeiras

A superfície das estrelas usa células de convecção irregulares, regiões de atividade e a cor própria de cada estrela. A coroa inclui filamentos e arcos de plasma ilustrativos presos ao referencial da estrela. A animação respeita movimento reduzido e comparações estáticas. O detalhe de granulação acompanha o tamanho dos pixels. A simulação física continua independente desses efeitos.

Na Terra, a máscara geográfica delimita tons de águas rasas e o close recebe pequenas variações na água. Gelo, inundação, vapor e poeira de impactos têm prioridade sobre o acabamento costeiro. A iluminação de planetas, luas e anéis continua integral, sem sombras. Os testes gráficos verificam animação estelar, cor, transparência externa, movimento reduzido e preservação dos oceanos inundados.

![Convecção estelar, coroa e oceanos](../images/estrelas-ativas.svg)

## WebGL obrigatório

A versão simplificada sem WebGL foi removida dos globos, da comparação e das estrelas estruturais da galáxia. Quando o recurso está indisponível, a interface informa o requisito. A recuperação do contexto preserva o cenário. Canvas continua compondo interface, marcadores e efeitos junto ao WebGL. As prévias dos globos WebGL permanecem válidas: seus shaders e materiais não mudaram nesta remoção.

## Acabamento de anéis, atmosferas e estrelas

Os anéis agora distinguem zonas radiais por material e transparência, com divisão de Cassini e uma divisão externa fina filtrada conforme o pixel projetado. O halo atmosférico combina duas escalas de dispersão e desaparece suavemente antes do limite da imagem; o brilho da borda é aditivo, preservando a visibilidade das superfícies. Mundos sem atmosfera não recebem halo atmosférico.

Os fundos de sistema, superfície e laboratório compartilham estrelas determinísticas de cores e tamanhos variados, desenhadas em grupos, com halos em poucas estrelas brilhantes. As capturas de globos abaixo mostram o shader; o fundo estelar é desenhado separadamente em Canvas.

## Observatório cinematográfico

A interface foi reformulada com painéis compactos em azul profundo e dourado, modo Contemplar e observatório em tela inteira. O observatório oferece passeio de câmera, navegação entre mundos, informações de raio/massa e zoom até 12×. Arrastar interrompe o passeio. Movimento reduzido mantém a câmera e as atmosferas paradas.

Júpiter, Saturno e os gigantes de gelo deixam de usar o albedo estático na renderização WebGL: as atmosferas são calculadas ao vivo. Jatos por latitude, filamentos e circulação da tempestade de Júpiter evoluem em segundos reais. O teste gráfico compara Júpiter e Saturno após **três segundos**, com câmera e rotação do globo paradas.

A interface foi conferida no Chrome em modo sem janela, com SwiftShader, em 1280 × 800 e 390 × 844. A verificação WebGL do atlas inclui alta densidade de pixels, ângulos opostos, vista de perfil e restauração de contexto. O desempenho em uma placa física pode variar.

## Atualização dos globos e controles

A exploração do sistema de luas permite agora aproximar o planeta até preencher a tela: a projeção física assume o tamanho do globo ao chegar perto, ultrapassando o antigo limite de 65 pixels. Os materiais têm quatro vezes mais pixels; detalhes minerais e veios de gelo aparecem no close. Ventos por latitude transportam as nuvens sem mover o solo congelado na inspeção. Esse tempo visual independe da pausa física e respeita movimento reduzido. Comparações usam o mesmo instante atmosférico.

Para reconstruir as prévias atuais: `ORBITA_GPU_CATALOG_SIZE=40 ORBITA_GPU_SIZE=512 bash tests/gpu-render.sh /tmp/orbita-renders-new` e `node tools/preview-globes.cjs /tmp/orbita-renders-new`.


- **Texturas e identidade.** Dezenove mapas locais de albedo, de 2048 × 1024 pixels, são preparados pelo próprio shader e embutidos no HTML. Lua e Mercúrio têm crateras em várias escalas; a Lua ganhou bacias ilustrativas em vez de manchas espalhadas pelo globo todo. Europa tem fraturas finas e suas bordas; Enceladus tem quatro fissuras polares localizadas. Io usa caldeiras e depósitos de enxofre. As demais luas variam por material, nome e orientação estável. São ilustrações procedurais, sem novas fotografias ou mapas científicos.
- **Gigantes e Terra.** As faixas de Júpiter variam em largura e turbulência, e sua tempestade avermelhada aparece na vista inicial do laboratório. Saturno abre com os anéis expostos. A Terra conserva a geografia e usa nuvens mais esparsas, com bordas suaves, filamentos irregulares e mais áreas descobertas. A deformação por latitude é limitada: mesmo após horas, as formações não se esticam continuamente em faixas ao redor do globo. A filtragem da textura trata a emenda de longitude para evitar traços próximos dos polos.
- **Arraste previsível.** A superfície acompanha a direção da mão, com sensibilidade proporcional ao raio visível em pixels CSS. Roda, pinça e botões controlam zoom de 1× a 12×. Reenquadrar, duplo clique e Home restauram a vista; setas e +/− funcionam com o canvas em foco. Shift reduz o passo das setas. A inércia é curta e fica desativada ao mirar ou com movimento reduzido. A mira considera zoom, escala CSS e resolução de telas de alta densidade.
- **Menos trabalho por movimento.** As texturas são carregadas sob demanda, com uma única transferência por material. Geologia não é recalculada a cada quadro; efeitos de impacto, nuvens deslocadas e consequências ambientais continuam dinâmicos. A cena ao fundo deixa de ser desenhada com o laboratório aberto. A física, os meteoros e o calendário continuam evoluindo pelo mesmo motor.

![Globos no enquadramento do laboratório](../images/laboratorio-preview.png)

## Decisões

- **Dar identidade aos mundos já presentes.** As luas usavam essencialmente o mesmo material. Io ganhou depósitos sulfurados e caldeiras; Europa, gelo fraturado; Titan, névoa; outras luas, gelo, terrenos escuros e contrastes de hemisférios. As demais luas variam por uma semente estável, sem aleatoriedade por quadro. São ilustrações, sem mapas de feições reais.
- **Corrigir artefatos visuais.** A geografia terrestre foi preservada e os desertos passaram a ter transições suaves. A distorção das faixas de Júpiter foi amortecida nos polos. Mercúrio deixou de repetir o material da Lua. A iluminação é uniforme: não há sombras entre os anéis e Saturno nem escurecimento solar dos hemisférios. A filtragem das faixas dos anéis acompanha o tamanho projetado de cada pixel, reduzindo padrões de interferência sem apagar os detalhes resolvíveis. A visibilidade integral das superfícies é uma preferência explícita do usuário.
- **Aproximar aparência e dados.** As cores dos gigantes de gelo foram revistas. Titan inicia novos cenários com atmosfera e temperatura de referência; retirar a atmosfera de Titan/Vênus reduz seu véu visual. Capella e Dubhe receberam tipos espectrais compostos com referências separadas das coordenadas HYG.
- **Consertar a mira nas luas.** Desenho e física usavam períodos diferentes. Além disso, o lançamento fixo a pelo menos 200.000 km expunha o projétil à gravidade do planeta; no caso de Io, o teste sequer atingia a lua. A rotação agora é compartilhada e preservada após promover/salvar/carregar o corpo. O lançamento fica próximo da lua, limitado pela sua vizinhança gravitacional.
- **Cuidar dos recursos gráficos.** O buffer WebGL cresce conforme necessário e é reutilizado para corpos pequenos. A resolução adaptativa atende também vistas de superfície. A restauração do contexto recompõe os recursos sem reiniciar a simulação ou reproduzir impactos antigos.

## Prévia

As imagens abaixo foram renderizadas pelo próprio shader GLSL do jogo, com os uniformes enviados pelo renderizador, usando OpenGL ES/Mesa. Não são imagens geradas por IA ou fotografias.

![Materiais atuais de planetas e luas](../images/globos-atualizados.svg)

![Nuvens em movimento com o solo parado](../images/nuvens-em-movimento.svg)

![Júpiter e Saturno após três segundos, com câmera parada](../images/atmosferas-cinema.svg)

![Efeitos existentes em quatro materiais de impacto](../images/impactos-preview.png)

A imagem de impactos mostra a camada volumétrica do shader; partículas, clarão e outros desenhos Canvas da interface não fazem parte dessa captura isolada.

## Correção de impactos sucessivos

A navegação do globo agora interrompe apenas o close em andamento. Cada lançamento rearma a câmera quando a opção continua marcada e identifica o projétil para evitar retomar o vídeo da colisão anterior. A caixa de seleção permanece como preferência explícita para os próximos lançamentos. Uma regressão integrada executa seis meteoros consecutivos em Marte e seis na Lua, verificando colisões, crateras acumuladas enviadas ao shader, reenquadramento, arraste, retorno ao globo e desativação explícita do close.

## Verificação

`node tests/run.cjs` reconstrói o arquivo **index.html** e executa as suítes JavaScript. As novas verificações cobrem navegação por arraste, pinça e teclado, inércia, zoom, mira em telas de alta densidade, projeção Canvas e correspondência entre o shader e os mapas preparados. As regressões acrescentadas cobrem períodos de rotação, seis colisões direcionadas em luas, persistência, rejeição de períodos inválidos, materiais, recuperação de contexto e reutilização do buffer.

Nos seis casos de luas a 20 km/s, após salvar e carregar o meteoro em voo, o maior erro de mira foi **0,000477°**. Foram usados projéteis de 1 km em Io, Europa, Titan, Triton e Lua; em Phobos, 0,1 km. Não é uma garantia para velocidades, alvos ou cenários arbitrários.

`ORBITA_GPU_CATALOG_SIZE=40 ORBITA_GPU_SIZE=512 bash tests/gpu-render.sh /tmp/orbita-renders` é uma verificação opcional de GLSL real. Os renders cobrem compilação, linkedição, textura terrestre, pixels de superfícies/anéis, vista rasante, ausência do Sol, retirada da atmosfera em Titan/Vênus e quatro materiais de impacto. Cada impacto também é comparado à mesma cena com potência zero, para verificar que o efeito altera os pixels; a classificação dos materiais usa o código e a geografia reais do jogo. Dezesseis mundos, incluindo a Lua, os gigantes e suas principais luas, também são renderizados com o Sol em lados opostos, exigindo pixels idênticos para impedir o retorno do escurecimento e das sombras. Há capturas adicionais dos enquadramentos do laboratório, de Phobos e Deimos e de três crateras permanentes após lançamentos sucessivos reais em Marte; cada cena é comparada à mesma vista sem crateras. Requer Python 3 e EGL/GLES do sistema no Linux, sem pacotes Python adicionais. O programa continua sendo um HTML offline independente. A verificação gráfica foi executada com Mesa/llvmpipe; os testes de interface usam DOM simulado. O Chrome instalado não iniciou neste ambiente porque o sandbox bloqueou uma operação de socket do Crashpad; portanto não foi concluída uma sessão interativa de navegador.

## Referências de aparência e dados

- [Oxford — cores de Urano e Netuno](https://www.ox.ac.uk/news/2024-01-05-new-images-reveal-what-neptune-and-uranus-really-look-0).
- [NASA — superfície de Europa](https://europa.nasa.gov/resources/33/cracks-and-ridges-on-europa/).
- [Lunar and Planetary Institute / NASA SP-494 — Io](https://www.lpi.usra.edu/resources/outerp/io.shtml).
- [NASA — hemisférios de Iapetus](https://science.nasa.gov/saturn/moons/iapetus/).
- [ESA — condições de Titan](https://www.esa.int/Science_Exploration/Space_Science/Cassini-Huygens/Facts_about_Titan/%28language%29/eng-GB).
- [Torres et al. — Capella](https://doi.org/10.1088/0004-637X/700/2/1349) e [SIMBAD — Dubhe](https://simbad.cds.unistra.fr/simbad/sim-basic?Ident=Dubhe).

## Reconstruir os materiais

Após alterar cores, crateras ou fraturas no shader, rode `bash tools/bake-surfaces.sh`, depois `node tests/run.cjs` e `ORBITA_GPU_CATALOG_SIZE=40 ORBITA_GPU_SIZE=512 bash tests/gpu-render.sh /tmp/orbita-renders`. O primeiro comando exige EGL/GLES e Python 3 do sistema apenas para autoria; usa bibliotecas padrão. Os mapas já estão prontos e o jogo permanece um HTML offline independente. O manifesto guarda o hash do shader de materiais; os testes detectam texturas desatualizadas.

## Preservação da Grande Mancha Vermelha

O contorno da tempestade usa coordenadas fixas do globo, separado dos ventos por latitude que antes esticavam a mancha com o tempo. Apenas sua textura interna circula. Filamentos de outras faixas não se sobrepõem ao núcleo. Não há alterações na iluminação.

O teste GLSL compara presença, área, centro e dimensões do oval em 0, 3, 30, 120, 600 e 3.600 segundos, mantendo o globo e a câmera parados; a circulação e as nuvens permanecem animadas. A versão Canvas também é testada até 3.600 segundos.

![Grande Mancha Vermelha preservada durante a animação](../images/mancha-jupiter.svg)
