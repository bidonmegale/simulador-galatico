# Roadmap do Galaxy Simulator

[Documentação](README.md) · [Funcionalidades disponíveis](manual/README.md)

[Entrada atmosférica de meteoros](historico/entrada-atmosferica.md) concluída com aquecimento e [cauda de plasma](images/cauda-meteoros.png) na trajetória do próprio meteoro, sem desacelerar a simulação.

Revisão de 02/01/2027. As contagens refletem as tarefas marcadas em cada plano. Elas não estimam o tempo restante.

| Plano | Estado | Tarefas concluídas | Próximo passo |
| --- | --- | --- | --- |
| [Sistemas estelares múltiplos no catálogo](planos/sistemas-estelares-multiplos.md) | Gliese 667 com dois planetas em C. Cadastro por JSON de pares com planetas em A e trios com planetas em C | 7 de 8 no piloto | Avaliar Sirius, Gamma Cephei e Gliese 667 e concluir a revisão do zoom e do céu de Alfa Centauri antes de ampliar a amostra. |
| [Auditoria de multiplicidade](astronomia/catalogo-expandido.md#auditoria-de-multiplicidade) | [Duplos e trinos](planos/duplos-e-trinos-a-configurar.md) e [quádruplos e superiores](planos/quadruplos-e-superiores-a-configurar.md) separados por sistema | Triagem inicial concluída | Conferir as divergências antes dos [casos sem contagem](planos/multiplicidade-a-investigar.md). |
| [Redução do download](planos/reducao-do-download.md) | HTML único de 32,36 MB, redução de 40,7% sem perdas | 9 de 13 | Avaliar outros formatos sem perdas e validar offline no navegador quando solicitado. |
| [Laboratório Estelar](planos/laboratorio-estelar.md) | Etapa 6 em andamento, com edição individual das estrelas de sistemas múltiplos | 38 de 47 | Adicionar combustível à estrela selecionada, apagá-la e reacendê-la artificialmente. |
| [Arquitetura](planos/arquitetura.md) | Etapas 8 e 10 em aberto | 29 de 37 | Testar a compatibilidade de cenários salvos antes de alterar a persistência. |
| [Entrada no Sistema Solar](planos/desempenho.md) | Programa estelar separado, validação em hardware pendente | 15 de 23 | Repetir a medição no computador em que a primeira entrada leva 10 segundos. |
| [Nuvens da Terra](planos/nuvens-terra.md) | Validação pendente | Sem checklist | Medir o percentil 95 do tempo de quadro em GPU real e conferir a meta de aumento máximo de 10%. |
| [Nuvem de detritos](planos/nuvem-de-detritos.md) | Revisão pendente | Sem checklist | Comparar as capturas de Marte contra a Terra e verificar se é possível seguir um fragmento do contato à órbita. |

## O que já existe

- A [barra de tempo](manual/README.md#navegação-e-tempo) acompanha a velocidade efetiva e bloqueia o ajuste manual durante o tempo adaptativo.

- O [Laboratório Estelar](manual/README.md#laboratório-estelar) abre automaticamente ao aproximar a câmera da estrela central na visão de um sistema com uma estrela.

- [Filtros do catálogo galáctico](manual/README.md#filtros-do-catalogo) por classe espectral, quantidade e tipos de planetas. Os filtros Duplo e Trino mostram uma linha por sistema. [Registro dos testes](historico/filtros-do-catalogo.md).

- [Rastros orbitais em alta velocidade](historico/rastros-orbitais.md) com posições intermediárias dos planetas até 365 dias/s na vista geral.

- [Correntes de maré](manual/README.md#buracos-negros-e-captura-de-matéria) com perda gradual de massa de planetas e luas, queda direta, espirais e dissipação após a ruptura na órbita e na bancada.

- [Publicação automática no GitHub Pages](historico/publicacao-no-github-pages.md) da edição portátil após os testes unitários na `main`.

- As [barras de ajuste](manual/README.md#barras-de-ajuste) cobrem os campos numéricos do jogo. Massa e raio de corpos comuns, propriedades das estrelas companheiras e composição dos meteoros têm ajustes vinculados. [Registro dos testes](historico/barras-de-ajuste.md).
- O [início da colisão Lua–Terra](planos/desempenho.md#nitidez-no-início-da-colisão) preserva o detalhe da superfície em fusão mesmo após uma aproximação lenta.

- O contato entre duas estrelas de nêutrons em órbita livre pode gerar uma [quilonova](manual/README.md#quilonova). O [ensaio com um par hipotético](tecnica/arquitetura.md#quilonova) foi retirado do menu.
- Na Gênese, [Dois sóis e Anã marrom](manual/README.md#dois-sóis-e-anã-marrom) permitem comparar uma fusão com uma passagem próxima. A prévia indica a velocidade, a energia do contato e a temperatura resultante. Na passagem, a companheira continua no sistema. [Testes dos encontros](../tests/stellar-encounters.cjs).
- Na bancada, é possível ampliar um [par](manual/README.md#sistema-binário) para um [sistema múltiplo](manual/README.md#sistemas-múltiplos), acompanhar cada órbita e comparar o fluxo de todas as estrelas. Após uma colisão dirigida de A e B, é possível restaurar o grupo e depois o sistema original. [Testes de gravidade mútua e persistência](../tests/stellar-multiple.cjs).
- As [consultas no Graphify](tecnica/consultas-graphify.md) usam um índice local e trechos de fonte. O [benchmark](historico/consultas-graphify.md) registra a redução de 62,77% na entrada para a pergunta sobre propriedades estelares.
- [Efeitos e histórico dos mundos](manual/README.md#efeitos-e-histórico-dos-mundos) mostra a chegada da radiação e da matéria, as mudanças na superfície, a fuga orbital e as consequências para a vida. Os [testes](../tests/stellar-effects.cjs) conferem a persistência das mudanças e dos cinturões.
- [Energia e temperatura](manual/README.md#energia-e-temperatura) mostra o fluxo de cada fonte, a energia acumulada e a curva de aquecimento ou resfriamento de planetas e luas. [Teste com duas fontes e reabertura do cenário](../tests/stellar-energy.cjs).
- Em [Sistema binário e múltiplo](manual/README.md#sistema-binário), estrelas de nêutrons e buracos negros podem integrar o grupo. O cenário permite acumular 1 bilhão de anos em saltos de até 10 milhões. O painel acompanha o [tipo atual](astronomia/energia-estelar.md#ajustes-da-sequência-principal) e a [perda de massa e a resposta da estrela](astronomia/buracos-negros.md#alimentação-contínua). A bancada estima mudanças de trajetória, órbita, escape, colisão, vento estelar, transbordamento e [captura de matéria](manual/README.md#buracos-negros-e-captura-de-matéria). [Testes de previsão e integração](../tests/stellar-binary.cjs).
- O tempo adaptativo acompanha [órbitas binárias e múltiplas](manual/README.md#sistema-binário) na bancada e na vista orbital. Uma volta circular em destaque leva pelo menos 24 segundos reais.

- O [Laboratório Estelar](manual/README.md#laboratório-estelar) mostra os dados da estrela à esquerda, oferece barras de massa, raio, temperatura e luminosidade com margem para ajustes independentes e reúne o relatório e os controles em **Dados e ajustes da estrela**, acima de **Gênese · colisão estelar**. A [supernova](manual/README.md#provocar-supernova) pode ser disparada diretamente ou no próximo impacto. A [onda de choque](images/explosao-estelar.png) e a [nebulosa](images/nebulosa-estelar.png) acompanham a intensidade escolhida. Os [testes estelares](../tests/stellar.cjs) cobrem essas intervenções.
- O [diagnóstico de desempenho](tecnica/desempenho.md) e as medições de referência estão disponíveis. Para investigar a demora de entrada, registre também o navegador, a GPU e a resolução da máquina afetada.
- O [atlas de nuvens](manual/README.md#atlas-de-nuvens-terrestres) tem [gerador](../tools/bake-earth-clouds.cjs) e [testes](../tests/earth-clouds.cjs). O plano original cita arquivos gerados e uma referência local que não acompanha o repositório.
- Os testes de [dinâmica](../tests/debris.cjs) e [renderização dos detritos](../tests/debris-visuals.cjs) ajudam a verificar as mudanças. Os critérios visuais do plano ainda precisam de comparação cena a cena.

## Como atualizar

Registre cada verificação no plano correspondente, com a data, o comando executado e o resultado. Atualize a tabela quando concluir uma tarefa ou mudar o próximo passo. Para um plano novo, inclua objetivo, estado atual, etapas com caixas de seleção, critérios de conclusão e próxima tarefa.

Ao concluir o trabalho, atualize o manual e os guias afetados. Mova o plano para o [histórico](historico/) e mantenha o link no [índice](README.md).
