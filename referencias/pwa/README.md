# Meu orçamento — primeira versão

PWA estática, em português, sem dependências de terceiros. Não é uma versão publicada e **não possui sincronização iCloud**.

## Executar

Em um computador, descompacte e execute `python -m http.server 8000` na pasta que contém `index.html`. Abra `http://localhost:8000` no navegador. Para instalar no iPhone/iPad, publique os arquivos estáticos em um servidor HTTPS de sua escolha (não inclua dados financeiros no repositório). No Safari, abra o endereço publicado, toque em Compartilhar > Adicionar à Tela de Início e habilite Abrir como App Web, quando disponível. Repita no iPad.

## Uso

- Selecione o mês e cadastre entradas e gastos fixos. Uma entrada ou despesa pode ser pontual ou recorrente, com início e término opcionais para a recorrência (o início é obrigatório).
- Por padrão, o período é o mês civil; altere as datas no painel de orçamento semanal. Cada bloco de até sete dias recebe uma parcela igual, com ajuste de centavos. O período pode atravessar meses; o saldo permanece o do mês selecionado.
- Ao excluir um lançamento recorrente, escolha apenas o mês selecionado ou a série inteira. As exclusões mensais permanecem nos backups e ao editar a série. Editar os demais campos de uma recorrência continua alterando a série inteira. Não há snapshots históricos nesta versão.
- Copiar de outro mês substitui apenas os lançamentos do mês de destino, mantendo o período semanal e os demais meses. Recorrências comuns aos dois meses permanecem vinculadas à série; demais lançamentos da origem são copiados como pontuais. Recorrências exclusivas do destino são excluídas somente daquele mês. Confirme antes de substituir, inclusive se a origem estiver vazia.
- Os checkboxes de entradas recebidas e gastos pagos são independentes por mês, não alteram os totais e são armazenados nos backups. A cópia reinicia ambas as marcações apenas no destino.
- O app começa sem dados financeiros. Os valores ficam no armazenamento local do navegador/app de cada dispositivo. Exporte backups regularmente. A importação substitui os dados locais; é possível guardar o JSON no iCloud Drive manualmente, mas isso não constitui sincronização automática.
- O service worker prevê uso offline após carregamento inicial por HTTPS. Instalação, modo offline e interface Safari não foram testados em dispositivos reais.

## Sincronização Apple

CloudKit JS requer um container e token de API configurados na conta de desenvolvedor Apple. A documentação da Apple descreve o uso web com o mesmo banco de dados de um app CloudKit nativo. Não há credenciais ou container configurados neste projeto. Não presuma que uma PWA avulsa tem acesso automático à conta iCloud. A integração deve ser definida e validada antes de uso definitivo.

Referências: https://developer.apple.com/documentation/cloudkitjs ; https://developer.apple.com/documentation/cloudkit/obtaining-an-api-token-for-an-icloud-container ; https://developer.apple.com/programs/whats-included/

## Validação

Sintaxe JavaScript verificada com Node. Nove verificações de lógica passaram, incluindo cálculo do saldo da planilha (R$ 795,00), divisão semanal (R$ 397,50), recorrências futuras, finalização de recorrência, ano bissexto, arredondamento e valores monetários. O ambiente bloqueou navegação de navegador automatizado; testes de interface e instalação permanecem pendentes.

### Atualização: cópia mensal e pagamentos

Testes Node de cópia, exclusão restrita ao destino, preservação de meses vizinhos e períodos, recorrências compartilhadas, origem vazia, cópia repetida, checkbox independente por mês, totais inalterados e backup passaram. A navegação automatizada no Chromium foi bloqueada tanto por arquivo local quanto por HTTP local; interface e instalação real permanecem sem validação.

### Atualização: cores e entradas recebidas

Cores semânticas por seção, ação de cópia abaixo dos lançamentos e marcações de entradas recebidas independentes por mês. A chave de armazenamento e a versão do formato permanecem iguais. Testes Node de compatibilidade, marcação/desmarcação, totais, cópia e preservação dos demais meses passaram. Navegação direta por arquivo no Chromium foi bloqueada; instalação em dispositivo real não validada.

### Atualização: categorias e análise

- Menu inferior: Planejamento, Categorias e Análise. Os formulários de lançamento preservam descrição, valor, tipo, frequência, mês inicial e mês final opcional, com o novo campo Categoria.
- Categorias de entrada e gasto independentes. Outros é reservado. Categorias excluídas são arquivadas, preservando os lançamentos existentes, recorrências e relatórios. A seleção para novos lançamentos omite categorias arquivadas. Renomear ou trocar o ícone de uma categoria ativa modifica sua apresentação nos registros vinculados, como um cadastro compartilhado. Recriar uma categoria gera um novo identificador.
- Os grupos são ordenados pelo subtotal decrescente. A análise soma despesas previstas no mês ou intervalo inclusivo, respeitando exclusões mensais; ao sair, retorna ao mês corrente.
- A chave localStorage e o formato version:1 são mantidos; backups antigos recebem categorias iniciais, e lançamentos sem categoria aparecem em Outros. Faça um backup antes de atualizar e não volte a versões anteriores, que não reconhecem o cadastro novo.
- Ícones SVG locais, sem dependências remotas. Cache offline atualizado para v8.
- Validação: dez grupos de testes Node passaram (migração, ordenação, intervalos, arquivamento, cópia, backups, checkboxes, integridade, intervalo vazio e funções anteriores). Testes de interação no Chromium com HTML, CSS e scripts locais injetados e armazenamento simulado passaram; navegação direta bloqueada pelo ambiente. Não foram validados instalação, service worker em produção, persistência real do navegador nem Safari em dispositivo real.

- Biblioteca de ícones: 133 opções selecionáveis, com busca por nome em português (sem distinção de acentos). Os ícones anteriores e seus identificadores permanecem válidos.

### Correção do seletor de mês (v11)

- Seletor da análise com área visual de largura controlada, independente do tamanho intrínseco do input nativo. Mantém o seletor nativo e exibe o mês em português. Correção aplicada aos modos Mês e Intervalo.

### Padronização de mês e ano (v12)

- Exibição de mês e ano como “Dezembro 2026” no planejamento, análise, recorrências, mensagens e formulários. Seletores nativos continuam disponíveis e podem seguir o idioma do sistema quando abertos. Datas com dia e nomes de backups mantêm os formatos anteriores. Nenhuma alteração no modelo de dados.
