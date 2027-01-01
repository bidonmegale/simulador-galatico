# Redução do download do Galaxy Simulator

[Roadmap](../roadmap.md) · [Arquitetura](../tecnica/arquitetura.md) · [Desempenho de entrada](desempenho.md)

## Objetivo e estado atual

Entregar diretamente **um único arquivo HTML**. O jogador baixa o arquivo e abre com dois cliques para jogar offline, sem extração, instalação, servidor ou downloads adicionais.

A [montagem portátil](../../tools/offline-html.cjs) gera `dist/index.html` com **32.357.028 bytes**, economia de **22.242.090 bytes (40,7%)**. O arquivo ainda não foi publicado. A meta preliminar de 20 MB fica 12.357.028 bytes abaixo do resultado. Mesmo sem os demais componentes, os mapas já excedem a meta. O limite de regressão da montagem passa a 32.500.000 bytes, com margem para pequenas mudanças no código.

**Próxima tarefa** — comparar outros formatos sem perdas antes de reavaliar a meta de 20 MB. A validação offline no navegador depende de pedido explícito.

## Medições de referência

Em 01/01/2027, na revisão `6d81a28`, cada MB corresponde a 1.000.000 bytes.

| Componente | Tamanho no arquivo |
| --- | ---: |
| 19 superfícies e um mapa de nuvens em Base64 | 38,88 MB |
| Demais dados, código e interface | 15,72 MB |
| **HTML completo** | **54,60 MB** |

Na referência, os mapas ocupavam 71,2% do HTML. Com os demais componentes no tamanho inicial, sobrariam apenas 4,28 MB para os mapas. Por isso, o plano também avalia o catálogo e os scripts repetidos. A medida de sucesso é o tamanho do arquivo salvo pelo jogador, mesmo que o servidor comprima a transferência.

## Comparação dos formatos em Base64

Cada linha inclui a tag do bloco e a URL de dados em Base64, em bytes. A montagem compara o original com PNG de filtragem adaptativa e WebP sem perdas. Os 20 mapas mantiveram dimensões e todos os valores RGB. Nenhum tinha canal alfa. A geografia da Terra e a máscara de água dos impactos continuam usando o PNG original.

| Mapa | Original | PNG otimizado | WebP | Economia |
| --- | ---: | ---: | ---: | ---: |
| earthClouds | 1804945 | 1740009 | 1531366 | 273579 |
| Lua | 2441373 | 2600129 | 1770010 | 671363 |
| Mercúrio | 2686449 | 2857589 | 1967490 | 718959 |
| Vênus | 755861 | 941805 | 729366 | 26495 |
| Titan | 437629 | 487029 | 374886 | 62743 |
| Marte | 2654105 | 2709841 | 2101354 | 552751 |
| Júpiter | 3008397 | 3072549 | 2438354 | 570043 |
| Saturno | 1829733 | 1884201 | 1530650 | 299083 |
| Urano | 526985 | 606361 | 385350 | 141635 |
| Netuno | 547273 | 625649 | 498262 | 49011 |
| Io | 2126629 | 2204193 | 1727070 | 399559 |
| Europa | 3278865 | 3378529 | 2527450 | 751415 |
| Ganymede | 2647297 | 2856297 | 1975002 | 672295 |
| Callisto | 3021933 | 3146701 | 2237330 | 784603 |
| Enceladus | 2025877 | 2207125 | 1474070 | 551807 |
| Tethys | 1998841 | 2174877 | 1569382 | 429459 |
| Dione | 1979857 | 2180269 | 1605870 | 373987 |
| Rhea | 2170533 | 2365865 | 1778778 | 391755 |
| Iapetus | 1022541 | 1129265 | 905262 | 117279 |
| Triton | 1916137 | 2044449 | 1467958 | 448179 |
| Total | 38881260 | 41212732 | 30595260 | 8286000 |

O catálogo e os dois workers somavam 12.868.610 bytes de JavaScript. Em Base64, gzip ocupou 1.935.084 bytes e deflate 1.935.036. Escolhemos gzip pela verificação CRC do conteúdo, com custo de 48 bytes. A leitura local usa `DecompressionStream` antes de executar cada script na ordem original.

Em três processos novos por formato no Node 24, a mediana para decodificar e comparar os três textos foi de 121 ms com gzip e 116 ms com deflate. A variação mediana de memória residente entre início e fim foi de 52,5 MB e 54,5 MB, respectivamente. Essas medidas isolam a leitura dos dados e não estimam o pico de memória ou o tempo total de abertura no navegador.

## Substituição do Base64 nos mapas

Os 20 arquivos WebP somam 22.944.960 bytes antes da conversão em texto. A tabela compara apenas o conteúdo codificado, sem tags nem prefixos de URL.

| Representação | Bytes |
| --- | ---: |
| Base64 | 30.593.304 |
| Pares de 91 caracteres ASCII | 28.194.230 |
| Pares de 94 caracteres ASCII | 28.033.966 |
| Pares ASCII e caracteres UTF-8 de dois bytes | 27.568.310 |

Com a [codificação escolhida](../tecnica/arquitetura.md#texturas-da-edição-portátil), os blocos completos caíram de 30.595.260 para 27.570.581 bytes. Incluindo o novo código, o HTML passou de 35.380.153 para 32.357.028 bytes, uma economia adicional de 3.023.125 bytes (8,5%). O catálogo e os workers continuam em gzip com Base64.

A conversão acrescenta trabalho na primeira solicitação de cada mapa. O navegador também pode usar mais memória para guardar texto Unicode. Essas diferenças ainda precisam ser medidas no navegador. Mesmo eliminando todo o custo de representar os WebP em texto, os arquivos binários sozinhos já ultrapassariam 20 MB.

## Etapa 1 — Medir a edição portátil

- [x] Gerar o HTML independente e medir seu tamanho.
- [x] Identificar e medir os 20 blocos de texturas incorporados pelo [gerador](../../tools/planet-textures.cjs).

## Etapa 2 — Reduzir os recursos incorporados

- [x] Comparar PNG otimizado e WebP sem perdas por mapa, incluindo o custo da representação em Base64. Preservar os originais para regeneração.
- [x] Verificar dimensões, canais, transparência e igualdade dos pixels decodificados. Preservar os dados de terra e água usados nos impactos e os canais das nuvens.
- [x] Medir alternativas de compactação interna do catálogo e dos scripts dos workers com leitura local. Conferir a equivalência dos dados e o impacto no tempo de abertura e na memória.
- [x] Integrar as melhores opções verificadas e medir novamente. Se o resultado exceder 20 MB, documentar o menor tamanho obtido sem perda e reavaliar a meta antes de reduzir a qualidade.
- [x] Comparar alternativas ao Base64 nos 20 mapas, verificar a recuperação dos arquivos e medir o HTML completo.

## Etapa 3 — Validar e distribuir o HTML

- [x] Automatizar a medição de `dist/index.html` e detectar regressões em relação aos 54.599.118 bytes iniciais. Atualizar o limite conforme os ganhos confirmados.
- [x] Executar `npm run check`, reconstruir a edição portátil e verificar cenários salvos, catálogos, impactos, nuvens e ausência de dependências externas para jogar.
- [ ] Somente a pedido explícito do usuário, testar no navegador o arquivo baixado sem rede. Conferir a entrada no Sistema Solar, a aproximação de Terra, Marte, Júpiter e luas e as vistas principal, de superfície, laboratório, comparação e alternativa sem WebGL.
- [ ] Preparar o download direto do HTML com créditos acessíveis offline. Após publicação autorizada, conferir se o link baixa o arquivo completo, comparar os bytes com a montagem e destacar o link no [README](../../README.md).

## Etapa 4 — Reduzir o repositório de desenvolvimento

- [ ] Medir separadamente histórico, prévias e artefatos gerados. A pasta `.git` local ocupava 832 MiB em disco e fica fora do HTML.
- [ ] Propor como evitar duplicações sem quebrar links, a abertura pela raiz ou a montagem em uma instalação limpa. Qualquer reescrita do histórico exige autorização específica.

## Critérios de conclusão

O jogador recebe apenas o HTML e consegue jogar offline. Registrar o tamanho final, o resultado frente à meta de 20 MB e as verificações realizadas. Preservar os sistemas, corpos, experimentos, cenários salvos, créditos, detalhes visuais e iluminação integral de planetas, luas e anéis, sem sombras. A análise do repositório pode avançar em paralelo.

## Verificações executadas

Em 01/01/2027, `npm run build -- --portable` e `node tests/standalone.cjs` passaram. A medição de `dist/index.html` confirmou 54.599.118 bytes, dos quais 38.881.260 correspondem aos blocos de texturas. A abertura em navegador permanece pendente.

Na branch `reducao-download-sem-perdas`, `npm run check` passou, incluindo os testes de cenários salvos, catálogos, impactos e nuvens. Duas montagens com `npm run build -- --portable` produziram o mesmo tamanho de 35.380.153 bytes. Uma conferência independente com Pillow e gzip no arquivo final confirmou os 20 mapas pixel a pixel e os três scripts byte a byte. A inspeção estática não encontrou scripts ou folhas de estilo externos. Ainda falta testar a execução no navegador sem rede.

Após substituir o Base64 dos mapas, `npm run build -- --portable` gerou 32.357.028 bytes e `npm run check` passou nas 58 suítes. O teste de carregamento recuperou os pixels originais dos 20 mapas. Uma comparação direta entre as duas edições portáteis confirmou a igualdade byte a byte dos WebP. O analisador HTML do Python preservou o texto dos 20 blocos e a conversão de ida e volta passou nas 65.536 combinações de dois bytes.
