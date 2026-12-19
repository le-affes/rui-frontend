# Atualização de contexto do Rui · 16/12/2026

> Registro histórico da etapa anterior à integração local. O estado de 18/12/2026, o contrato Go utilizado, os testes e as limitações atuais estão no [README do frontend](../README.md). As propostas de arquitetura e rotas deste documento precedem o contrato implementado pelo backend.

Você é o centralizador do projeto Rui. Incorpore este relatório do executor de frontend ao contexto do projeto. Preserve as decisões anteriores que continuarem válidas. Se houver divergência com o planejamento do back-end, registre a divergência para decisão. Diferencie o que foi entregue, o que está previsto e o que é uma proposta técnica. Nesta etapa, apenas atualize o contexto.

## 1. Produto e entrega atual

O Rui evolui a PWA Meu Orçamento v12. O objetivo é planejar quanto dinheiro sobra para viver. **Disponível para viver = entradas − gastos fixos**. O usuário não precisa registrar pequenos gastos cotidianos.

O frontend local está funcional. A aplicação executável fica em `app/`. O cache atual é `rui-shell-v40`. O formato dos dados financeiros continua na versão 1. Esses números são independentes da futura versão da API.

- Planejamento mensal com entradas, gastos fixos, categorias, lançamentos pontuais e recorrentes, marcações por mês, cópia entre meses e orçamento semanal.
- Análise dos gastos previstos por categoria em um mês ou intervalo inclusivo, com gráfico poligonal em losango e lista lado a lado a partir de 960 px.
- Importação e exportação JSON v1, funcionamento offline após instalação e armazenamento no navegador.
- Login em `/#login` e cadastro em `/#cadastro` são prévias navegáveis. Fazem validação local e limpam os campos. Não criam usuários, enviam credenciais, estabelecem sessão ou protegem o planejamento. A abertura padrão leva ao planejamento local.
- Back-end previsto em Go, com hospedagem planejada na AWS. Esta entrega não inclui API, banco remoto, autenticação real, sincronização, provisionamento ou publicação.

## 2. Arquitetura implementada

PWA de página única com HTML, CSS e módulos ES nativos. A UI manipula o DOM diretamente. Não há framework, etapa de build ou dependências remotas em tempo de execução. Node e Python são ferramentas de desenvolvimento e teste.

O ponto de composição é `app/js/app.js`. Ele instancia `createStore(localRepository())`, injeta o contexto nas telas, coordena a navegação, renderiza a página ativa e registra o service worker.

Fluxo de uma alteração financeira:

    Evento da UI → função de domínio → próximo documento financeiro
    → persist(next) → store.commit(next) → repository.write(next)
    → atualização de state.data → render()

O domínio calcula e valida os dados sem depender do DOM. O estado separa o documento financeiro de mês selecionado, tela, grupos expandidos, filtro de categorias e erro de persistência. Somente o documento financeiro entra no backup.

O contrato atual é síncrono. `read()` devolve o documento e `write(data)` grava o documento inteiro. Se a leitura falhar, o repositório bloqueia a sobrescrita dos originais. Se a gravação falhar, o estado em memória continua disponível para exportação e a aplicação exibe um aviso.

## 3. Mapa de arquivos

    Rui/
    ├── README.md                    Execução, decisões de produto, testes e pendências
    ├── package.json                 Módulos ES e comando de testes
    ├── app/                         Diretório servido ao navegador
    │   ├── index.html               Estrutura das telas, diálogos e filtros SVG
    │   ├── manifest.webmanifest     Identidade, ícones, escopo e instalação
    │   ├── sw.js                    Cache da interface e atualização offline
    │   ├── assets/                  Assinaturas, poses, padrões, fontes, ícones e licenças
    │   ├── css/
    │   │   ├── tokens.css           Valores do Brand Kit e tipografia
    │   │   ├── base.css             Temas, fundo, navegação, recortes e controles comuns
    │   │   ├── plan.css             Planejamento, resumo, grupos e semanas
    │   │   ├── forms.css            Diálogos, formulários, categorias e análise
    │   │   └── access.css           Login, cadastro e transições de acesso
    │   └── js/
    │       ├── app.js               Composição, navegação, persistência e renderização
    │       ├── domain/
    │       │   ├── model.js         Validação v1 e regras financeiras
    │       │   ├── dates.js         Datas civis, meses, períodos e semanas
    │       │   └── icons.js         Identificadores e termos de busca dos ícones
    │       ├── persistence/
    │       │   └── local.js         localStorage, parseBackup e exportBackup
    │       ├── state/
    │       │   └── store.js         createStore, commit, selectMonth e navigate
    │       └── ui/
    │           ├── common.js        DOM, formatação, ícones, avisos e animações
    │           ├── plan.js          Planejamento, totais, marcações e progresso
    │           ├── forms.js         Lançamentos, período e cópia de mês
    │           ├── categories.js    Categorias, arquivamento e busca de ícones
    │           ├── report.js        Filtros e apresentação da análise
    │           ├── chart.js         Geometria e cores do gráfico
    │           ├── icon-map.js      Mapeamento dos identificadores para Carbon
    │           ├── backup.js        Importação e exportação pelo usuário
    │           └── access.js        Rotas, validação e envio simulado de acesso
    ├── tests/
    │   ├── domain.test.js           Regras financeiras, datas e persistência
    │   ├── pwa.test.js              Manifesto, cache e recursos locais
    │   └── browser.py               Fluxos integrados em Chrome com perfil isolado
    ├── docs/                        Diagnóstico inicial, capturas e documentação
    └── referencias/                 PWA original e materiais extraídos

Os ZIPs originais e o PDF do Brand Kit permanecem na raiz. Preserve esses arquivos. As fontes de verdade para compatibilidade de dados são `domain/model.js`, `domain/dates.js`, `persistence/local.js` e os testes.

## 4. Contrato financeiro existente

A chave do localStorage é `meu-orcamento-v1`, vinculada à origem do navegador. O exemplo abaixo é fictício e representa um documento v1 válido. Ele não define o contrato HTTP.

```json
{
  "version": 1,
  "entries": [
    {
      "id": "lancamento-1",
      "name": "Aluguel",
      "kind": "expense",
      "amount": 150000,
      "frequency": "monthly",
      "start": "2026-12",
      "end": "",
      "categoryId": "home",
      "excludedMonths": ["2027-02"],
      "paidMonths": ["2026-12"]
    }
  ],
  "periods": {
    "2026-12": { "from": "2026-12-05", "to": "2027-01-04" }
  },
  "categories": [
    {
      "id": "home",
      "name": "Casa",
      "kind": "expense",
      "icon": "house",
      "color": "#519a84",
      "archived": false
    }
  ]
}
```

- `amount` usa centavos inteiros positivos. O limite por lançamento é 10¹² centavos. O tipo `income` ou `expense` define o efeito no saldo. Preserve os IDs textuais legados, inclusive os que não são UUIDs.
- `frequency` aceita `once` e `monthly`. Meses usam `YYYY-MM`. O fim da série é inclusivo e pode ficar vazio. `excludedMonths` registra exceções de uma série. As marcações opcionais são `paidMonths` para gastos e `receivedMonths` para entradas. Elas não alteram os totais.
- Editar uma série afeta todas as ocorrências. Excluir um mês preserva os demais. Copiar de um mês anterior substitui o destino, mantém seu período e as séries compartilhadas, cria cópias pontuais dos outros itens de origem e reinicia as marcações do destino.
- `periods` é um mapa por mês. Datas civis usam `YYYY-MM-DD`. O período pode atravessar meses e ter até 366 dias inclusivos. O saldo permanece vinculado ao mês selecionado. Cada bloco de até sete dias recebe parcela igual, inclusive o último. Os primeiros absorvem os centavos residuais. As barras representam tempo local decorrido.
- Categorias de entrada e gasto são separadas. A exclusão arquiva e conserva o histórico. “Outros” é reservado por tipo. Backups sem `categories` recebem os padrões. Preserve os códigos de cor legados e os identificadores de ícones. O visual é resolvido na UI.
- O validador v1 aceita até 10.000 lançamentos e 5.000 categorias. Totais, semanas e relatórios são derivados. Não é preciso persistir resultados calculados para reconstruir o planejamento.

## 5. Integração futura com Go/AWS — proposta para discussão

O ponto de extensão já existe, mas trocar o repositório local por chamadas a `fetch` sem alterar o fluxo síncrono quebraria a inicialização e a confirmação de gravação. A sequência abaixo é uma proposta. Os arquivos novos, as rotas e a estratégia de sincronização ainda precisam de aprovação.

1. **Fechar o contrato.** Definir em conjunto autenticação, formato dos erros, política de sessão, propriedade dos dados, revisão, limites e comportamento offline. Registrar o contrato em OpenAPI e compartilhar exemplos v1 entre testes JavaScript e Go. A versão do formato de backup deve permanecer independente da revisão usada para concorrência.
2. **Separar acesso e finanças.** Criar um cliente HTTP comum e um serviço de autenticação. Em `ui/access.js`, substituir o resultado simulado pelo serviço. Em `app.js`, resolver a sessão antes de exibir o planejamento de uma conta. O servidor deve validar a autorização por usuário. Manter credenciais e sessão fora do backup financeiro.
3. **Adicionar persistência remota.** Uma opção inicial é criar `app/js/persistence/remote.js` com leitura e escrita do documento v1 por conta. Isso aproveita o fluxo atual e mantém cópia de mês, séries e importação como operações atômicas. Avaliar tamanho dos documentos e frequência de edições concorrentes antes de decidir entre documento completo e operações por recurso. O formato de transporte não obriga a usar o mesmo modelo no banco.
4. **Adaptar a execução assíncrona.** Rever `state/store.js`, `app.js` e quem chama `persist` em `ui/forms.js`, `ui/plan.js`, `ui/categories.js` e `ui/backup.js`. Diferenciar carregamento, alteração pendente, confirmação, falha e conflito. Ordenar gravações e impedir que uma resposta antiga substitua uma alteração recente. Evitar mensagens de sucesso antes da confirmação correspondente.
5. **Proteger a primeira vinculação.** Uma conta remota pode ser nova ou já ter dados. Uma falha de leitura é outro caso. Nunca enviar automaticamente o documento vazio de recuperação. Oferecer exportação e pedir escolha explícita antes de importar ou substituir dados. Preservar o original até confirmar a migração. Uma nova origem AWS não terá acesso direto ao localStorage de localhost. Nessa situação, usar exportação na origem antiga e importação validada na nova.
6. **Definir offline e troca de conta.** Decidir se haverá modo local independente e edição offline autenticada. Se houver sincronização, isolar dados e pendências por conta, tratar tentativas repetidas e definir o que ocorre ao sair com alterações pendentes. Em `sw.js`, manter o cache de recursos estáticos e excluir as rotas privadas da API do tratamento de navegação e cache. Atualizar a versão do cache e a lista `ASSETS` a cada alteração da aplicação.
7. **Testar a integração.** Cobrir sessão expirada, troca de conta, falha de rede, duas edições concorrentes, repetição de requisição, importação legada, migração entre origens e recuperação offline. Validar o documento no servidor e conferir a equivalência dos cálculos que também forem implementados em Go.

### Exemplo de contrato HTTP a avaliar

| Operação | Rota candidata | Comportamento proposto |
| --- | --- | --- |
| Cadastro e login | `POST /api/v1/auth/register` e `POST /api/v1/auth/login` | Integrar os formulários atuais |
| Sessão e saída | `GET /api/v1/auth/session` e `POST /api/v1/auth/logout` | Restaurar ou encerrar a sessão |
| Ler planejamento | `GET /api/v1/planning` | Documento v1 da conta e revisão em `ETag` |
| Criar planejamento | `PUT /api/v1/planning` com `If-None-Match: *` | Criar somente se ainda não existir |
| Atualizar planejamento | `PUT /api/v1/planning` com `If-Match` | Gravação atômica condicionada à revisão lida. Se houver divergência, responder `412` e preservar a edição local para resolução |

Nenhuma dessas rotas existe no frontend entregue. Banco, infraestrutura AWS, provedor de identidade, política de senha, estratégia de sessão e sincronização permanecem em aberto neste relatório.

## 6. Experiência aprovada

Preserve a identidade do Brand Kit, a fonte Outfit local, os ícones Carbon, os 133 identificadores pesquisáveis, os temas claro e escuro e o padrão Grafite mineral C em cantos opostos. Painéis têm seis lados. Controles e fundos de ícones têm oito. Rui e as facetas do resumo ficam separados em todas as larguras.

O resumo usa pose 06 no mês vazio, 03 com Lavanda no saldo zerado, 11 com Turquesa noturno A no positivo e 04 com Rubi no negativo. Entradas usam seta para cima em Turquesa e gastos usam seta para baixo em Rubi. Login usa pose 08 e cadastro usa pose 10. Preserve as transições com suporte a movimento reduzido. Em janelas baixas, a tela toda do diálogo rola e o planejamento permanece parado.

Na v39, os botões habilitados mudam suavemente de cor ao passar o mouse. A confirmação de lançamento salvo tem fundo translúcido e desaparece em 1,8 s, incluindo uma transição de saída de 200 ms.

## 7. Execução, evidências e pendências

Na raiz do projeto, execute o servidor local e abra `http://127.0.0.1:4173/`. Os dois comandos de teste podem ser executados em outro terminal.

```powershell
python -m http.server 4173 --bind 127.0.0.1 --directory app --protocol HTTP/1.1
node --test tests/domain.test.js tests/pwa.test.js
python tests/browser.py
```

Na última validação da entrega, passaram 17 testes Node e a suíte de Chrome em perfil temporário, incluindo 20 combinações de largura e tema, atualização da v12, backup, fluxos principais e recarregamento offline. As telas móveis foram simuladas. Permanecem pendentes Safari, iPhone e iPad físicos, instalação pela tela inicial, teste com backup real e auditoria completa de acessibilidade. Consulte `README.md` e as imagens de `docs/`.

## 8. Sua resposta como centralizador

Confirme o contexto incorporado. Resuma o estado atual, as decisões aprovadas e as pendências. Liste as decisões que exigem alinhamento entre frontend e back-end em ordem de dependência. Preserve o escopo já aprovado. Esta mensagem não autoriza implementação, mudança de arquitetura, migração de dados, provisionamento, publicação, commits ou pushes.
