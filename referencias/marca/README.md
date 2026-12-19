# Rui | Brand Kit Final

Dezembro de 2026. Identidade aprovada do projeto Meu Orçamento. Este pacote é referência para frontend; não contém alterações da PWA.

## Decisões

- Nome: Rui. Assinatura verbal: “Seu companheiro para planejar as finanças.”
- Posicionamento: planejamento financeiro voltado para o futuro. PWA estática, não agente de IA.
- Regra: Disponível para viver = Entradas − Gastos fixos; o saldo é distribuído entre as semanas do período.
- Logotipo: desenho 01 + lettering Chakra Petch Medium 500, R maiúsculo, losango Turquesa no i. Marfim no lettering escuro; Chumbo no lettering claro.
- Modo escuro: variante C2, apoio facetado Sálvia, sem recolorir o mascote. A base C2 usa um polígono externo que acompanha a silhueta; o desenho original é aplicado sobre ela.
- Margem de segurança: 1X, sendo X a altura do losango; medida a partir do limite externo (inclusive da base C2).
- Tamanhos recomendados: logo completa ≥120px largura (preferência ≥160px); símbolo isolado ≥40px altura (preferência ≥64px); lettering isolado ≥64px largura (preferência ≥96px). Validar no site real. Favicon e ícone de instalação são exceções.
- Favicon: desenho 01. Instalação e tela inicial: desenho 03.
- Interface: Outfit 400/500/600. Hierarquia: saldo 36/600, página 24/600, seção 20/500, subtítulo/valores 16/500, texto 14/400, auxiliar 12/400. Entrelinha 1,25 em títulos e 1,5 em texto; algarismos tabulares para valores.
- Iconografia: Carbon Icons, SVG, traços e geometria nativos, 16px auxiliar / 20px ações e categorias / 24px navegação. Para ícone 24px com apoio, fundo visível 32px, margem 4px, raio 6px; área de toque 44px.
- Tom de voz: próximo e direto, informal sem exageros. O cachorro comunica emoção; o texto informa. Não simular agente, não julgar, não usar diminutivos, emojis ou jargões desnecessários.

## Paleta Grafite Rubi

| Cor | HEX | Claro | Escuro |
|---|---|---|---|
| Grafite | #414743 | Texto secundário | Superfícies |
| Sálvia | #A1ADA5 | Divisórias e neutros | Texto secundário sobre Chumbo |
| Lavanda | #C4B0EA | Seleções e destaque | Seleções e destaque |
| Marfim | #F2F1ED | Fundo principal | Texto principal |
| Chumbo | #202522 | Texto principal | Fundo principal |
| Rubi | #B84C64 | Alertas/negativo | Alertas/negativo |
| Turquesa | #6BAEAA | Ações/positivo | Ações/positivo |

Use rótulos e sinais junto à cor. Verifique contraste na interface real; Marfim sobre Rubi tem contraste 4,37:1, inferior a 4,5:1 para texto normal.

## Estrutura do pacote

- Rui_Brand_Kit_Final.pdf: manual visual.
- mascote/: prancha WebP byte a byte igual ao arquivo aprovado e 12 recortes PNG transparentes preservados.
- logotipo/: lettering editável em curvas (SVG), variantes claro/escuro em PNG, símbolo claro, símbolo C2 escuro e base externa C2 em SVG. A base tem área de 486 × 518 px e recebe a pose 01 em 434 × 466 px com deslocamento de 26 px em cada lado. O vetor da base e do lettering não constitui uma vetorização do cachorro.
- fontes/: Chakra Petch Medium e Outfit Variable com as licenças SIL OFL.
- padroes/: 30 SVGs independentes das três geometrias em dez combinações cromáticas. Os arquivos da malha usam uma área contínua de 456 × 132 e 228 triângulos, sem rapport repetido. Cada faceta adjacente por aresta possui separação mínima de três níveis de opacidade antes do ajuste cromático. Em superfícies maiores, prefira adaptar/gerar outra malha contínua, não repetir o SVG como um ladrilho visível. O método é estático, não IA e não requer animações.
- frontend/rui-tokens.css: tokens de referência, não aplicados à PWA.

A variante C2 substitui a antiga aplicação em fundo escuro. A C3 não é a variante escolhida. As versões claras/escura da assinatura mantêm o desenho aprovado. Não recolorir nem forçar a ilustração raster a conter somente os sete HEX; seus pixels próprios foram preservados.

As 12 poses estão numeradas por ordem da prancha (esquerda para direita, de cima para baixo): 01 logo/favicon; 03 saldo positivo/ícone instalação; 04 saldo negativo; 05 saldo zerado; 06 estado vazio; 11 confirmação. 02, 08, 09 e 12 são alternativas, 07 e 10 reservadas. Não é necessário usar todos os desenhos.

## Fontes e biblioteca de ícones

- Chakra Petch: https://github.com/google/fonts/tree/main/ofl/chakrapetch
- Outfit: https://github.com/google/fonts/tree/main/ofl/outfit
- Carbon Icons: https://www.carbondesignsystem.com/building-blocks/foundations/icons/library e https://github.com/carbon-design-system/carbon

## Handoff

Preservar layout aprovado, funcionalidades, dados e regra de negócio. Barras de progresso representam exclusivamente tempo decorrido da semana. Validar contraste, margens, tamanhos e comportamento mobile na PWA real. Versões monocromáticas e exportação de tamanhos específicos de favicon/ícone por plataforma ficaram fora desta etapa; as poses de origem estão incluídas. Não se definiu domínio ou registro de marca; não foi realizada validação de originalidade.
