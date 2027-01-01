# Preferência explícita do usuário: planetas sem sombras

Esta instrução vale também para futuros experimentos em que uma IA tenha autonomia para explorar e melhorar o jogo.

- Manter planetas, luas e anéis inteiramente visíveis e iluminados em qualquer orientação.
- Não adicionar ou restaurar lado noturno escurecido, terminador solar, sombreamento dos hemisférios ou sombras projetadas entre planetas, luas e anéis.
- Não escurecer as superfícies para aumentar o realismo ou o contraste. Autonomia para melhorar gráficos não autoriza mudar essa preferência.
- Aplicar a mesma regra nas vistas principal, de superfície, do laboratório, de comparação e na alternativa sem WebGL.
- Preservar cores e contrastes próprios dos materiais, texturas, crateras e efeitos de impacto; não confundir essas características com um hemisfério artificialmente escurecido.
- Somente uma solicitação explícita posterior do usuário pode alterar esta decisão.

Ao alterar a renderização, reconstruir `index.html` e executar os testes pertinentes. Manter README e prévias coerentes com a iluminação sem sombras.

# Testes no navegador

- Execute testes no navegador somente quando o usuário pedir explicitamente esse tipo de teste na tarefa atual. Isso inclui testes manuais, Playwright, Chrome sem interface gráfica e verificações visuais ou de desempenho que abram um navegador.
- Pedidos genéricos para testar, validar ou executar a suíte completa e itens de verificação dos planos não autorizam testes no navegador. Sem pedido explícito, prossiga com os testes pertinentes fora do navegador, sem pedir confirmação.
- A suíte `node tests/run.cjs` continua valendo para refatorações. Reserve `npm run test:browser` e `node tests/browser.cjs` para pedidos explícitos.

# Legibilidade e manutenção

- Escreva o código-fonte para leitura humana. Use nomes descritivos e indique unidades quando houver conversões. Reserve abreviações para índices locais e notação matemática clara.
- Separe cálculos, atualização de estado e interface em funções com responsabilidades claras. Comente hipóteses físicas, limites numéricos e decisões que o código sozinho não explica.
- Use Prettier 3 com a configuração do projeto nos arquivos já formatados. Em arquivos antigos, separe a reformatação ampla de mudanças funcionais para facilitar a revisão.
- Edite os módulos JavaScript em `src/` e use `import` e `export` explícitos. A montagem com Rollup gera os scripts de `static/`. Para preparar um ambiente novo, execute `npm ci`.
- Mantenha as regras de física e domínio independentes da interface e do navegador. O [guia de arquitetura](docs/tecnica/arquitetura.md) descreve as entradas e os testes de cada camada.
- Mantenha a compactação nos artefatos gerados. Edite os fontes e reconstrua os arquivos derivados com `node build_offline.cjs`.
- Ao refatorar, preserve as interfaces públicas e os cenários salvos. Execute os testes pertinentes e verifique o conjunto completo com `node tests/run.cjs`.

# Graphify

- Use a [skill Graphify](.agents/skills/graphify/SKILL.md) sem esperar um pedido explícito. Consulte o grafo em `graphify-out/graph.json` para localizar funcionalidades e entender as dependências entre módulos.
- Antes de refatorar ou alterar a arquitetura, use o grafo para identificar quem chama o código afetado e quais módulos e testes precisam de revisão. Confirme as relações nos fontes, especialmente as chamadas dinâmicas.
- Após mudanças relevantes nos fontes, testes ou ferramentas, atualize o grafo com `/graphify . --update` e confira se as alterações aparecem nas consultas. Se o grafo estiver ausente, gere-o na primeira tarefa que precisar dele.
- Ao gerar ou atualizar o grafo, inclua o código embutido em `static/index.html` e os shaders em `src/`. Exclua dependências de terceiros, pacotes gerados e cópias de distribuição para evitar duplicações.

# Organização dos dados

- Guarde em `data/` os catálogos, perfis, parâmetros e estados iniciais em JSON do simulador.
- Mantenha configurações específicas de ferramentas, cenários de teste e manifestos de recursos junto aos respectivos componentes.

# Documentação e planos

- Mantenha na raiz apenas os arquivos Markdown `README.md` e `AGENTS.md`. O primeiro orienta quem joga e quem desenvolve. Este arquivo registra as regras permanentes do projeto.
- Antes de iniciar uma melhoria, consulte o [roadmap](docs/roadmap.md) e procure um plano existente em `docs/planos/`. Para novos arquivos, use nomes em português, minúsculos, sem acentos e separados por hífens.
- Registre no plano o objetivo, o estado atual, a próxima tarefa, as etapas, os critérios de conclusão e os testes executados. Marque uma tarefa depois de conferir o resultado. Atualize o roadmap quando mudar o progresso.
- Descreva o comportamento disponível no [manual](docs/manual/README.md), as decisões de implementação em `docs/tecnica/` e as fontes científicas em `docs/astronomia/`. Prefira links a repetir explicações.
- Ao concluir um plano, incorpore as informações permanentes ao guia correspondente e mova o registro para `docs/historico/`. Preserve decisões, limitações e evidências de teste.
- Guarde prévias em `docs/images/`. Ao mover documentos, atualize o [índice](docs/README.md), os links relativos e as referências em ferramentas e dados. Confira os destinos e as âncoras.
