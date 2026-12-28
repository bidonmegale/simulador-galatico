> A seleção curada abaixo foi preservada. O catálogo completo agora tem 4.783 sistemas e 6.330 corpos planetários extrasolares. Veja [a expansão e seus critérios](catalogo-expandido.md).

# Sistemas extrasolares exploráveis

Consulta original: 03/11/2026. Ampliação: 04/11/2026 (19 sistemas, 52 planetas). Amostra educativa de soluções publicadas; não é um censo completo nem uma previsão de efemérides. O arquivo `data/star_catalog.json` conserva parâmetros, proveniência e separação entre grandezas medidas, mínimas e estimadas.

| Hospedeira | Planetas incluídos | Fonte |
| --- | --- | --- |
| Proxima Centauri | Proxima Centauri d, Proxima Centauri b | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/overview/Proxima%20Cen) |
| Pollux | Pollux b · Thestias | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/overview/HD%2062509) |
| Hamal | Hamal b | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/overview/alf%20Ari) |
| Algieba | Algieba A b | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/overview/gam%201%20Leo) |
| Kochab | Kochab b | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/overview/bet%20UMi) |
| 51 Pegasi | 51 Pegasi b · Dimidium | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/overview/51%20Peg) |
| 55 Cancri | 55 Cancri e · Janssen, 55 Cancri b, 55 Cancri c, 55 Cancri f, 55 Cancri d | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/overview/55%20Cnc) |
| TRAPPIST-1 | TRAPPIST-1 b, TRAPPIST-1 c, TRAPPIST-1 d, TRAPPIST-1 e, TRAPPIST-1 f, TRAPPIST-1 g, TRAPPIST-1 h | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/overview/TRAPPIST-1) |
| Kepler-186 | Kepler-186 b, Kepler-186 c, Kepler-186 d, Kepler-186 e | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/overview/Kepler-186) |
| HD 209458 | HD 209458 b · Osiris | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/overview/HD%20209458) |
| TOI-700 | TOI-700 b, TOI-700 c, TOI-700 e, TOI-700 d | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/overview/TOI-700) |
| LHS 1140 | LHS 1140 c, LHS 1140 b | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/overview/LHS%201140) |
| Kepler-10 | Kepler-10 b, Kepler-10 c, Kepler-10 d | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/overview/Kepler-10) |

| GJ 1214 | GJ 1214 b | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/overview/GJ%201214) |
| GJ 436 | GJ 436 b | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/overview/GJ%20436) |
| HD 189733 | HD 189733 b | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/overview/HD%20189733) |
| HD 219134 | HD 219134 b, HD 219134 c, HD 219134 d, HD 219134 h | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/overview/HD%20219134) |
| Kepler-11 | Kepler-11 b, Kepler-11 c, Kepler-11 d, Kepler-11 e, Kepler-11 f, Kepler-11 g | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/overview/Kepler-11) |
| Kepler-20 | Kepler-20 b, Kepler-20 e, Kepler-20 c, Kepler-20 f, Kepler-20 g, Kepler-20 d | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/overview/Kepler-20) |

Cinco hospedeiras já existiam: Proxima Centauri, Pollux, Hamal, Algieba e Kochab. Na primeira ampliação, cinco foram adicionadas ao catálogo estelar com coordenadas e distâncias do arquivo NASA. TRAPPIST-1 usa paralaxe de 80,2123 mas do [SIMBAD](https://simbad.cds.unistra.fr/simbad/sim-basic?Ident=TRAPPIST-1); sua posição no arquivo NASA é a referência angular usada. Posições são aproximadas e não incorporam movimento próprio individual.

Fontes adicionais: [Lee et al. (2011), Hamal](https://arxiv.org/abs/1104.4431), [Han et al. (2010), Algieba](https://arxiv.org/abs/0911.0968), [NASA Science, Kochab b](https://science.nasa.gov/exoplanet-catalog/beta-ursae-minoris-b/), [NASA Science, HD 209458 b](https://science.nasa.gov/exoplanet-catalog/hd-209458-b/). O conjunto de TRAPPIST-1 segue Agol et al. (2021), acessível nas referências de sua página no arquivo.

## Como ler os dados

As massas estão em Terras, raios em Terras, semieixos em UA e períodos em dias. Massas mínimas não são medições da massa verdadeira: a simulação usa o limite publicado como aproximação dinâmica. Raios ausentes usam um raio de Júpiter para gigantes ou densidade terrestre para rochosos; massas ausentes usam densidade terrestre. O inspetor identifica esses casos.

Luminosidades, parâmetros estelares arredondados e ambientes iniciais servem ao modelo educativo. Planos coplanares, fases escolhidas para visualização, rotação, cores e texturas são ilustrativos. As órbitas começam no periastro, em um referencial baricêntrico, e passam a ser integradas pelo motor existente. Não são posições reais na data atual. Nos saltos longos, vale a aproximação orbital já documentada no README. Apenas o destino ativo evolui; os demais ficam suspensos.

Não se infere presença de vida, água ou atmosfera da zona habitável. Sem luas inventadas e sem anéis inventados. Toda a superfície permanece iluminada; os contrastes de textura não representam sombras solares.

## Limites por sistema

- **Proxima Centauri:** Proxima c é candidata e não foi incluída.
- **Pollux:** Solução planetária publicada; o sinal de velocidade radial também é discutido em estudos de atividade estelar.
- **Hamal:** Parâmetros de Lee et al. (2011).
- **Algieba:** Solução de descoberta de Han et al. (2010). Apenas a primária A é simulada; a companheira estelar não foi incluída.
- **Kochab:** Massa mínima obtida por velocidade radial.
- **51 Pegasi:** Massa de Cont et al. (2026); sem companheiros candidatos.
- **55 Cancri:** Apenas os cinco planetas da primária A; a estrela B e seus planetas não são simulados.
- **TRAPPIST-1:** Conjunto de massas e raios de Agol et al. (2021). Órbitas iniciais circulares aproximadas.
- **Kepler-186:** Amostra dos quatro planetas internos. Kepler-186 f está marcado como controverso no arquivo e não foi incluído. Massas estimadas com densidade terrestre.
- **HD 209458:** Gigante quente observado em trânsito.

A ampliação acrescenta três hospedeiras, com coordenadas equatoriais J2000, distâncias e magnitudes do NASA Exoplanet Archive. TOI-700 segue Gilbert et al. (2023), com massas estimadas por densidade terrestre e luminosidade aproximada de 0,0229 Sóis. LHS 1140 segue Cadieux et al. (2024), com luminosidade aproximada de 0,00398 Sóis. Kepler-10 usa soluções arredondadas de Bonomo et al. (2023, 2025); a massa de d é mínima e seu raio é estimado. A luminosidade adotada é 1,004 Sóis. As órbitas iniciais são circulares, exceto Kepler-10 d (e = 0,19). Nenhum desses ambientes representa detecção de vida ou oceanos.

## Prévia histórica

![Materiais dos dez sistemas, iluminados por inteiro](../images/exoplanetas.svg)

Globos produzidos pelo shader real do jogo, via EGL/GLES. A imagem anterior à ampliação mostra o primeiro planeta dos dez sistemas originais; não é uma observação astronômica.

## Segunda ampliação de 04/11/2026

Seis novas hospedeiras e 19 planetas da tabela composta `pscomppars` do NASA Exoplanet Archive. Luminosidades foram convertidas de log10 para Sóis. Classes espectrais ausentes de Kepler-11 e Kepler-20 não foram inventadas. Cada planeta conserva parâmetros originais, indicadores de limite e referências em `source_parameters`. A tabela composta reúne referências distintas, sem ajuste dinâmico conjunto.

HD 219134 f e g foram excluídos por controvérsia. O raio limitado de HD 219134 d e os raios calculados de HD 219134 h e Kepler-20 g usam aproximações educativas. A massa de d é limite inferior; h e Kepler-20 g usam massa mínima. Kepler-11 g e Kepler-20 e/f têm limites superiores de massa: suas massas são estimadas por densidade terrestre, com limites originais preservados nos metadados. HD 189733 inclui somente a primária. Nenhuma atmosfera ou composição é inferida dessas estimativas.

Para acomodar planetas grandes de baixa densidade, a classificação educativa de atmosfera gigante também abrange raios de pelo menos 15.000 km e densidades inferiores a 3.000 kg/m³. Essa escolha habilita o modelo atmosférico do laboratório e não constitui medição de composição.
