# Roadmap do Galaxy Simulator

[Documentação](README.md) · [Funcionalidades disponíveis](manual/README.md)

Revisão de 27/12/2026. As contagens refletem as tarefas marcadas em cada plano. Elas não estimam o tempo restante.

| Plano | Estado | Tarefas concluídas | Próximo passo |
| --- | --- | --- | --- |
| [Laboratório Estelar](planos/laboratorio-estelar.md) | Etapas 1 e 2 concluídas | 15 de 48 | Implementar a etapa 3, com supernovas e colapso cinematográfico. |
| [Arquitetura](planos/arquitetura.md) | Etapas 8 e 10 em aberto | 29 de 37 | Testar a compatibilidade de cenários salvos antes de alterar a persistência. |
| [Entrada no Sistema Solar](planos/desempenho.md) | Medição pendente | 0 de 23 | Medir a primeira entrada no computador em que a espera chegou a quase 40 segundos. |
| [Nuvens da Terra](planos/nuvens-terra.md) | Validação pendente | Sem checklist | Medir o percentil 95 do tempo de quadro em GPU real e conferir a meta de aumento máximo de 10%. |
| [Nuvem de detritos](planos/nuvem-de-detritos.md) | Revisão pendente | Sem checklist | Comparar as capturas de Marte contra a Terra e verificar se é possível seguir um fragmento do contato à órbita. |

## O que já existe

- O [Laboratório Estelar](manual/README.md#laboratório-estelar) já permite transformar a estrela e lançar corpos. Os [testes estelares](../tests/stellar.cjs) cobrem essas intervenções.
- O [diagnóstico de desempenho](tecnica/desempenho.md) e as medições de referência estão disponíveis. Para investigar a demora de entrada, registre também o navegador, a GPU e a resolução da máquina afetada.
- O [atlas de nuvens](manual/README.md#atlas-de-nuvens-terrestres) tem [gerador](../tools/bake-earth-clouds.cjs) e [testes](../tests/earth-clouds.cjs). O plano original cita arquivos gerados e uma referência local que não acompanha o repositório.
- Os testes de [dinâmica](../tests/debris.cjs) e [renderização dos detritos](../tests/debris-visuals.cjs) ajudam a verificar as mudanças. Os critérios visuais do plano ainda precisam de comparação cena a cena.

## Como atualizar

Registre cada verificação no plano correspondente, com a data, o comando executado e o resultado. Atualize a tabela quando concluir uma tarefa ou mudar o próximo passo. Para um plano novo, inclua objetivo, estado atual, etapas com caixas de seleção, critérios de conclusão e próxima tarefa.

Ao concluir o trabalho, atualize o manual e os guias afetados. Mova o plano para o [histórico](historico/) e mantenha o link no [índice](README.md).
