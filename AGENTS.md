# Preferência explícita do usuário: planetas sem sombras

Esta instrução vale também para futuros experimentos em que uma IA tenha autonomia para explorar e melhorar o jogo.

- Manter planetas, luas e anéis inteiramente visíveis e iluminados em qualquer orientação.
- Não adicionar ou restaurar lado noturno escurecido, terminador solar, sombreamento dos hemisférios ou sombras projetadas entre planetas, luas e anéis.
- Não escurecer as superfícies para aumentar o realismo ou o contraste. Autonomia para melhorar gráficos não autoriza mudar essa preferência.
- Aplicar a mesma regra nas vistas principal, de superfície, do laboratório, de comparação e na alternativa sem WebGL.
- Preservar cores e contrastes próprios dos materiais, texturas, crateras e efeitos de impacto; não confundir essas características com um hemisfério artificialmente escurecido.
- Somente uma solicitação explícita posterior do usuário pode alterar esta decisão.

Ao alterar a renderização, reconstruir `Abrir Galaxy Simulator.html` e executar os testes pertinentes. Manter README e prévias coerentes com a iluminação sem sombras.

# Legibilidade e manutenção

- Escreva o código-fonte para leitura humana. Use nomes descritivos e indique unidades quando houver conversões. Reserve abreviações para índices locais e notação matemática clara.
- Separe cálculos, atualização de estado e interface em funções com responsabilidades claras. Comente hipóteses físicas, limites numéricos e decisões que o código sozinho não explica.
- Use Prettier 3 com a configuração do projeto nos arquivos já formatados. Em arquivos antigos, separe a reformatação ampla de mudanças funcionais para facilitar a revisão.
- Edite os módulos JavaScript em `src/` e use `import` e `export` explícitos. A montagem com Rollup gera os scripts de `static/`. Para preparar um ambiente novo, execute `npm ci`.
- Mantenha as regras de física e domínio independentes da interface e do navegador. O guia em `docs/arquitetura.md` descreve as entradas e os testes de cada camada.
- Mantenha a compactação nos artefatos gerados. Edite os fontes e reconstrua os arquivos derivados com `node build_offline.cjs`.
- Ao refatorar, preserve as interfaces públicas e os cenários salvos. Execute os testes pertinentes e verifique o conjunto completo com `node tests/run.cjs`.
