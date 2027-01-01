# Diagnóstico e comparação de desempenho

Abra o jogo e acrescente `?diagnostico=1` ao endereço, depois de `.html`. Remova o parâmetro e recarregue para desligar. A opção vale também na edição portátil. Ela fica fora do salvamento.

O painel atualiza a cada meio segundo e mostra a média das últimas 120 observações de cada métrica. Um traço indica ausência de amostras. O FPS deriva do intervalo entre quadros. O desenho mede o tempo da função de renderização na CPU, incluindo eventuais esperas pelo driver. A GPU pode continuar trabalhando depois do retorno. A física mede cada chamada de integração e a cópia mede exclusivamente a clonagem completa no retorno de `LocalSimulation.request()`. O jogo pode consultar o motor várias vezes por quadro ou desenhar vários quadros entre consultas. Por isso os tempos não se somam diretamente.

Os detritos contam os corpos com o campo `debris`, já incluídos no total. As estrelas visíveis vêm da cena galáctica. Efeitos decorativos dos shaders ficam fora da contagem. ΔE/E usa a referência de energia do motor, redefinida após edições e fusões. Uma colisão pode dissipar energia.

## Primeira entrada em um sistema

Durante o primeiro desenho da visão geral, o renderizador solicita os 13 mapas de terreno de 128 × 64 já incorporados ao pacote local. Antes de compilar cada programa de superfícies ou colisões, verifica se todos chegaram à GPU. Nesse caso, omite do código enviado ao driver a geração procedural que o albedo dos mapas substitui. A Terra, as atmosferas, os anéis, os pequenos corpos e os efeitos de impacto mantêm seus cálculos. Na primeira entrada com WebGL 2 e o pacote completo, o primeiro desenho usa apenas o material das estrelas. Planetas e luas passam a compartilhar o programa de exploração em todas as escalas. O tamanho do pixel determina o detalhe visível. Assim, o driver deixa de compilar o terreno duas vezes para a navegação.

Os programas de exploração e de impacto são vinculados antes dos dois desenhos de preparação. Uma única sincronização confirma os dois desenhos antes de liberar os controles. A colisão continua com seu programa próprio. O WebGL 1, a restauração do contexto e os pacotes incompletos conservam a visão geral original.

Se uma imagem estiver pendente ou ausente, o programa conserva a geração procedural. Se o driver rejeitar a variante menor, o renderizador tenta a completa. A chegada tardia de um mapa atualiza a textura sem recompilar. O detalhe de alta resolução continua sob demanda. A restauração do WebGL refaz a preparação com os recursos do novo contexto.

Para comparar entradas, use o [plano de desempenho](../planos/desempenho.md). Separe as medições das suítes de teste, sobretudo com renderização por software.

## Primeira colisão planetária

Durante um impacto gigante, a superfície e a pluma compartilham o mesmo recorte. Para evitar que a ampliação da pluma deixe o magma pixelado, o renderizador preserva a resolução do recorte até 768 pixels de lado, respeitando a resolução solicitada pela vista. Esse piso pode aumentar o tempo de quadro em GPUs lentas. A aproximação e os meteoros continuam com o ajuste adaptativo anterior.

Use uma aba nova para que o contexto WebGL ainda não tenha desenhado os planetas. Entre no Sistema Solar, abra o laboratório da Terra e lance a Lua a 12 km/s e 25°. Registre o carregamento separadamente da aproximação e do primeiro quadro de contato. Reinicie a simulação na mesma aba e repita o lançamento. Faça a comparação na mesma janela, com o mesmo zoom, primeiro na vista normal e depois em uma aba nova no modo cinema.

Na primeira entrada, cada programa gráfico desenha um pixel antes de liberar os controles. Isso inclui a compilação que alguns drivers adiam até o primeiro desenho. A barra de carga indica a etapa em andamento. O tempo de simulação permanece parado durante a preparação.

`npm run test:browser` verifica nas duas edições que o primeiro contato usa o programa já preparado, produz uma imagem e começa no instante zero. O teste evita limites fixos de tempo, pois a renderização por software e a aceleração por hardware têm custos diferentes. `node tests/run.cjs visual` verifica também o reaproveitamento dos programas, o ajuste de resolução, a recuperação do contexto e a continuidade da animação após quadros demorados.

## Como comparar duas versões

Use o mesmo computador, navegador, modo de alimentação e carga de fundo. As duas versões precisam conter a instrumentação do mesmo protocolo. Execute `npm ci` ao preparar cada ambiente e disponibilize o Chrome ou defina `CHROME_BIN`. Na primeira versão, rode

```sh
npm run benchmark -- /tmp/referencia.json
```

Na segunda versão, rode

```sh
npm run benchmark -- /tmp/candidata.json /tmp/referencia.json
```

Cada comando reconstrói o jogo e abre cinco páginas sucessivas no Chrome sem interface, a 1280 × 720. Escolha arquivos de saída novos. O JSON registra versão do navegador, sistema, CPU, memória total em bytes, renderizador WebGL quando disponível, dimensões, escala da tela e as cinco rodadas. A memória JavaScript usada, em MiB, é uma leitura instantânea sujeita à coleta de lixo e pode vir nula. Serve para investigação, sem limite automático.

## Protocolo 1

O relógio automático fica pausado. Cada vista aquece por 12 quadros e aguarda o fim da transição da câmera. A medição usa 24 passos de 0,01 dia, cada um seguido do próximo quadro. As consultas periódicas da interface continuam ativas. O relatório guarda a média por operação em milissegundos.

- **Galáxia** usa a visão inicial e mede também o tempo até a primeira resposta do worker de comparação com dois estados iguais, incluindo a inicialização.
- **Luas** abre Saturno após a vista galáctica.
- **Impacto** reinicia o sistema e lança a Lua contra a Terra a 12 km/s e 25°. Pausa novamente e avança em passos de 0,05 dia até a colisão.
- **Salto** reinicia e avança um milhão de anos sem reprodução. O total inclui a atualização da interface. O tempo interno do worker inclui a preparação do motor e o cálculo. A estimativa de comunicação subtrai esse tempo interno da ida e volta, incluindo inicialização, filas e cópias. O painel usa essa mesma estimativa para saltos diretos.

O comparador rejeita diferenças de ambiente, protocolo, métricas ou contagens de corpos, satélites e detritos. Para cada tempo, calcula a mediana das cinco rodadas de referência e o desvio absoluto mediano (MAD). O limite é a mediana mais o maior entre 20% da mediana, três MAD e 0,2 ms. Os pisos relativos e absolutos reduzem alertas por pequenas variações e pela resolução do relógio. Se três rodadas ultrapassarem o limite, o comando exibe um aviso. A partir de quatro, termina com código 1 e identifica as métricas. Essa distinção surgiu ao repetir a mesma versão. A primeira resposta da comparação e o processamento do salto excederam os limites iniciais em três rodadas, com grande variação entre execuções. Repita a experiência para confirmar um alerta antes de otimizar.

## Referência da etapa 9

As [cinco rodadas completas](../desempenho-referencia.json) foram medidas com Chrome 157.0.8103.78 em Linux x64, Intel Core 7 250U, 12 processadores lógicos, 31 GiB de RAM e SwiftShader a 1280 × 720 com escala 1. O Chrome usou renderização por software. Gere uma referência local ao mudar de ambiente.

O sistema tinha 469 corpos na galáxia, em Saturno (292 satélites) e no salto. Após o impacto, a simulação registrou 493 corpos, incluindo 24 partículas de detritos.

| Cenário | Operação | Mediana (ms) | Limite (ms) |
| --- | --- | ---: | ---: |
| Galáxia | Primeira comparação orbital | 191,90 | 358,70 |
| Galáxia | Cópia integral | 2,35 | 3,20 |
| Galáxia | Intervalo entre quadros | 50,70 | 65,27 |
| Galáxia | Integração | 1,27 | 2,04 |
| Galáxia | Desenho | 7,04 | 8,74 |
| Saturno | Cópia integral | 2,57 | 3,09 |
| Saturno | Intervalo entre quadros | 242,35 | 290,82 |
| Saturno | Integração | 1,25 | 1,73 |
| Saturno | Desenho | 172,62 | 207,15 |
| Impacto | Cópia integral | 4,82 | 5,78 |
| Impacto | Intervalo entre quadros | 92,35 | 110,82 |
| Impacto | Integração | 1,46 | 1,75 |
| Impacto | Desenho | 64,42 | 78,05 |
| Salto | Total do salto | 675,10 | 1075,30 |
| Salto | Comunicação estimada | 83,80 | 144,10 |
| Salto | Processamento no worker | 546,40 | 867,70 |

Em Saturno, o desenho foi o maior custo medido por quadro. A cópia integral custou mais por chamada que a integração nos três cenários visuais. O motor continua entregando cópias independentes do estado.
