# Móveis

Proposta aprovada na tarefa 4.4. Entregas: **4.4a** (catálogo e colocação) e **4.4b** (encostar na parede,
painel completo, espelhar).

## Catálogo (`domain/furniture/catalog.ts`)

Embutido no app, sem download. **Desenhos originais**, feitos de formas simples (`rect`, `ellipse`, `line`)
numa caixa normalizada: x de 0 a 1 na largura, y de 0 a 1 na profundidade, com as **costas em y = 0** (o lado
que encosta na parede). `domain/furniture/symbol.ts` (`placeShape`) leva cada forma para mm; o mesmo
desenho serve ao canvas (Konva) e às miniaturas (SVG). Traços com espessura fixa na tela; preenchimento
opaco, que cobre o piso; `accent` = forma cheia na cor do traço (TV, torneira, ralo).

22 itens em 6 categorias, com medidas usuais no Brasil (cama de casal 1,38 × 1,88 m, queen 1,58 × 1,98 m,
solteiro 0,88 × 1,88 m…). Cada item tem largura, profundidade, altura (para o 3D), `againstWall` (tem
costas: encosta na parede) e palavras-chave. `searchCatalog` ignora acentos e maiúsculas.

## Modelo

Elemento `furniture`: `catalogId`, `transform` (centro + rotação), `widthMm` × `heightMm` (largura ×
profundidade na planta), `tallMm` (altura) e `mirrored`. É um **elemento transformável**, como a imagem:
mover, girar (encaixe em 45°/90°), redimensionar pela caixa, setas, duplicar, apagar e organizar vêm de graça.
`catalogId` desconhecido é desenhado como uma caixa. Ao colocar, o nome é o do item ("Cama de casal").

Camada **"Móveis"**, criada logo abaixo das paredes; a camada "Ambientes" fica sempre abaixo das duas (o piso
por baixo de tudo).

## Ferramenta Móveis (B)

Abre o painel do catálogo (por cima da borda esquerda do canvas, sem deslocar o desenho): busca, categorias,
miniaturas proporcionais com as medidas. Clicar num item o **prende ao cursor** em tamanho real; **R** gira
90°; **clique** coloca e o item continua preso, para colocar outro; **Esc** solta (clicar de novo no item
também). Trocar de ferramenta fecha o painel.

## Encostar na parede (`domain/furniture/wallSnap.ts`)

Itens com costas (`againstWall`: sofá, cama, guarda-roupa, pia, vaso, geladeira…) com o cursor a até 24 px
de uma face de parede (ou já entrando nela) **encostam as costas na face** e giram para ficar de frente para o
lado em que estão (dentro ou fora da casa); a prévia fica verde. O móvel não passa das pontas da parede. Se
um lado ficar perto de uma **parede perpendicular**, encosta nela também (canto). Sem parede perto — e
sempre para mesas, cadeiras, poltrona — as bordas encaixam na grade, na rotação escolhida com R. **Alt** solta
tudo. Vale ao colocar e ao **arrastar** um móvel sozinho (a rotação acompanha); arrastando vários juntos, só
grade.

## Painel e espelhar

Nome, posição do centro, largura e **profundidade** (com a trava de proporção), rotação e a seção **Móvel do
catálogo**: item e categoria, **altura do móvel** (1 cm a 20 m, para o 3D), **Espelhar** e **Medidas do
catálogo** (volta largura, profundidade e altura ao padrão; desabilitado se já estão). **F** espelha os
móveis selecionados (e continua invertendo portas; Shift+F, dobradiça). Comandos `furnitureChanged` e
`furnitureMirrored`.

Fora do escopo da 4.4: modelos 3D, importar blocos próprios (SVG/DWG), texturas, móveis paramétricos.
