# Filtros do catálogo galáctico

Objetivo de 02/01/2027 — Encontrar sistemas por características da estrela e de seus planetas. Consulte o [manual](../manual/README.md#filtros-do-catalogo).

- [x] Compartilhar a estimativa de rochosos e gasosos entre o índice e a criação do sistema.
- [x] Combinar classe espectral, contagem, tipos e texto antes da paginação.
- [x] Conferir mudança de filtros, ausência de resultados, retorno à primeira página e limpeza na interface simulada.

O índice usa os registros originais. A ausência de planetas cadastrados não permite concluir que uma estrela não tenha planetas. Sagittarius A* permanece na busca livre. O filtro de quantidade exata de oito planetas encontrou Sol e KOI-351.

Verificações em Node.js com [testes da busca](../../tests/responsibilities.cjs) e [interface simulada](../../tests/ui-earth.cjs), além de tipagem e lint.

Concluído. As 59 suítes de `node tests/run.cjs` passaram após a reconstrução. Não há etapa pendente neste plano. A interface foi verificada sem abrir navegador.
