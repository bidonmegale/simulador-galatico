# Implementação das nuvens da Terra

**Validação pendente** · [Roadmap](../roadmap.md) · [Documentação](../README.md)

**Próxima tarefa** — O [atlas](../../static/assets/earth-clouds.png) e os [testes de nuvens](../../tests/earth-clouds.cjs) já existem. Medir o custo da renderização em GPU real conforme a etapa 6.

O alvo de comparação é `terra.jpg` na raiz do projeto, com 512 × 512 pixels. Fixar câmera, zoom, rotação, tempo meteorológico e iluminação antes de capturar a referência no jogo. Usar uma segunda captura do Pacífico para evitar ajustar o algoritmo a um único hemisfério.

> Este plano registra a proposta original. Os caminhos em `static/*.js` indicam arquivos gerados. Consulte o [mapa dos módulos](../tecnica/arquitetura.md) e edite os fontes em `src/rendering/planets/`.

## 1. Substituir a frente simétrica por máscaras de sistemas individuais

Em `static/planet-renderer.js`, o ramo terrestre de `uType == 1.` calcula `across` usando `abs(cloudFlow.z)` e depois calcula `frontal = exp(-across*across)`. Isso favorece duas faixas em latitudes espelhadas. O trecho entre `cloudFlow` e `cloud*=uAir` é o ponto de substituição. Preservar o cálculo anterior de terreno, gelo e oceano.

Criar `tools/bake-earth-clouds.cjs` para produzir `static/assets/earth-clouds.png`, um atlas equiretangular RGB de 2048 × 1024, com três máscaras independentes entre 0 e 255. A primeira versão pode ser reproduzida offline com uma semente fixa. Definir os centros, orientação, raio angular e intensidade dos sistemas em uma lista no gerador. Avaliar os sistemas sobre vetores unitários. Para cada centro C, construir eixos tangentes E e N por produto vetorial com um eixo auxiliar que não seja paralelo a C, projetar o ponto P nesses eixos e restringir a avaliação à vizinhança de C. Isso permite atravessar a emenda de longitude sem cortar a formação.

| Canal | Construção no gerador | Resultado procurado em terra.jpg |
|---|---|---|
| R, nuvens baixas | Dentro de manchas oceânicas irregulares, distribuir células de Voronoi com centros perturbados. Modular a densidade pela distância à borda de cada célula e abrir clareiras com ruído de baixa frequência. | Bancos separados por canais de oceano visível. |
| G, frentes e convecção profunda | No plano tangente, traçar arcos finitos com curvas de Bézier. Amostrar a distância à curva e aplicar exp(−d²/largura²). Afinar as extremidades e somar núcleos compactos em posições espaçadas ao longo do arco. Para sistemas ciclônicos, enrolar a extremidade polar ao redor de um centro. | Uma frente austral com cabeça, corpo e cauda, de largura variável. |
| B, cirros | Partir das proximidades dos núcleos de G. Alongar as coordenadas na direção local do vento, aplicar ruído anisotrópico e reduzir a densidade ao longo da cauda. | Fios que saem das formações densas e deixam a costa aparecer. |

Usar uma composição orbital observada como referência para curvatura, escala e distribuição. Se usar uma climatologia mensal MODIS, aplicar a fração de cobertura apenas como peso para distribuir centros. Uma média mensal perde o contorno de uma tempestade individual. [NASA, fração mensal de nuvens](https://science.nasa.gov/svs/monthly-cloud-fraction-aquamodis/)

## 2. Transportar o atlas até o shader

1. Em `build_offline.cjs`, localizar a escrita de `planet-assets.js`. Ler o novo PNG ao lado de `earthImage`, convertê-lo em data URI e acrescentar a chave `earthClouds` ao objeto que já contém `earth` e `surfaces`. Manter o cálculo de `waterBits` alimentado exclusivamente por `earth-geography.png`.
2. Em `PlanetRenderer`, junto à criação de `this.texture` e ao carregamento de `ORBITA_PLANET_ASSETS.earth`, criar uma textura separada, inicializada com um texel preto. Carregar `earthClouds` com a mesma convenção vertical de `uEarth`. Usar REPEAT no eixo S, CLAMP_TO_EDGE em T, filtragem linear e mipmaps. As duas dimensões propostas são potências de dois.
3. Declarar `uniform sampler2D uEarthClouds;`, registrá-lo na tabela de localizações em `PlanetRenderer` e associá-lo à unidade 4 em `draw`, antes do `drawArrays`. As unidades 0 a 3 já aparecem no caminho de desenho. Recriar a textura no caminho de inicialização após perda de contexto e ignorar callbacks de uma textura substituída.
4. Enquanto o atlas carrega, usar o bloco procedural existente como fallback. No teste GLES, fornecer o atlas e associar explicitamente o novo sampler. Deixá-lo com o valor padrão 0 faria o teste ler a geografia como densidade de nuvens.

## 3. Amostrar, movimentar e compor

Em `static/planet-renderer.js`, extrair uma função GLSL terrestre. Reaproveitar `shockCloudCoordinate(b, compression, clearing)` antes de qualquer amostragem e passar o resultado por `weatherCoordinate`. Converter o vetor unitário para UV com a orientação verificada na textura da Terra. Amostrar R e G com a mesma coordenada para preservar a relação entre banco e frente. Para B, aplicar uma pequena rotação diferencial cujo ângulo depende de `uWeatherTime` e latitude. Usar o relógio de `PlanetRenderer.weatherTime`, inclusive nas comparações. Uma frequência extra de detalhe só deve contribuir quando seu comprimento projetado passar de dois pixels, usando `uPixelSize` para fazer a transição gradual.

O trecho abaixo especifica a composição. Os coeficientes são valores iniciais de ajuste visual. `densidade` contém os três canais amostrados, normalizados entre zero e um.

```glsl
float resposta = max(0.0, uAir) * (1.0 + 1.8 * compression)
               * (1.0 - clamp(clearing, 0.0, 1.0));
vec3 tau = densidade * vec3(1.2, 3.5, 0.45) * resposta;
vec3 alfa = vec3(1.0) - exp(-tau);
float transmissao = exp(-dot(tau, vec3(1.0)));
color = mix(color, vec3(0.90, 0.94, 0.97), alfa.r);
color = mix(color, vec3(0.99, 0.99, 0.98), alfa.g);
color = mix(color, vec3(0.95, 0.97, 1.00), alfa.b);
```

Guardar `alfa` e `transmissao` até terminar o acabamento do solo. Na primeira integração, localizar o segundo bloco terrestre que desenha baixios e ondulações costeiras, perto de `float coast`, e aplicar a composição depois do acabamento do terreno e do brilho oceânico, antes da névoa atmosférica. Assim a costa e o reflexo já compostos são atenuados uma única vez pela cobertura. Remover a antiga mistura branca e o antigo fator `(1.0-cloud)` no brilho se ele já estiver por baixo das nuvens. Conferir a ordem dos efeitos de impacto para que material ejetado acima da atmosfera continue visível. A cor das nuvens independe de `dot(world,uLight)`. O relevo aparente vem de densidade, transparência e sobreposição.

## 4. Acrescentar paralaxe somente onde a câmera consegue resolvê-la

Com raio projetado de cerca de 230 pixels na referência, uma camada a 10 km acima de uma Terra de raio 6371 km acrescenta aproximadamente 0,36 pixel ao raio do disco. Priorizar a estrutura das máscaras nessa escala. Para o zoom próximo, calcular por camada a interseção do raio da câmera com esferas de raio relativo `1 + h/6371`, começando com h de 2, 7 e 11 km. Com origem O, direção unitária D e raio R no mesmo referencial, resolver `t² + 2 dot(O,D)t + dot(O,O) − R² = 0`. Escolher a primeira interseção visível à frente da câmera, normalizar O + tD e amostrar o canal correspondente. Combinar de trás para frente. Integrar esse cálculo antes do retorno antecipado de atmosfera em `if(hit.w < -90.)` para incluir o estreito trecho de nuvem que se projeta além da superfície. Usar o mesmo cálculo de câmera, inclinação e rotação do terreno. Ativar a diferença de altura suavemente em função do tamanho projetado. Nas qualidades reduzidas, amostrar os três canais no raio da superfície.

## 5. Atender a vista sem WebGL

Em `PlanetRenderer.draw`, o ramo `if(!this.available)` retorna false para uma Terra comum e deixa o desenho para o chamador. Introduzir ali o caminho terrestre antes desse retorno. Disponibilizar o carregamento dos pixels do mapa e do atlas também quando a inicialização WebGL falhar. Renderizar a um canvas auxiliar em resolução limitada. Para cada pixel interno ao disco, reconstruir a normal visível, aplicar a transformação inversa da vista e da rotação, buscar a geografia e compor os três canais com a mesma equação de alfa. Projetar o resultado com o mesmo centro, raio e zoom da chamada. Reutilizar o buffer e invalidá-lo quando mudar a orientação, o zoom, a atmosfera, o impacto ou o instante meteorológico quantizado. Preservar a ordem existente de detritos atrás e à frente do globo e dos equipamentos orbitais. Retornar true quando a Terra já tiver sido desenhada para evitar sobreposição pelo chamador.

## 6. Verificar cada etapa

Primeiro, capturar cada canal como escala de cinza, tempo congelado, e girar a câmera pelos dois polos e pela longitude de emenda. Depois, renderizar a composição e comparar com a referência no mesmo enquadramento. A frente precisa terminar antes de completar o paralelo, as células precisam ter clareiras e os cirros devem manter costas parcialmente visíveis. Capturar também dois quadros com câmera fixa e tempos meteorológicos diferentes para verificar deslocamento das nuvens sem deslocamento do solo.

Adicionar ao teste de renderização três casos com câmera, semente e tempo fixos. Com atlas preto, a saída deve reproduzir a Terra limpa. Com atlas conhecido e atmosfera zero, a contribuição das nuvens deve desaparecer. Com densidade alta em G, a costa deve perder contraste sob a formação. Incluir a mesma cena com WebGL desabilitado. Medir p50 e p95 do tempo por quadro antes e depois no mesmo dispositivo e resolução. Meta inicial proposta para o globo de referência: aumento de até 10% no p95, medido após aquecimento. Se ultrapassar, medir primeiro o custo da segunda leitura para cirros e da paralaxe.

Executar a partir da raiz após implementar:

```bash
node build_offline.cjs
node tests/cloud-shock.cjs
node tests/planet-renderer.cjs
node tests/comparison.cjs
node tests/standalone.cjs
bash tests/gpu-render.sh /tmp/orbita-terra-nuvens
```

Abrir o HTML reconstruído com rede desativada. Conferir a Terra nas vistas principal, superfície, laboratório, comparação e Canvas 2D, inclusive após impacto. Repetir com o Sol em direções opostas para verificar a iluminação integral. Atualizar a prévia e o README com a captura do resultado aprovado.
