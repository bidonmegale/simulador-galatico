# Evolução gráfica dos planetas

Rodadas concluídas: 3 de 3. Melhor versão: **rodada-3**.

[Imagem inicial e final lado a lado](antes-e-depois.png)

## Baseline

![Baseline](baseline/galeria.png)

## Comparação por corpo

| Corpo | baseline | rodada-1 | rodada-2 | rodada-3 |
|---|---|---|---|---|
| Mercúrio | ![Mercúrio](baseline/Merc%C3%BArio.png) | ![Mercúrio](rodada-1/Merc%C3%BArio.png) | ![Mercúrio](rodada-2/Merc%C3%BArio.png) | ![Mercúrio](rodada-3/Merc%C3%BArio.png) |
| Vênus | ![Vênus](baseline/V%C3%AAnus.png) | ![Vênus](rodada-1/V%C3%AAnus.png) | ![Vênus](rodada-2/V%C3%AAnus.png) | ![Vênus](rodada-3/V%C3%AAnus.png) |
| Terra | ![Terra](baseline/Terra.png) | ![Terra](rodada-1/Terra.png) | ![Terra](rodada-2/Terra.png) | ![Terra](rodada-3/Terra.png) |
| Marte | ![Marte](baseline/Marte.png) | ![Marte](rodada-1/Marte.png) | ![Marte](rodada-2/Marte.png) | ![Marte](rodada-3/Marte.png) |
| Júpiter | ![Júpiter](baseline/J%C3%BApiter.png) | ![Júpiter](rodada-1/J%C3%BApiter.png) | ![Júpiter](rodada-2/J%C3%BApiter.png) | ![Júpiter](rodada-3/J%C3%BApiter.png) |
| Saturno | ![Saturno](baseline/Saturno.png) | ![Saturno](rodada-1/Saturno.png) | ![Saturno](rodada-2/Saturno.png) | ![Saturno](rodada-3/Saturno.png) |
| Urano | ![Urano](baseline/Urano.png) | ![Urano](rodada-1/Urano.png) | ![Urano](rodada-2/Urano.png) | ![Urano](rodada-3/Urano.png) |
| Netuno | ![Netuno](baseline/Netuno.png) | ![Netuno](rodada-1/Netuno.png) | ![Netuno](rodada-2/Netuno.png) | ![Netuno](rodada-3/Netuno.png) |
| Proxima Centauri d | ![Proxima Centauri d](baseline/Proxima%20Centauri%20d.png) | ![Proxima Centauri d](rodada-1/Proxima%20Centauri%20d.png) | ![Proxima Centauri d](rodada-2/Proxima%20Centauri%20d.png) | ![Proxima Centauri d](rodada-3/Proxima%20Centauri%20d.png) |
| Pollux b · Thestias | ![Pollux b · Thestias](baseline/Pollux%20b%20%C2%B7%20Thestias.png) | ![Pollux b · Thestias](rodada-1/Pollux%20b%20%C2%B7%20Thestias.png) | ![Pollux b · Thestias](rodada-2/Pollux%20b%20%C2%B7%20Thestias.png) | ![Pollux b · Thestias](rodada-3/Pollux%20b%20%C2%B7%20Thestias.png) |
| J1407b | ![J1407b](baseline/J1407b.png) | ![J1407b](rodada-1/J1407b.png) | ![J1407b](rodada-2/J1407b.png) | ![J1407b](rodada-3/J1407b.png) |
| Novo planeta | ![Novo planeta](baseline/Novo%20planeta.png) | ![Novo planeta](rodada-1/Novo%20planeta.png) | ![Novo planeta](rodada-2/Novo%20planeta.png) | ![Novo planeta](rodada-3/Novo%20planeta.png) |

## rodada-1

Mercúrio recebeu crateras menores agrupadas. Os planetas rochosos genéricos ganharam províncias minerais guiadas pela cor do corpo e pelo albedo original. Vênus recebeu filamentos ocres oblíquos, a Terra teve o reflexo oceânico reduzido e Marte ganhou duas ramificações de cânion. Júpiter recebeu um oval setentrional com filetes curvos, Saturno ganhou zonas cremes mais largas, o anel de Urano ficou mais visível e Netuno ganhou uma nuvem afilada. Uma faixa ondulada com filamentos quebra a regularidade dos gigantes extrassolares sem anéis. O sistema de J1407b ganhou grupos de anéis com intervalos mais largos. O prefixo de materialShader foi comparado byte a byte e os testes de planet-renderer.cjs passaram com a cópia temporária.

![Galeria](rodada-1/galeria.png)

A candidata distingue melhor os terrenos de Proxima Centauri d, organiza os anéis de J1407b e torna Júpiter reconhecível pelo oval. Esses ganhos superam a rigidez da nuvem de Netuno e a perda local de contraste no Novo planeta. Nas galerias, todos os discos mantêm iluminação integral e os anéis permanecem visíveis.

Versão preservada: **rodada-1**.

| Corpo | Comparação visual |
|---|---|
| Mercúrio | Pequenas marcas claras pontuam os espaços entre os grandes aros. O relevo ganha detalhe discreto, difícil de perceber na miniatura. |
| Vênus | Uma faixa de tom ocre desvia levemente o fluxo creme na metade direita. A estrutura circular dominante continua visível. |
| Terra | O ponto branco no Índico ficou menos intenso, o que facilita separar o reflexo das nuvens próximas. As costas da Índia e da Arábia continuam nítidas. |
| Marte | O cânion no quadrante inferior direito ganhou traços laterais tênues. A diferença é mínima no tamanho da galeria. |
| Júpiter | O oval alaranjado interrompe um cinturão no hemisfério sul. Ele fornece uma referência de escala e posição que faltava ao padrão de faixas. |
| Saturno | Uma zona creme mais larga aparece no globo, junto ao trecho frontal dos anéis. Na miniatura, a mudança tem pouco efeito sobre a leitura do conjunto. |
| Urano | A elipse tênue destaca-se melhor contra o fundo, sobretudo no arco superior. A cor suave do globo continua distinguível. |
| Netuno | Uma nuvem clara alongada dá destaque ao sul. Suas bordas muito regulares deixam o detalhe mais parecido com um risco do que com a nebulosidade ao redor. |
| Proxima Centauri d | As planícies acobreadas se separam dos campos cinza e distinguem a superfície da de Mercúrio. As crateras maiores continuam legíveis nas duas cores. |
| Pollux b · Thestias | Um cinturão claro ondula na metade superior e quebra a repetição das bandas. Os círculos junto ao polo ainda atraem o olhar. |
| J1407b | As lacunas separam os anéis em grupos que se distinguem mesmo na miniatura. O pequeno disco salmão continua visível no centro. |
| Novo planeta | Áreas lilases contíguas distinguem o corpo das outras superfícies rochosas. Algumas crateras perdem definição onde a cor muda junto ao aro. |

[Crítica inicial](rodada-1/critica.json) · [Parecer comparativo](rodada-1/comparacao.json) · [Testes](rodada-1/testes.log) · [Renderer](rodada-1/planet-renderer.js)

## rodada-2

Mercúrio ganhou uma cratera com raios descontínuos. Nos rochosos genéricos, a paleta quente ganhou um campo cinzento contínuo e a violeta preserva a luminância local dos aros ao atravessar depósitos minerais. Acrescentei uma faixa bifurcada em Vênus, aberturas sobre o oceano nas frentes austrais da Terra e uma província basáltica em Marte. Uma faixa curva contorna o oval de Júpiter, as bandas intermediárias de Saturno ficaram mais suaves, e o anel de Urano recebeu um tom prateado. Ajustei o azul das bandas de Netuno e dividi a extremidade da nuvem em filetes. Pollux ganhou uma faixa ondulada de largura variável e duas lacunas de larguras distintas agrupam os anéis de J1407b. O prefixo do shader de materiais está idêntico byte a byte e os testes do renderizador com WebGL simulado passaram na candidata.

![Galeria](rodada-2/galeria.png)

Manter a rodada 1. O ganho de cor e textura em Netuno e a cratera raiada em Mercúrio não compensam a perda de continuidade dos terrenos em Marte e de variedade regional em Proxima Centauri d. As duas galerias mostram discos integralmente iluminados, sem terminador ou sombra projetada visível.

Versão preservada: **rodada-1**.

| Corpo | Comparação visual |
|---|---|
| Mercúrio | A cratera na metade inferior ganha raios claros e se distingue das vizinhas, embora os raios pareçam muito regulares. |
| Vênus | Os redemoinhos claros e o contorno dourado têm leitura praticamente idêntica. |
| Terra | Continentes, oceanos e nuvens mantêm a mesma leitura nesta escala. |
| Marte | Uma mancha cinzenta ampla e de borda abrupta ocupa a direita e desvia o olhar do cânion. A transição entre terrenos era mais natural na referência. |
| Júpiter | As faixas próximas à Grande Mancha Vermelha aparecem ligeiramente mais claras. A tempestade continua legível nas duas versões. |
| Saturno | As bandas e as divisões dos anéis permanecem legíveis, sem diferença relevante nesta escala. |
| Urano | O anel fino parece mais neutro na candidata. O disco e suas faixas suaves mantêm a aparência. |
| Netuno | O azul mais intenso diferencia melhor o disco do de Urano. A nuvem branca no sul ganha variação interna. |
| Proxima Centauri d | O cinza se estende por grande parte do quadrante inferior direito e encobre a alternância de terrenos ferrugem e cinza visível na referência. A área fica visualmente homogênea. |
| Pollux b · Thestias | As faixas inferiores ficam mais suaves. O padrão polar continua bem definido, com pouca mudança na leitura global. |
| J1407b | O disco rosado e as divisões entre os numerosos anéis têm aparência equivalente. |
| Novo planeta | Os terrenos violeta e cinza e as crateras conservam a mesma distribuição aparente. |

[Crítica inicial](rodada-2/critica.json) · [Parecer comparativo](rodada-2/comparacao.json) · [Testes](rodada-2/testes.log) · [Renderer](rodada-2/planet-renderer.js)

## rodada-3

Acrescentei raios minerais descontínuos de comprimentos variados em Mercúrio, um arco bifurcado em Vênus, clareiras oceânicas na frente austral da Terra e depósitos ocres localizados nas ramificações do cânion marciano. Em Proxima Centauri d a granulação acompanha apenas os contatos entre terrenos. No corpo violeta há um arco mineral lilás. A faixa de Júpiter curva junto à extremidade da tempestade, Pollux tem ondulação regional e a nuvem austral de Netuno bifurca sobre bandas mais azuis. Diferenciei os tons dos anéis interno e externo de Saturno, neutralizei o tom do anel de Urano e abri uma lacuna externa em J1407b. Verifiquei a identidade byte a byte do prefixo do materialShader e executei os testes do renderizador com WebGL simulado na candidata.

![Galeria](rodada-3/galeria.png)

A rodada 3 melhora a distinção entre os gigantes gelados, a estrutura das nuvens de Netuno e a variedade das bandas de Pollux b. Preserva os terrenos de Marte e Proxima Centauri d que favoreceram a rodada 1 sobre a rodada 2. Nas três galerias, discos e anéis aparecem integralmente iluminados, sem terminador nem sombra projetada visível.

Versão preservada: **rodada-3**.

| Corpo | Comparação visual |
|---|---|
| Mercúrio | Na candidata, raios curtos e descontínuos distinguem a cratera abaixo do centro. O desenho é menos regular que a estrela da rodada 2, embora alguns trechos ainda pareçam pontilhados. |
| Vênus | O vórtice superior continua legível e os arcos dourados inferiores têm aparência muito próxima à da referência. |
| Terra | Pequenas aberturas na faixa de nuvens austral revelam o azul do oceano e dão variedade ao contorno das nuvens. |
| Marte | A textura ferrugem acompanha o cânion até a borda, como na referência. Desapareceu a extensa mancha cinza que interrompia esse terreno na rodada 2. |
| Júpiter | A Grande Mancha Vermelha e as bandas adjacentes conservam a separação e o contraste da rodada 1. A diferença visual é discreta. |
| Saturno | A faixa dourada interna se distingue melhor das faixas externas acinzentadas, e a divisão continua legível dos dois lados do disco. |
| Urano | O anel fino ganha um cinza mais neutro em relação à referência. Seu traçado continua visível por toda a elipse. |
| Netuno | O azul mais intenso separa Netuno de Urano. A extremidade ramificada da nuvem austral dá mais estrutura ao traço branco da referência. |
| Proxima Centauri d | A candidata recupera o mosaico de crateras e ilhas cinza e ferrugem da referência, inclusive no quadrante inferior direito, que a rodada 2 havia uniformizado. |
| Pollux b · Thestias | Uma ondulação localizada interrompe as bandas regulares à esquerda e se dissolve ao longo da faixa. Os anéis concêntricos do polo permanecem reconhecíveis. |
| J1407b | As divisões dos anéis e o pequeno disco rosado permanecem bem definidos. A mudança na separação externa é difícil de distinguir na galeria. |
| Novo planeta | Um arco lilás delicado torna uma cratera da metade inferior mais fácil de localizar, mantendo visíveis as manchas irregulares ao redor. |

[Crítica inicial](rodada-3/critica.json) · [Parecer comparativo](rodada-3/comparacao.json) · [Testes](rodada-3/testes.log) · [Renderer](rodada-3/planet-renderer.js)
