Contexto:
Estou desenvolvendo um jogo que simula a galaxia, no qual o jogador
pode provocar colisões planetárias. Quero melhorar o realismo da colisão
por etapas. Esta é a ETAPA 1: o efeito de maré na aproximação.

Cenário: colisão entre planetas

Objetivo:
Adicione o efeito de maré durante a aproximação, desde
~3 raios planetários de distância até o instante anterior ao contato.

Comportamento desejado:
1. Deformação: cada planeta se alonga ao longo do eixo que liga os dois
   centros (formato de bola de futebol americano). O alongamento cresce
   conforme a distância diminui, proporcional a (massa do outro corpo) / d³.
2. Intensidade: depende da razão de massas. O corpo menor deforma mais e
   pode ultrapassar o limite de Roche e começar a se desprender.
3. Aquecimento: o atrito interno gera aquecimento progressivo. Reflita isso
   na cor/brilho da superfície (do tom normal para vermelho incandescente).
4. Efeitos na superfície: tremores, rachaduras e vulcanismo crescentes,
   com intensidade ligada à força de maré.
5. Atmosfera e oceanos: são puxados em direção ao outro planeta,
   formando um "bojo" no lado voltado para ele.
6. Suavidade: transições contínuas, sem saltos visuais, com a intensidade
   escalando com a proximidade.

Requisitos técnicos:
- Calcule a força de maré a partir da física (diferença de gravidade entre
  o lado próximo e o lado distante), não por valores fixos.
- Deixe parâmetros ajustáveis (rigidez do planeta, fator de alongamento
  máximo, distância de início do efeito).
- Não altere as etapas seguintes (contato atmosférico, impacto, fragmentação).
