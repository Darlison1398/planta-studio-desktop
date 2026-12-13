# Móveis

Proposta aprovada na tarefa 4.4. Entregas: **4.4a** (catálogo e colocação, esta) e **4.4b** (encostar na
parede, painel completo, espelhar).

## Catálogo (`domain/furniture/catalog.ts`)

Embutido no app, sem download. **Desenhos originais**, feitos de formas simples (`rect`, `ellipse`, `line`)
numa caixa normalizada: x de 0 a 1 na largura, y de 0 a 1 na profundidade, com as **costas em y = 0** (o lado
que encosta na parede). `domain/furniture/symbol.ts` (`placeShape`) leva cada forma para mm; o mesmo
desenho serve ao canvas (Konva) e às miniaturas (SVG). Traços com espessura fixa na tela; preenchimento
opaco, que cobre o piso; `accent` = forma cheia na cor do traço (TV, torneira, ralo).

22 itens em 6 categorias, com medidas usuais no Brasil (cama de casal 1,38 × 1,88 m, queen 1,58 × 1,98 m,
solteiro 0,88 × 1,88 m…). Cada item tem largura, profundidade, altura (para o 3D), `againstWall` (tem
costas, usado na 4.4b) e palavras-chave. `searchCatalog` ignora acentos e maiúsculas.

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
também). As bordas do móvel encaixam na grade (Alt solta). Trocar de ferramenta fecha o painel.

## Painel

Por enquanto, o painel comum dos elementos transformáveis: nome, posição do centro, largura e
**profundidade**, rotação. Altura, espelhar e "Medidas do catálogo" chegam na 4.4b.

Fora do escopo da 4.4: modelos 3D, importar blocos próprios (SVG/DWG), texturas, móveis paramétricos.
