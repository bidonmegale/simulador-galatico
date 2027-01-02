# Sistemas estelares múltiplos no catálogo

[Roadmap](../roadmap.md) · [Catálogo expandido](../astronomia/catalogo-expandido.md)

## Objetivo e estado em 02/01/2027

Permitir que quem explora uma estrela descubra suas companheiras, entenda a hierarquia orbital e saiba quais corpos participam da simulação. O primeiro piloto abrange somente Alfa Centauri. O piloto está implementado e aguarda aprovação humana. [Como abrir as vistas](../manual/README.md#alfa-centauri) · [Parâmetros e limites](../astronomia/catalogo-expandido.md#alfa-centauri).

O [catálogo](../../data/star_catalog.json) contém 4.898 registros estelares e 4.783 registros de sistemas planetários. Essas contagens não medem a multiplicidade. A [montagem do mapa](../../src/rendering/galaxy/catalog.js) associa planetas por identificador de hospedeira. A entrada de Alfa Centauri abre os cinco corpos na mesma simulação 3D do Laboratório Estelar. A primeira versão com uma prévia separada foi substituída após avaliação do usuário.

Em Alfa Centauri, Rigil Kentaurus (A, `hyg-named-3`) e Toliman (B, `hyg-named-20`) têm coordenadas idênticas após arredondamento. Próxima (C, `simbad-proxima-centauri`) tem os planetas d e b. O [estudo da órbita de Próxima](https://arxiv.org/abs/1611.03495) fundamenta a hierarquia (A+B)+C. As posições arredondadas do mapa são inadequadas para inicializar a órbita interna.

Em 02/01/2027, o usuário relatou pulsação na órbita externa e falta de ajuste de tempo na entrada. A revisão usa o [baricentro local e o relógio adaptativo](../tecnica/arquitetura.md#sistemas-binários). Em Node, o teste comparou 161 pontos da curva a cada dia durante dez dias simulados, com deslocamento inferior a 0,001 UA. A interface simulada verificou o avanço do relógio na entrada, a pausa e o retorno a 35 dias/s ao desligar o ajuste. Passaram as 61 suítes de `node tests/run.cjs`, a verificação de tipos, ESLint e Prettier. Sem teste no navegador nesta revisão.

**Revisão do tempo em 02/01/2027.** O usuário informou que o trio parecia parado quando b e d limitavam o relógio na visão geral. A entrada agora usa 400 dias/s e os controles chegam a 1.000 dias/s. A visão geral considera a ampliação de A+B e a aproximação de Próxima reduz o ritmo quando os planetas ficam visíveis. O usuário testou e aprovou o ritmo desta versão.

O teste de interface em Node verificou o movimento de ambos os marcadores em dois segundos, a pausa e a desaceleração perto de Próxima. Em 150 ms de relógio simulado, o motor avançou 60 e 150 dias nos dois ajustes. O teste de persistência reabriu o cenário a 1.000 dias/s.

**Próxima tarefa** — Concluir a avaliação do restante do roteiro abaixo e registrar o parecer.

## Piloto de Alfa Centauri

- [x] Conferir os três registros, os planetas e a limitação documentada.
- [x] Registrar a hierarquia e as fontes de Alfa Centauri. Preservar a compatibilidade com cenários salvos e a regeneração do catálogo.
- [x] Permitir buscar o trio e cada componente, selecionar A e B separadamente e alternar entre a visão geral, o par e os planetas de Próxima. Indicar a escala de cada vista.
- [x] Explicitar quais corpos participam da simulação. Avaliar a dinâmica nas duas escalas usando a bancada de múltiplas. Para simular as órbitas, verificar massas e estados orbitais na mesma época e testar separação, período e conservação de energia.
- [x] Testar os vínculos, a busca, a ausência de duplicatas e a abertura de cenários antigos. Conferir que os demais sistemas permaneceram inalterados. Documentar as limitações e preparar uma versão para avaliação.
- [x] Enquadrar hospedeiras conforme os planetas do cenário, com zoom, pinça, seletor e tempo adaptativo.
- [x] Projetar estrelas distantes na cena e no Observatório conforme as posições, a rotação e a câmera, inclusive em grupos do laboratório.
- [ ] Obter aprovação humana explícita da versão avaliada e registrar a decisão abaixo.

## Roteiro de avaliação humana

1. Buscar o sistema trino, usar **Explorar Alfa Centauri** e conferir se A, B e Próxima aparecem juntas na cena 3D.
2. Selecionar A e B individualmente e voltar à visão do trio sem perder a referência de escala.
3. Aproximar o zoom sobre Próxima. Conferir b e d com A e B ao fundo, girar a câmera e afastar até voltar ao trio.
4. Abrir o Observatório em um dos planetas. Acompanhar o céu durante a rotação, pausar e usar **Reenquadrar**. Comparar a separação das companheiras com **Escala real**.

**Decisão pendente.** Registrar versão, data, responsável, parecer e ajustes solicitados. Se houver pedidos de mudança, corrigir apenas Alfa Centauri e reapresentar a versão. Os testes técnicos não substituem a aprovação humana.

## Expansão após aprovação

Somente após a aprovação explícita do piloto, iniciar a auditoria dos demais sistemas e planejar a replicação em lotes. Conferir os vínculos físicos em fontes astronômicas, distinguir componentes ausentes de registros de luz combinada e identificar planetas que orbitam um par. Preservar as particularidades de cada sistema.

## Verificações

Em 02/01/2027, consulta ao Graphify e leitura do JSON com Node confirmaram os registros e a associação planetária. A comparação com a versão anterior confirmou que o único acréscimo ao JSON foi o bloco `alpha_centauri`. O motor reabriu um cenário gerado sem esse bloco com Próxima, d e b.

- `node tests/run.cjs` passou nas 61 suítes. O [teste do piloto](../../tests/centauri.cjs) conferiu os alvos de A e B e comparou 101 amostras de cada órbita com a bancada. A revisão 3D também verifica a energia dos cinco corpos durante dez dias, a reabertura do cenário e um salto de cem anos.
- Na revisão 3D, `node build_offline.cjs` reconstruiu o jogo. Passaram os testes de Alfa Centauri, galáxia, responsabilidades e interface simulada, além do TypeScript, ESLint e Prettier nos arquivos alterados.
- Em Node com DOM simulado, a busca por `sistema trino` retornou um destino. As três estrelas tiveram alvos de clique separados dentro da cena em 1440 × 900, 390 × 844 e 320 × 640. Na menor largura os limites de clique de A e B se tocam.
- Na revisão do zoom, [testes do céu](../../tests/stellar-sky.cjs) cobriram uma dupla e um trio com hospedeiras diferentes, referência circumbinária, movimento, projeção, distância e escala real. O DOM simulado confirmou o acesso pela roda e pelo botão. Uma verificação adicional nos três tamanhos de tela confirmou a mudança de posição do par no Observatório após 1% de uma rotação e seu reenquadramento.
- Nenhum navegador foi aberto. A avaliação visual e de uso continua pendente.
