# Fusão de estrelas de nêutrons e quilonova

[Colisão em órbita livre](../manual/README.md#quilonova) · [Implementação](../tecnica/arquitetura.md#quilonova) · [Energia estelar](energia-estelar.md#frentes-e-consequências)

## Da espiral ao contato

Uma binária compacta perde energia orbital ao emitir ondas gravitacionais. Para duas massas pontuais em órbita circular, a aproximação de quadrupolo de Peters dá `da/dt = −K/a³`, com `K = (64/5) G³ m₁ m₂ (m₁ + m₂) / c⁵`. Aqui, `a` é a distância entre os centros, `G` é a constante gravitacional e `c` é a velocidade da luz. As [notas da Universidade de Maryland sobre ondas gravitacionais](https://pages.astro.umd.edu/~mcmiller/teaching/astr680/lecture25.pdf#page=2) apresentam a equação para órbitas excêntricas e o caso circular.

No [modelo da bancada](../../src/domain/stars/kilonova.js), cada estrela tem raio de 12 km. O intervalo até o contato é `(a⁴ − acontato⁴) / (4K)`, em segundos com as grandezas em SI. A frequência dominante das ondas é o dobro da frequência orbital, `√(G (m₁ + m₂) / a³) / π`. Para 1,4 e 1,3 M☉, o trecho de 96 a 24 km dura cerca de 348 ms. A frequência estimada sobe de 203 para 1.621 Hz.

O filme reduz o número de voltas e amplia o tempo até o contato. As cristas desenhadas indicam a fase. A aproximação perde precisão perto da fusão e não calcula a forma de onda relativística, a deformabilidade da matéria nuclear ou a hidrodinâmica do choque. Na órbita livre do sistema, o motor continua newtoniano. A quilonova ali requer contato físico.

## Massa e remanescente

A bancada substitui o corpo central por um par hipotético no mesmo referencial. O saldo da fusão é `m₁ + m₂ − massa ejetada`. O perfil inicial deixa 2,65 M☉ no centro e ejeta 0,05 M☉. Em uma colisão livre, o jogo ejeta 2% da massa do par, com teto de 0,05 M☉. A ejeção é simétrica no referencial do baricentro. O cálculo despreza recuo e a massa equivalente à energia perdida em ondas e neutrinos.

O jogo adota **2,3 M☉** como limite ilustrativo. Acima dele, o resultado é um buraco negro. Até esse valor, resta uma estrela de nêutrons. O destino real depende da equação de estado, da rotação e da evolução do remanescente. A [análise das colaborações LIGO e Virgo sobre o remanescente de GW170817](https://ligo.org/science-summaries/GW170817PostMergerLong/) discute essa incerteza.

## Duas componentes de luz

O decaimento radioativo de núcleos formados pela captura rápida de nêutrons aquece o material ejetado. A matéria pobre em lantanídeos deixa a luz escapar antes. Na componente mais opaca, uma parte maior da emissão sai no infravermelho próximo. A [revisão de Metzger](https://arxiv.org/abs/1910.01617) explica essa evolução. O vermelho na tela também representa o infravermelho.

O [ajuste de Cowperthwaite e colaboradores para GW170817](https://arxiv.org/abs/1710.05840) inspirou as massas e velocidades do perfil de referência. O jogo mantém as frações ao variar a ejeção. Os tempos e potências de pico são parâmetros de uma curva didática.

| Componente | Massa com ejeção de 0,05 M☉ | Velocidade | Tempo até o pico | Potência no pico |
| --- | --- | --- | --- | --- |
| Azul | 0,01 M☉ | 0,3 c | 0,55 dia | 4,7 × 10³⁴ W |
| Vermelha | 0,04 M☉ | 0,1 c | 3,5 dias | 6 × 10³³ W |

Para cada componente, a [curva de luminosidade](../../src/domain/stars/kilonova-light.js) usa `L(t) = Lp q x exp(1 − x)`, com `q = √(massa ejetada / 0,05 M☉)` e `x = t / (q tp)`. Os valores de referência de `Lp` e `tp` estão na tabela. Assim, a duração e a altura dos picos crescem com a raiz da massa e a energia integrada cresce proporcionalmente à massa. O jogo encerra a luz após `60 × q` dias. Com a ejeção inicial, a soma em 0,6 dia vale cerca de 4,92 × 10³⁴ W. O gráfico exibe luminosidades em unidades solares e usa escala logarítmica.

## Chegada aos mundos

A distância `d` entre cada mundo e a fusão fica fixada na emissão. A luz começa a chegar em `d/c`. O fluxo transitório é `L(t − d/c) / (4πd²)`, com a idade medida desde a fusão. O jogo integra essa curva separadamente da luz das estrelas. O gás continua emitindo mesmo que o remanescente seja um buraco negro.

A 1 UA, o início da luz e as duas frentes de matéria chegam em aproximadamente **8,32, 27,72 e 83,17 minutos**, respectivamente. Cada frente deposita energia uma vez, conforme sua fração de massa e velocidade. A [resposta da superfície e da atmosfera](energia-estelar.md#frentes-e-consequências) usa a aproximação cinética clássica e os mesmos fatores de acoplamento do laboratório. A distribuição sobre os mundos é isotrópica. As caudas e os ventos polares são uma ilustração e a direção da câmera não muda o fluxo recebido.
