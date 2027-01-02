# Documentação do Galaxy Simulator

[Início](../README.md) · [Manual completo](manual/README.md) · [Roadmap](roadmap.md)

## Jogar

| Interesse | Onde começar |
| --- | --- |
| Ajustar valores | [Barras de ajuste](manual/README.md#barras-de-ajuste) · [Histórico](historico/barras-de-ajuste.md) |
| Rastros orbitais | [Amostragem](tecnica/arquitetura.md#rastros-orbitais) · [Histórico](historico/rastros-orbitais.md) |
| Explorar sistemas | [Filtros do catálogo](manual/README.md#filtros-do-catalogo) · [Navegação e tempo](manual/README.md#navegação-e-tempo) · [Criar e substituir corpos](manual/README.md#criar-e-substituir-corpos) |
| Experimentar com estrelas | [Laboratório Estelar](manual/README.md#laboratório-estelar) · [Sistema binário](manual/README.md#sistema-binário) · [Sistemas múltiplos](manual/README.md#sistemas-múltiplos) · [Energia e temperatura](manual/README.md#energia-e-temperatura) · [Efeitos e histórico](manual/README.md#efeitos-e-histórico-dos-mundos) · [Lançamentos](manual/README.md#lançar-corpo-contra-a-estrela) · [Dois sóis e anã marrom](manual/README.md#dois-sóis-e-anã-marrom) · [Quilonova em órbita livre](manual/README.md#quilonova) · [Supernova](manual/README.md#provocar-supernova) · [Buracos negros](manual/README.md#buracos-negros-e-captura-de-matéria) |
| Investigar colisões | [Mira no globo](manual/README.md#escolher-onde-um-asteroide-ou-cometa-cai) · [Pós-impacto](manual/README.md#acompanhar-o-pós-impacto) · [Galeria de Gênese](images/genese.html) |
| Acompanhar a evolução de um mundo | [Ambiente e terraformação](manual/README.md#ambiente-e-terraformação) · [Vida e tecnologia](manual/README.md#vida-população-e-tecnologia) |

## Entender o simulador

- [Publicação no GitHub Pages](tecnica/arquitetura.md#publicação-no-github-pages) · [Histórico da configuração](historico/publicacao-no-github-pages.md)

- [Arquitetura](tecnica/arquitetura.md) acompanha uma colisão da interface ao motor e indica onde alterar e testar cada camada.
- [Unidades](tecnica/unidades.md) explica as conversões na física, nos controles e nos cenários salvos.
- [Energia estelar](astronomia/energia-estelar.md) explica a radiação incidente, o fluxo absorvido, a evolução das superfícies e as frentes de supernova.
- [Quilonova](astronomia/quilonova.md) descreve a aproximação orbital, o remanescente, a curva de luz e os dados de GW170817.
- [Buracos negros](astronomia/buracos-negros.md) apresenta os critérios de captura, os limites do modelo de acreção e as fontes científicas.
- [Desempenho](tecnica/desempenho.md) orienta o uso do painel de diagnóstico e a comparação com as [medições de referência](desempenho-referencia.json).
- [Exoplanetas](astronomia/exoplanetas.md) descreve os sistemas selecionados originalmente. [Catálogo expandido](astronomia/catalogo-expandido.md) registra a consulta à NASA, os critérios de seleção e as aproximações.

## Acompanhar o desenvolvimento

Consulte o [roadmap](roadmap.md) para ver os planos e as próximas tarefas. As [instruções do projeto](../AGENTS.md) orientam alterações no código e na documentação.
O [plano de redução do download](planos/reducao-do-download.md) acompanha o tamanho do HTML único para jogar offline.


O [guia de consultas no Graphify](tecnica/consultas-graphify.md) descreve o leitor e seus testes. O [histórico da otimização](historico/consultas-graphify.md) reúne as medições.

O [histórico da entrada atmosférica](historico/entrada-atmosferica.md) registra os testes de aproximação. A [revisão visual](historico/revisao-visual.md) reúne decisões e capturas anteriores. As [imagens e demonstrações](images/) incluem comparações entre versões. A regra atual preserva planetas, luas e anéis inteiramente iluminados.
