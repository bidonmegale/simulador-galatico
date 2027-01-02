# Catálogo expandido

Consulta em 16/11/2026 ao [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/), tabela pscomppars, através do [serviço TAP oficial](https://exoplanetarchive.ipac.caltech.edu/docs/TAP/usingTAP.html). A tabela combina referências diferentes por parâmetro; não fornece uma solução dinâmica conjunta.

Foram recebidos 6.470 registros de 4.862 hospedeiras. Adicionados 6.277 planetas em 4.763 sistemas. Preservados 20 sistemas curados, incluindo J1407b hipotético. Totais: 4.898 estrelas no JSON (mais o Sol no motor), 4.783 sistemas extrasolares, 6.330 corpos planetários extrasolares. Os oito planetas solares são adicionais.

Exclusões por registro: 55 pertencentes a hospedeiras já curadas, 53 controversos, 36 sem posição/distância ou massa estelar utilizável, 43 sem massa e raio planetários utilizáveis, 6 sem órbita utilizável. Não foram inventadas posições. A seleção não é o catálogo completo de todas as estrelas ou de todos os planetas conhecidos.

## Reprodução

Envie ao endpoint `https://exoplanetarchive.ipac.caltech.edu/TAP/sync` os parâmetros `format=json` e `query` com o SQL abaixo; salve a resposta JSON. O download é uma etapa de manutenção, nunca executada pelo jogo.

```sql
select hostname,pl_name,ra,dec,sy_dist,sy_vmag,st_spectype,st_mass,st_rad,st_lum,st_teff,pl_orbsmax,pl_orbper,pl_bmasse,pl_bmassprov,pl_rade,pl_orbeccen,pl_controv_flag,pl_bmasselim,pl_radelim,pl_rade_reflink,pl_bmasse_reflink,discoverymethod,disc_year,sy_snum from pscomppars order by hostname,pl_name
```

Importe com `python3 tools/expand-catalog.py arquivo.json` e reconstrua com `node build_offline.cjs`. Python só é necessário para essa manutenção opcional; o jogo permanece independente e offline. IDs novos usam hash estável do nome da hospedeira; sistemas existentes não são sobrescritos. Metadados brutos de cada planeta estão em `source_parameters`; contagens e motivos de exclusão em `expansion_metadata`.

## Aproximações explícitas

- Massas mínimas são usadas como massas dinâmicas. Limites de massa/raio não são tratados como medidas. Valores de relações massa–raio e referências CALCULATED_VALUE são identificados como estimados.
- Quando a massa falta, usa-se R³ para R < 1,6 Terras, 2,7 × R^1,3 para R < 8, ou 317,83 massas terrestres acima disso. Raio ausente: raiz cúbica da massa abaixo de 10 Terras; acima, inversão da relação anterior limitada a 11,209 Terras. São aproximações de jogo, sem inferência de composição.
- Sem raio estelar, adota-se M^0,8. Sem luminosidade catalogada, calcula-se R² × (T/5772)^4 ou, sem temperatura, M^3,5. Unidades solares. Cada sistema afetado informa a aproximação.
- Sem semieixo ou período, aplica-se a terceira lei de Kepler ao outro parâmetro. Excentricidade ausente recebe zero, explicitamente indicada. Interseções com a estrela são rejeitadas.
- Posições de referência ICRS são convertidas para coordenadas cartesianas, sem movimentos próprios. Com exceção de [Alfa Centauri](#alfa-centauri), os cenários planetários do catálogo começam com uma estrela central; fases, planos orbitais, rotação e ambientes são ilustrativos. Parâmetros compostos podem produzir interações instáveis em evoluções longas.
- IDs e dados dos sistemas curados são preservados. Uma hospedeira só reaproveita outra estrela existente sem sistema quando direção e distância concordam dentro dos limites documentados no importador.

## Navegação e validação

Busca por estrela, planeta, designação ou classe espectral; páginas de 80 itens. Índice de sistemas evita varreduras repetidas na montagem da lista. Rótulos limitados por tamanho de tela preservam legibilidade, com prioridade para a seleção e o Sol.

`tests/catalog-expansion.cjs` abre todos os sistemas novos, verifica IDs, fontes, limites, semieixos e separação estelar, avança um pequeno intervalo e verifica salvar/carregar. Isso não certifica estabilidade de longo prazo. A suíte antiga mantém testes mais extensos nos sistemas curados. Planetas, luas e anéis permanecem integralmente iluminados, sem sombras.

## Alfa Centauri

A associação gravitacional de Próxima ao par AB foi estudada por [Kervella et al. (2017)](https://arxiv.org/abs/1611.03495). Para inicializar a simulação adotamos as tabelas 8 e 10 de [Akeson et al. (2021)](https://arxiv.org/pdf/2104.10086). O período interno é de 79,762 anos e o externo é estimado em 511 mil anos, com incerteza de −30 mil a +41 mil anos. A época de referência é 2019,5. Para o periastro externo somamos aproximadamente 278 mil anos a essa época. A fase resultante é aproximada.

O [catálogo](../../data/star_catalog.json) conserva as posições HYG e SIMBAD do mapa e a massa de Próxima usada no cenário planetário. O modelo calcula os semieixos a partir das massas e dos períodos. A inclinação, o nó ascendente e o argumento do periastro orientam cada órbita no espaço. As fases estelares são estimadas para a época de início do cenário. Os planos e as fases dos planetas continuam ilustrativos.

A integração contínua inclui os cinco corpos. Saltos longos usam a aproximação por órbitas relativas do Laboratório Estelar. O enquadramento do trio amplia a separação visual interna, portanto use a ficha dos corpos para consultar distâncias físicas.

A vista próxima usa as posições das estrelas na simulação. A câmera pode ampliar a separação de fontes próximas na tela. A opção **Escala real** mantém a separação angular. Brilho e cores são representações visuais. A rotação adotada para os planetas é ilustrativa, portanto o céu do Observatório não é uma previsão observacional para uma data específica.
