# Rui — diagnóstico da PWA v12

Inspeção de 15/12/2026. A implementação de referência permanece intacta. A proposta foi aprovada e implementada em `app/`. Consulte o [README](../README.md) para as decisões finais e os testes.

## Referências

- `referencias/pwa/` contém a extração de `meu-orcamento-pwa-formato-datas.zip`.
- `referencias/marca/` contém a extração de `Rui_Brand_Kit_Final_Ativos.zip`, incluindo fontes, licenças, tokens, logotipos, padrões e 12 poses.
- O PDF da raiz contém as mesmas nove páginas do PDF do ZIP, com metadados adicionais. Usar o manual da raiz.
- A pasta inicial não contém repositório Git nem suíte de testes executável. O README da PWA relata testes anteriores.

## Comportamento a preservar

- `model.js` valida dados e calcula em centavos inteiros. Disponível para viver é a soma das entradas menos os gastos fixos do mês selecionado. As marcações de recebimento e pagamento são mensais e informativas.
- O período padrão é o mês civil. O personalizado pode atravessar meses e ter até 366 dias inclusivos. A mudança de datas altera a distribuição do saldo do mês selecionado. Os blocos recebem parcelas iguais, com eventual diferença de um centavo distribuída a partir do primeiro bloco, inclusive em déficits.
- A edição de recorrência afeta a série. A exclusão pode atingir a série ou só uma ocorrência. A cópia aceita um mês anterior, conserva as recorrências comuns, copia os demais itens da origem como pontuais e exclui as ocorrências exclusivas do destino apenas naquele mês. Preserva datas e reinicia marcações do destino.
- Categorias são separadas por tipo. O arquivamento mantém histórico, nome e ícone. Outros é reservado. Os formulários ordenam as opções alfabeticamente. A gestão omite contagens. A análise inclui categorias arquivadas e gastos independentemente do pagamento, respeita exceções e volta ao mês corrente ao sair.
- `app.js` reúne estado, persistência, eventos, renderização e parte das regras de edição e exclusão. As três telas compartilham navegação inferior e formulários nativos. Manter a exibição de mês e ano como “Dezembro 2026”.
- Preservar `meu-orcamento-v1`, JSON `version: 1`, IDs, ícones e validação de backups antigos. A validação aceita somente cores da lista legada. Substituir essa lista pela paleta da marca invalidaria backups. Mapear cores para os tokens apenas na apresentação.
- Preservar a identidade de instalação e o escopo do Manifest, além da origem ao atualizar instalações existentes. Uma prévia em outra origem não compartilha o armazenamento. O service worker v12 usa cache de recursos locais e prioriza a rede.

## Verificação da referência

Chrome 159 sem interface gráfica, perfil isolado, HTTP local e dados sintéticos em memória. Inspeção visual em modo escuro a 1366 × 900 e 390 × 844. Medição adicional a 820 × 1080. São dimensões simuladas.

- As grades dos totais e dos painéis usam proporções diferentes. A 1366 px, o início da segunda coluna diverge em cerca de 29 px. Entradas e gastos estão empilhados à direita.
- Um lançamento de R$ 84 apareceu antes de outro de R$ 1.700. O grupo permaneceu aberto após mudar de mês e após sair e voltar à tela. A marcação é visualizada apenas nos itens. Falta atalho para o mês atual.
- A barra do resumo mede saldo sobre entradas. As semanas só destacam a atual. O temporizador verifica apenas mudança de dia.
- Passaram 21 combinações de duração e saldo para divisão semanal, incluindo ano bissexto, saldo negativo e período de 366 dias. Foram conferidos limites e soma das parcelas. Também passaram verificações pontuais de backup sem categorias, marcações, exceção mensal, histórico arquivado e cópia. O service worker foi ativado e a página recarregou com a rede desabilitada.
- Faltam testes persistentes, atualização entre versões, instalação, Safari, aparelhos físicos e validação com backup real. Nenhum dado pessoal foi usado.

## Proposta de evolução

1. Criar uma cópia de trabalho separada e testes de regressão. Manter JavaScript nativo. Isolar armazenamento, estado e telas em etapas, extraindo de `app.js` as regras que ainda dependem dos formulários.
2. Unificar a grade desktop com Entradas, Gastos fixos em destaque e Orçamento semanal. Preservar a prioridade do orçamento semanal no celular. Adicionar “Mês atual”, recolher grupos na navegação, ordenar itens por valor e atenuar e riscar o título dos grupos concluídos.
3. Preservar o cálculo de datas civis em blocos de sete dias. Calcular o tempo transcorrido entre o início local de cada bloco e o início local do dia seguinte ao último dia, limitado a 0–100%. Testar mudanças de fuso e horário de verão, retomada da PWA e bloco final curto. Proposta para discussão — retirar a barra financeira do resumo para evitar confusão com as barras semanais.
4. Aplicar Outfit, paleta Grafite Rubi, assinatura clara e variante escura C2. Usar uma pose contextual no resumo quando houver espaço, favicon 01 e instalação 03. Sinalizar déficit com sinal, texto e Rubi. Manter a navegação sem transições.
5. O kit indica Carbon e não inclui os SVGs dessa biblioteca. A PWA contém 133 ícones selecionáveis próprios e um reservado. Proposta para discussão — mapear os identificadores para equivalentes Carbon locais, conservar busca e histórico e revisar equivalências ambíguas antes da troca.
6. Incluir os novos ativos no cache e testar atualização da v12, uso offline, importação e exportação, teclado, contraste, temas e diferentes larguras. Registrar separadamente resultados em navegadores, simulações e dispositivos físicos.
