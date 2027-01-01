# Unidades do simulador

O estado orbital guarda posição em UA, velocidade em UA/dia, massa em massas solares e raio em km. O relógio conta dias. [units.js](../../src/core/physics/units.js) define os fatores compartilhados. Ao ler ou gravar um cenário, preserve essas unidades.

## Onde converter

| Entrada ou saída | Regra | Consumidores |
| --- | --- | --- |
| Massa terrestre | Multiplique por `EARTH_MASS_IN_SOLAR_MASSES` na entrada e divida na apresentação. | Criação, exoplanetas, navegação e massa ejetada |
| Companheira estelar | Os perfis recebem massa em M☉, raio em R☉ e temperatura em K. Multiplique o raio por `SOLAR_RADIUS_KM` ao criar o corpo. A energia do choque usa kg e m/s. | [Sistema binário](arquitetura.md#sistemas-binários) e [encontros na Gênese](arquitetura.md#encontros-de-estrelas-na-gênese) |
| Distância | Divida km por `KM_PER_AU` para obter UA. Multiplique UA por `METERS_PER_AU` para obter metros. | Órbitas de luas, contatos, projeção de detritos e fluxo estelar |
| Velocidade | Use `kmPerSecondToAuPerDay` na entrada e `auPerDayToKmPerSecond` na saída. Para energia em joules use `auPerDayToMetersPerSecond` com massa em kg. | Lançamentos, fusão, aquecimento no retorno de detritos e relatórios |
| Propagação da luz e da matéria | `LIGHT_KM_PER_SECOND` vale 299.792,458 km/s. Calcule o tempo em segundos com a distância em km e divida por `SECONDS_PER_DAY` para obter dias. | [Supernova](../astronomia/energia-estelar.md#frentes-e-consequências) e [quilonova](../astronomia/quilonova.md#chegada-aos-mundos) |
| Tempo | Multiplique anos julianos por `DAYS_PER_JULIAN_YEAR` e dias por `SECONDS_PER_DAY`. O calendário UTC usa `MILLISECONDS_PER_DAY`. | Saltos, replay, civilizações, expedições e migração do relógio |
| Energia incidente por área | Multiplique o fluxo em W/m² pelos segundos do intervalo. Acumule em J/m² e divida por 10⁶ para exibir MJ/m². | [Energia estelar](../astronomia/energia-estelar.md) e histórico dos mundos |
| Ângulo | Use `degreesToRadians` antes da trigonometria e `radiansToDegrees` na saída. | Elementos orbitais, mira, coordenadas de superfície e câmera |
| Distância interestelar | Multiplique parsecs por `LIGHT_YEARS_PER_PARSEC`, arredondado a 3,26156. | Mapa e duração das expedições |

## Referências e aproximações

- Os [parâmetros do JPL](https://ssd.jpl.nasa.gov/astro_par.html) dão 149 597 870 700 m por UA, 86 400 s por dia, 365,25 dias por ano juliano e G de 6,67430 × 10⁻¹¹ m³/(kg·s²). O calendário civil segue as datas UTC e inclui anos bissextos.
- A [resolução B3 da IAU](https://arxiv.org/abs/1510.07674) fornece o raio solar nominal de 695 700 km e a luminosidade nominal de 3,828 × 10²⁶ W. Para a Terra usamos o [raio médio](https://ssd.jpl.nasa.gov/planets/phys_par.html) arredondado a 6 371 km. A constante de [Stefan–Boltzmann](https://physics.nist.gov/cgi-bin/cuu/Value?sigma) está em W/(m²·K⁴).
- O integrador preserva o valor histórico de `G` em UA³/(massa solar·dia²). A razão Terra/Sol de 3,0034896 × 10⁻⁶ aproxima a razão dos parâmetros gravitacionais. Recalcular esses valores com a massa solar arredondada de 1,98847 × 10³⁰ kg alteraria as órbitas. A classificação de planetas mantém o limiar local baseado em 5,972 × 10²⁴ kg por Terra.
- Em [parameters.js](../../src/domain/planets/parameters.js), os nomes históricos `G`, `MSUN` e `AU` indicam valores em SI. Em [contact.js](../../src/domain/collisions/contact.js), `G` é orbital e `AU` está em km. Prefira nomes com unidades em código novo.

## Limites e ajustes

A velocidade permitida nos controles e salvamentos é de 0,1 a 365 dias simulados por segundo real, definida em [validateSimulationSpeed](../../src/core/validation.js). O tempo de resfriamento da rocha segue os limites de `parameters.js`, compartilhados pelo modelo e pela validação. A taxa de viagem das expedições fica em [interstellar.js](../../src/domain/planets/interstellar.js). A rotação visual acelerada da galáxia fica em [coordinates.js](../../src/rendering/galaxy/coordinates.js).

Execute `node tests/units.cjs` para conferir os fatores e repetir o cenário de referência. Uma Terra a 1 UA começa com velocidade de (0, 29,78, −0,1) km/s. Após um ano juliano, o fluxo médio esperado é 1 362,001748 W/m². O teste usa os valores anteriores à refatoração com tolerância relativa de 10⁻¹² no cenário e 2 × 10⁻¹⁵ nas conversões.
