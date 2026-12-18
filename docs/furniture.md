# Móveis

Proposta aprovada na tarefa 4.4. Entregas: **4.4a** (catálogo e colocação) e **4.4b** (encostar na parede,
painel completo, espelhar).

## Catálogo (`domain/furniture/catalog.ts`)

Embutido no app, sem download. **Desenhos originais**, feitos de formas simples (`rect`, `ellipse`, `line`)
numa caixa normalizada: x de 0 a 1 na largura, y de 0 a 1 na profundidade, com as **costas em y = 0** (o lado
que encosta na parede). `domain/furniture/symbol.ts` (`placeShape`) leva cada forma para mm; o mesmo
desenho serve ao canvas (Konva) e às miniaturas (SVG). Traços com espessura fixa na tela; preenchimento
opaco, que cobre o piso; `accent` = forma cheia na cor do traço (TV, torneira, ralo).

88 itens em 11 categorias, com medidas usuais no Brasil (cama de casal 1,38 × 1,88 m, queen 1,58 × 1,98 m,
solteiro 0,88 × 1,88 m…). Cada item tem largura, profundidade, altura (para o 3D), `againstWall` (tem
costas: encosta na parede) e palavras-chave. `searchCatalog` ignora acentos e maiúsculas.

Ampliação do catálogo (tarefa 4.4c, parte 1):

- **Sala de jantar** (categoria nova): mesas de 2, 4 (antes em Cozinha; mesmo id), 6 e 8 lugares (8 = 3 por
  lado + cabeceiras), mesa redonda de 4 lugares (Ø 1,10 m, pedestal), aparador, buffet e cristaleira (portas
  e prateleira de vidro). As mesas com cadeiras saem de `domain/furniture/dining.ts`: a mesma disposição gera
  o símbolo 2D e os blocos 3D (cadeiras com o encosto para fora, 30 cm visíveis além do tampo, 5 cm de folga).
- **Cozinha** (mais): balcão (gabinete), bancada com cooktop de 5 bocas, torre quente (forno e micro-ondas
  embutidos), micro-ondas sobre bancada (no 3D, de 90 cm a 1,20 m), armário aéreo (de 1,50 m a 2,20 m; na
  planta, com a cruz que indica o que fica acima do corte), ilha, banqueta, lava-louças e geladeira duplex
  inox (sem troca de cor: o material principal é metal).

Parte 2:

- **Quarto** (mais): cama king (1,93 × 2,03 m), beliche (camas a 20 cm e 1,10 m, com escada e grade),
  berço (0,70 × 1,30 m, grades vazadas), cômoda, penteadeira (com espelho), escrivaninha (com gaveteiro),
  recamier (pé de cama, estofado) e guarda-roupa de 2 portas.
- **Banheiro** (mais): gabinete com cuba, bancada com 2 cubas, bidê, box retangular (1,20 × 0,80 m),
  armário com espelho (no 3D, de 1,20 m a 1,90 m; na planta, com a cruz de "acima do corte") e banheira de
  imersão oval (solta, sem encostar na parede; no 3D é um volume cheio, sem o vão interno).

Parte 3:

- **Sala** (mais): sofá de canto em L (2,40 × 1,70 m, canto à esquerda; espelhar põe à direita), sofá com
  chaise (2,60 × 1,60 m, chaise à direita), pufe, mesa lateral (pedestal), painel com TV (painel na parede,
  bancada suspensa e TV de 1,08 m) e lareira.
- **Escritório** (mais): mesa de reunião de 8 lugares (2,40 × 1,10 m, mesmo gerador das mesas de jantar),
  mesa em L, estante de livros (prateleiras abertas), arquivo de aço de 4 gavetas, cadeira giratória e armário
  alto de 2 portas.

Parte 4 (categorias novas):

- **Área externa**: churrasqueira (bancada a 90 cm, coifa e chaminé), mesa de jardim redonda (4 cadeiras),
  espreguiçadeira (encosto inclinado), piscina retangular (3 × 6 m; no 3D, borda de 10 cm e a água — a
  vista 3D não escava o chão), guarda-sol (Ø 2,50 m) e banco de jardim.
- **Decoração**: tapete retangular e redondo (1 cm de altura), luminária de piso, quadro (no 3D, de 1,30 m
  a 1,90 m), espelho de chão e cortina (pregas; 2,60 m).
- **Plantas**: planta pequena e grande (costela-de-adão) em vaso, palmeira em vaso, árvore (Ø 3 m, 5 m de
  altura), arbusto e floreira. No 3D, material novo `plant` (folhagem verde); caules e troncos usam `door`.
- **Garagem**: carro sedã e SUV (carroceria na cor escolhida, vidros, rodas), moto, bicicleta, vaga de
  garagem (2,50 × 5 m, só as faixas, frente aberta) e bancada de ferramentas (com painel).

Material novo `water` (piscina). A cor escolhida no painel troca tecido, senão madeira, senão branco, senão
folhagem: nas plantas em vaso muda o vaso; na árvore e no arbusto, a folhagem; no carro, a carroceria.

`hitWholeBox`: item desenhado só com linhas (a vaga) recebe um retângulo transparente para o clique valer
na caixa inteira; os outros continuam clicáveis só onde há desenho.

Tapetes ficam na ordem em que foram colocados: um tapete posto depois do sofá cobre o sofá na planta; use
**Enviar para trás** (Ctrl+[).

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
