# Rui

PWA de planejamento financeiro pessoal em HTML, CSS e módulos JavaScript nativos. A aplicação executável está em `Front/app/` e o backend Go está em `Back/`. As regras de negócio e a identidade visual evoluíram a partir de Meu Orçamento v12.

## Integração local — 18/12/2026

O frontend está ligado ao servidor Go fictício por HTTP. A versão do cache da interface é `rui-shell-v50`. O documento exportado continua no formato JSON v1.

- A v46 conecta as telas de cadastro e login ao Go. O cadastro recebe nome, e-mail, senha e confirmação, cria uma conta fictícia isolada e inicia a sessão. O login usa e-mail e senha. A saída revoga a sessão local do dispositivo. Na v49, o menu Perfil apresenta nome, e-mail, Meus dados e Sair da sessão. Contas e dados permanecem até o reinício do processo Go.
- Planejamento mensal, análise, lançamentos pontuais e recorrentes, edição e exclusão integral ou mensal, pagamento e recebimento, categorias e períodos usam a API. A exclusão de uma categoria preserva seu histórico. A exportação é obtida do endpoint `/api/v1/export`.
- A cópia de outro mês e a importação em lote foram removidas, inclusive a rotina e o teste de cópia do domínio. Nenhuma migração do armazenamento existente é realizada.
- A interface aguarda a confirmação do servidor antes de informar sucesso. Se o resultado for desconhecido, a operação fica apenas em memória com a revisão, chave, método, caminho e corpo originais. O botão **Confirmar operação pendente** repete essa operação. A interface exige confirmação de alterações concorrentes antes de reenviar um formulário, mostrando os valores atuais do recurso quando disponíveis.
- A aplicação lê um documento v1 completo e as listagens paginadas de lançamentos e categorias. A revisão global é conferida antes e depois; divergências e conflitos impedem a publicação de páginas parciais. Os detalhes de planejamento e análise recebidos da API só são utilizados quando têm a mesma revisão da visão financeira. Os cálculos de domínio continuam disponíveis para consulta offline.
- Verifica a revisão a cada minuto quando visível e ao retornar à aplicação. As verificações automáticas não registram atividade. A atualização preserva os campos digitados em diálogos. Apenas eventos reais de interação do navegador podem renovar a atividade da sessão.
- A expiração ocorre após 20 minutos sem atividade confirmada. A aba mantém dados financeiros e segredos somente em memória. Offline, a consulta permanece disponível até a expiração, enquanto login e escritas são bloqueados. Não existe fila de alterações. Logout, expiração e recarga descartam a sessão e a visão financeira. O service worker armazena apenas a interface e seus recursos locais.
- A v45 reforça a verificação de disponibilidade antes da escrita, inclusive quando o navegador continua conectado à rede e o servidor Go está parado. Uma falha antes do envio preserva o rascunho e o saldo anteriormente confirmado. O novo service worker ativa o shell atualizado imediatamente. Abas que já estavam executando uma versão antiga precisam ser recarregadas para substituir o JavaScript em execução.

## Executar localmente

Para testar a jornada, inicie o Go atualizado e abra a página de login. Use **Criar conta** para cadastrar dados fictícios. Depois de sair, entre novamente com o mesmo e-mail e senha. O segredo de opt-in do servidor permanece restrito ao processo Go. O frontend recebe os segredos de sessão automaticamente. Acesse [Rui — cadastro e login](http://127.0.0.1:4173/).

O backend de desenvolvimento usa contas fictícias isoladas e armazenamento volátil. Use apenas dados sintéticos, em loopback. Cognito, sessões distribuídas e publicação são etapas distintas.

No diretório `Back/`, siga as instruções em `../Back/README.md`. Configure `RUI_MODE=development`, `RUI_LISTEN=127.0.0.1:8080`, `RUI_ALLOW_INSECURE_DEV_AUTH=INSECURE_SYNTHETIC_ONLY`, `RUI_DEV_CORS_ORIGIN=http://127.0.0.1:4173` e um `RUI_DEV_BEARER` fictício de pelo menos 32 bytes, disponibilizado somente em memória. Execute `go run ./cmd/rui`.

Em outro terminal, a partir de `Front/`, com Python 3.11 ou posterior:

```powershell
python -m http.server 4173 --bind 127.0.0.1 --directory app --protocol HTTP/1.1
```

Abra [Rui nesta origem de desenvolvimento](http://127.0.0.1:4173/). A tela de acesso usa e-mail e senha fictícios. A origem do frontend corresponde à configuração CORS. A aplicação utiliza exclusivamente a API em `http://127.0.0.1:8080`, sem parâmetro de porta na URL.

O trabalho de desenvolvimento deve usar uma origem ou perfil isolado. A chave antiga `meu-orcamento-v1` permanece intacta e a aplicação integrada não a lê nem a grava. A instalação anterior na porta 4173 não é utilizada pelos testes. Para receber uma atualização do shell, feche as abas antigas da mesma origem e abra novamente.

## Arquitetura de integração

| Arquivo | Responsabilidade |
| --- | --- |
| `app/js/persistence/api.js` | Cliente HTTP, sessão em memória, cabeçalhos, paginação, tempo limite e repetição idempotente |
| `app/js/persistence/financial-api.js` | Contratos financeiros, obtenção de revisões específicas, listagens e visão completa |
| `app/js/state/remote-session.js` | Sessão, visão financeira em memória, expiração e verificação de revisão |
| `app/js/app.js` | Coordenação da UI, gravação assíncrona, controle de concorrência, recuperação e navegação |
| `app/js/ui/access.js` | Cadastro e login de contas fictícias integrados ao Go |
| `app/js/ui/forms.js` | Criação, edição, exclusão de lançamentos e períodos |
| `app/js/ui/categories.js` | Criação, edição e arquivamento de categorias |
| `app/js/ui/plan.js` | Planejamento, totais, grupos e marcações |
| `app/js/ui/report.js` | Análise por intervalo e apresentação do gráfico |
| `app/js/ui/backup.js` | Exportação e saída da sessão |
| `app/js/domain/` | Validação v1, cálculos, datas, recorrências e identificação das categorias |
| `app/js/persistence/local.js`, `app/js/state/store.js` | Módulos históricos, mantidos para compatibilidade de formato e testes. A aplicação ativa usa o estado remoto |
| `app/index.html`, `app/css/`, `app/sw.js` | Interface, estados de operação, responsividade e cache estático da PWA |

O contrato oficial é `../Back/docs/openapi.yaml`. Uma escrita obtém a revisão de criação, recurso ou ocorrência conforme a rota. Para proteger um formulário aberto, a revisão global observada é comparada imediatamente antes e depois da obtenção da revisão do recurso. A API ainda verifica a revisão específica e a chave de idempotência. Essa estratégia é conservadora: alterações em recursos independentes também podem provocar revisão explícita da edição. O frontend preserva o formulário e nunca substitui silenciosamente a revisão.

A consulta inclui a exportação completa e as listagens paginadas para preservar a coerência, incluindo períodos de qualquer mês. O custo dessa abordagem deve ser reavaliado antes da produção, pois o backend recompõe a partição para cada página.

## Executar os testes integrados

Os testes de navegador usam Python 3.11, `websocket-client` e Chrome. Defina `CHROME_PATH` caso o executável esteja fora do caminho padrão. A porta 8080 precisa estar livre antes da execução. O script inicia um servidor Go temporário nessa porta, um frontend em porta dinâmica, CORS exato, um segredo fictício aleatório em memória e um perfil Chrome temporário. Encerra apenas os processos que ele próprio iniciou. As capturas ficam em `%TEMP%\rui-browser-checks`.

A partir de `Back/`:

```powershell
go test ./...
go build -o .cache/rui-dev-frontend-test.exe ./cmd/rui
```

A partir de `Front/`:

```powershell
node --test tests/*.test.js
python tests/browser.py
```

Para validar a interface sem reiniciar o backend na porta 8080, execute `python tests/browser.py --isolated`. A porta temporária é injetada somente pelo servidor de testes. A aplicação distribuída continua fixa na porta 8080.

Os testes usam dados fictícios e não acessam recursos AWS.

### Resultados de 18/12/2026

- A v50 passou nos 20 testes Node e na suíte integrada Chrome + Go. A nova página inicial foi verificada em 320, 390, 768 e 1280 px, incluindo retorno do login ao início, cadastro, logout, expiração e recarga offline.

- A v48 usa exclusivamente a porta 8080. Os 20 testes Node e a suíte Chrome + Go passaram novamente sem parâmetro de porta na URL. A instância anterior de desenvolvimento foi encerrada e o servidor definitivo foi iniciado em 8080, com CORS confirmado para 4173.

- A v47 passou na suíte integrada com o Go atualizado. O cadastro rejeitou confirmação de senha divergente e e-mail duplicado. O login rejeitou senha incorreta. Duas contas mantiveram planejamentos isolados, o logout encerrou a sessão, e o login seguinte recuperou os dados da mesma conta. Os 20 testes Node e todos os pacotes Go passaram. O teste Go de reinício confirmou a perda das contas e sessões, bem como a possibilidade de cadastrar novamente o e-mail.

- Node 22.16, **20 testes aprovados**, incluindo domínio, compatibilidade v1, integridade do cache, gráfico, idempotência, reinício de paginação, coerência de revisão e expiração controlada.
- `go test ./...` passou nos pacotes locais do backend.
- Chrome 159 headless + servidor Go fictício passou nos fluxos de sessão, criação e edição de categorias, arquivamento, criação e edição de lançamentos, recorrências, exclusão de ocorrência e série, pagamento e recebimento, período personalizado e restauração, análise e exportação. Os testes conferem dados efetivamente gravados no servidor.
- A suíte confirmou conflito concorrente com preservação de formulário, leitura de várias páginas reais, invalidação de cursor pela API, perda simulada de duas respostas reais de escrita e repetição com a mesma chave, sem duplicação. O teste Node confirma o reinício das páginas após conflito. Testou atualização por retorno ao app e pelo intervalo real de um minuto, sem renovar a atividade na verificação automática.
- Também passou na simulação de perda e retorno da rede, bloqueio de escritas offline, logout, reconexão, avanço de relógio do cliente além de 20 minutos, limpeza da visão financeira, preservação de uma chave local fictícia preexistente e recarga offline do shell PWA.
- Na v45, a suíte passou novamente com o processo Go de teste realmente desligado enquanto `navigator.onLine` permanecia verdadeiro. A tentativa de inserir um lançamento foi recusada, o botão de salvar ficou desabilitado, o rascunho foi preservado e o saldo exibido permaneceu inalterado. Os 20 testes Node também passaram.
- Foram verificadas larguras simuladas de 390, 768 e 1280 px em temas claro e escuro. As capturas da integração estão em `docs/integracao-acesso.png`, `docs/integracao-analise.png` e `docs/integracao-offline.png`. Os testes de navegador usam Chrome em Windows e não equivalem a testes em iPhone ou iPad físicos.

## Limitações e pendências

- Uma operação pendente fica em memória. Se a aba fechar, recarregar ou a sessão expirar antes da confirmação, a chave será perdida. Após novo acesso, consulte os dados do servidor antes de repetir manualmente uma intenção. A recuperação durável e a gestão de retenção de idempotência exigem decisão conjunta futura.
- A consulta offline funciona somente enquanto a aba conserva uma sessão válida e uma visão carregada. Recarregar offline abre o shell da PWA, sem dados financeiros. O logout conectado revoga a sessão do dispositivo por `/_dev/logout`. Em caso de falha de rede, o cliente limpa a sessão, e a sessão remota expira por inatividade.
- Cada conta fictícia possui planejamento próprio. Cognito, sessões distribuídas, revogação de produção, infraestrutura, retenção de dados e testes em dispositivos Apple físicos permanecem pendentes. O servidor local perde suas contas e dados no reinício.
- A verificação de conflitos entre páginas é implementada e testada. Não há garantia de progresso sob escritas contínuas; após as tentativas previstas, a última visão coerente fica disponível e a interface indica desatualização.
- Antes de disponibilizar a aplicação em produção, validar os limites de leitura, latência e custo das listagens e considerar uma rota de snapshot ou estratégia de paginação mais econômica.

## Login e cadastro

A v50 introduz a página inicial de boas-vindas para quem está sem sessão. Ela explica o disponível para viver, o planejamento mensal, o orçamento semanal e a análise por categoria. Usa a pose 12 original do Brand Kit e as facetas Lavanda do painel de acesso. Os botões Criar conta e Entrar usam símbolos Carbon. A navegação entre início, login e cadastro conserva as transições e permite voltar à apresentação. Logout e expiração retornam à página inicial. A abertura autenticada continua no planejamento.

Capturas da [página inicial no desktop](docs/boas-vindas-1280.png) e no [celular](docs/boas-vindas-390.png).

A tela de desenvolvimento usa a pose 08 de perfil. A prévia de cadastro usa a pose 10 com a bola e o filtro SVG `bola-turquesa`. Os PNGs permanecem os originais do kit. Os cantos superior direito e inferior esquerdo usam o losango C com transparência e degradê. A tela de acesso usa Rubi, e a de cadastro usa Turquesa. O texto e a assinatura ficam diretamente sobre o painel Chumbo. As transições preservam a preferência por movimento reduzido.


## Planejar

O disponível para viver é o total de entradas menos os gastos fixos do mês selecionado. Não há registro de pequenas despesas cotidianas.

- Use as setas, o seletor ou o botão de calendário para voltar ao mês atual. As marcações de recebimento e pagamento são independentes por mês e não alteram totais. Categorias concluídas têm título riscado e atenuado. A troca de mês ou tela recolhe os grupos.
- Grupos são ordenados por subtotal decrescente. Dentro dos grupos, o maior valor aparece primeiro. A seleção de categorias é alfabética.
- Lançamentos pontuais e recorrentes aceitam edição. Editar uma série afeta todas as ocorrências. É possível excluir apenas um mês ou toda a série.
- O período pode atravessar meses, com até 366 dias inclusivos. O saldo continua sendo o do mês selecionado. A distribuição começa no primeiro dia escolhido e avança de sete em sete dias. O último bloco, mesmo curto, recebe uma parcela igual. Os centavos residuais são distribuídos pelos primeiros blocos. O resumo mostra a média arredondada.
- As barras indicam o **tempo decorrido** em cada bloco, da meia-noite local inicial até o início do dia seguinte ao último dia. O progresso considera a duração efetiva de cada bloco, inclusive em mudanças de horário. Atualiza a cada minuto e ao voltar para a aplicação.
- Categorias de entradas e gastos são independentes. Outros é reservado. Excluir arquiva a categoria e preserva sua identificação nos lançamentos e nas análises. O relatório agrupa gastos previstos por categoria no mês ou intervalo inclusivo, com ou sem marcação de pagamento. O filtro volta ao mês corrente ao sair.

## Organização e decisões

| Caminho | Responsabilidade |
| --- | --- |
| `app/js/domain/` | Datas civis, tempo local, validação v1, centavos, recorrências, grupos e relatórios |
| `app/js/persistence/local.js` | Leitura e gravação em `meu-orcamento-v1`, análise e exportação do formato v1 |
| `app/js/persistence/api.js` | Cliente HTTP do servidor local fictício |
| `app/js/persistence/financial-api.js` | Operações financeiras remotas |
| `app/js/state/remote-session.js` | Sessão remota em memória |
| `app/js/state/store.js` | Estado de navegação, expansão dos grupos e persistência injetada |
| `app/js/ui/` | Telas, diálogos, ícones e formatação em português |
| `app/js/app.js` | Inicialização e coordenação das telas |
| `app/css/` | Tokens do kit, componentes, responsividade e temas do sistema |
| `app/assets/` | Assinaturas, poses e padrões originais, Outfit local, ícones e licenças |
| `app/sw.js` | Instalação offline, atualização e descarte de caches antigos |
| `tests/` | Testes de domínio, integridade da PWA e navegador |

A validação do documento v1 conserva compatibilidade histórica. As cores antigas continuam no formato por compatibilidade. O gráfico usa a paleta do Rui na apresentação. A visão remota fica somente em memória e só é atualizada após leitura coerente.

O layout usa três colunas a partir de 1050 px, com o painel de gastos mais largo. Entre 761 e 1049 px o orçamento fica ao lado dos lançamentos. Em larguras menores o orçamento vem primeiro. Valores extensos ganham espaço e podem ocupar a área da persona.

O logotipo usa a assinatura aprovada e a variante escura C2. A pose 01 é o favicon. A 03 foi exportada em 180, 192 e 512 px sobre Marfim para instalação. O resumo usa a pose 03 com Lavanda no saldo zerado, 11 com Turquesa no positivo e 04 com Rubi no negativo. Na pose 11, a interface usa o filtro SVG `bandana-turquesa` para aplicar a cor oficial `--rui-turquesa` (#6BAEAA) à bandana, preservando o PNG original. Meses sem lançamentos mantêm a pose 06 com Lavanda. Os ícones das categorias de gastos têm fundo Rubi e desenho Marfim.

No resumo, o disponível recebe mais espaço e os dois totais têm colunas de mesma largura. A persona e as facetas ocupam colunas distintas. Até 760 px, os totais passam para a segunda linha. Na v49, os três estados do saldo mantêm suas facetas Turquesa, Lavanda ou Rubi também no celular, com 12 px de distância da persona. A borda do cartão usa a mesma cor neutra em todos os estados.

As setas aparecem sem fundo. A de entradas aponta para cima em Turquesa e a de gastos fixos aponta para baixo em Rubi. Os três painéis compartilham o estilo dos botões de ação. Adicionar e Salvar usam fundo Turquesa translúcido. Na versão 22, o padrão de saldo positivo no celular mantém a proporção da área facetada do SVG e termina na diagonal do último triângulo, sem degradê.

A versão 18 aplica o padrão Grafite mineral C do Brand Kit nos cantos superior direito e inferior esquerdo das três telas. A cópia em `app/assets/` omite apenas o retângulo Chumbo de fundo para que as mesmas facetas funcionem sobre Marfim e Chumbo. A aplicação inferior gira 180° e termina junto à barra de navegação. Uma máscara estática atenua os dois desenhos em direção ao centro. Os painéis são opacos e os grafismos ficam ocultos quando o sistema solicita mais contraste ou força as cores. As facetas do resumo continuam separadas da persona.

Os 133 identificadores pesquisáveis e o reservado de Outros são mapeados em `app/js/ui/icon-map.js`. Conforme aprovado, há aproximações e repetições. Por exemplo, gato e cachorro compartilham o símbolo de passeio com cachorro. Os SVGs locais vêm de [@carbon/icons 11.93.0](https://www.npmjs.com/package/@carbon/icons/v/11.93.0), agrupados sem redesenho em `assets/icons/carbon.svg`. A licença Apache 2.0 acompanha o arquivo. A fonte Outfit inclui a licença OFL.

Os painéis, o resumo, os diálogos e as mensagens temporárias têm seis lados, com cortes de 45° nos cantos superior esquerdo e inferior direito. O tamanho do corte acompanha a largura da tela. Na versão 25, os botões, os campos de preenchimento e seleção e os fundos dos ícones têm oito lados. Os cortes são menores nos ícones e nas caixas de seleção.

Na versão 31, a caixa desmarcada é Chumbo sem borda. A marcada é branca com sinal preto e recebe um contorno Sálvia no tema claro para se distinguir do painel. A troca de mês dura 200 ms. Os diálogos abrem em 180 ms e fecham em 150 ms. As transições são desativadas quando o sistema solicita movimento reduzido.

Na versão 38, o diálogo ocupa a janela e o painel fica centralizado quando há espaço. Em telas baixas, a rolagem funciona também sobre as margens e leva do [início do formulário](docs/formulario-curto-1280.png) até o [botão Salvar](docs/formulario-final-1280.png). O planejamento ao fundo mantém sua posição. Os recortes dos painéis e controles passam 1 px além das bordas retas para preservar o traço quando a posição cai entre pixels.

Na versão 39, os botões habilitados mudam levemente de cor ao passar o mouse, com transição de 140 ms. Adicionar e Salvar intensificam o mesmo fundo Turquesa. A confirmação “Lançamento salvo.” dura 1,8 s, incluindo 200 ms de saída, e usa fundo com 82% de opacidade no modo de contraste padrão. Os demais avisos mantêm os 5 s. A preferência por movimento reduzido remove as transições.

Na versão 40, os botões de ação usam Turquesa mais intenso e os de exclusão usam Rubi mais intenso, com aumento adicional de cor no hover.

## Gráfico de gastos

Em telas a partir de 960 px, o gráfico aparece ao lado da lista de gastos por categoria. Em telas menores, a lista fica abaixo do gráfico.

Na versão 29, o gráfico é um anel em forma de losango. A leitura começa no vértice superior e segue no sentido horário, na ordem da lista. Cada lado representa 25% da área do anel. O losango ao lado do nome e a barra de cada categoria usam a mesma cor da fatia.

O gráfico usa as sete cores da marca antes de acrescentar novos tons. As cores são intercaladas por luminância para aumentar o contraste entre fatias vizinhas, incluindo a primeira e a última. A partir da oitava categoria, a interface gera tons de saturação moderada exclusivos do gráfico e da legenda.

## Offline e atualizações

A primeira abertura precisa concluir a instalação do service worker. O cache é local e contém a interface, fontes e imagens. A visão financeira permanece exclusivamente na memória da sessão ativa. A instalação existente depende de manter a mesma origem e o escopo. O servidor de prévia só responde neste computador.

Ao alterar recursos em `app/`, incremente a versão do cache em `sw.js` e confira a lista `ASSETS`. A nova versão aguarda o fechamento das abas antigas para evitar trocar os arquivos durante uma edição. Para avaliar alterações locais durante o desenvolvimento, use a opção de ignorar o service worker no DevTools ou feche as abas da aplicação após instalar a atualização. Evite limpar o armazenamento de um perfil com dados reais.

## Validação de 16/12/2026

Os resultados desta seção são históricos e anteriores à remoção dos fluxos de cópia e importação. Não comprovam o estado atual nem a integração com o backend.

Na raiz, com Node 22.16 ou superior, rode

```powershell
node --test tests/domain.test.js tests/pwa.test.js
```

O teste de navegador usa Python 3.11, `websocket-client` e Chrome. Se necessário, defina `CHROME_PATH` com o executável. O teste cria um servidor temporário, utiliza perfil e dados isolados e salva capturas em `%TEMP%\rui-browser-checks`.

```powershell
python tests/browser.py
```

- Passaram 17 testes Node, incluindo 1.464 combinações de duração e saldo, dias de 23 e 25 horas, exceções, arquivamento, cópia, proteção dos dados, datas, ícones, proporções e cores do gráfico, manifesto e lista de cache.
- Chrome 159 em modo headless no Windows passou pela atualização da v12 com dados sintéticos, importação e exportação de arquivo, criação de lançamentos, marcações, exclusão mensal, personalização do período, cópia, busca de ícones, arquivamento, análise, fechamento de diálogo por Escape e recarregamento offline. O teste aceita automaticamente as confirmações apenas no perfil temporário.
- Foram verificadas 10 larguras simuladas entre 320 e 1440 px nos modos claro e escuro. Houve inspeção visual das capturas e uma verificação adicional de texto longo e saldo de quase R$ 10 bilhões.
- Permanecem pendentes Safari, iPhone e iPad físicos, instalação pela tela inicial, teste com backup real e auditoria completa de acessibilidade. Não houve publicação ou integração com serviços externos de dados.

Consulte também o [diagnóstico da v12](docs/diagnostico-inicial.md), a [captura desktop](docs/desktop.png) e a [captura mobile](docs/mobile.png). As capturas usam dados fictícios.
