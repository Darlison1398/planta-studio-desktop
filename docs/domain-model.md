# Modelo de domínio

Código em `desktop/src/domain/`. TypeScript puro: sem React, Konva, Tauri ou Zustand.
Os **esquemas Zod são a fonte dos tipos** (`z.infer`), então tipo e validação nunca divergem.

## Unidades (`units/length.ts`)

- Tudo no documento é **milímetro** (`Mm`). Valores convertidos são arredondados a 0,001 mm.
- `formatLength(mm, unidade)` → texto para a tela: `3,00 m`, `80 cm`, `120 mm` (pt-BR, sem separador de milhar).
- `parseLength(texto, unidadePadrão)` → mm. Aceita `3,5`, `3.5`, `,8`, `350cm`, `0,80 m`, `120 mm`.
  Sem unidade, usa a padrão. Não aceita separador de milhar (`1.200` = 1,2).
- `units/decimal.ts`: `parseDecimal`/`formatDecimal` para números sem unidade (graus, porcentagem).
- Pixels de tela não pertencem ao domínio: a conversão mm ↔ tela fica na viewport (tarefa 1.4).

## Documento (`model/document.ts`)

```
ProjectDocument
  schemaVersion: 3          → versões antigas passam por migrateDocument (1 → 2: wallNodes vazio;
                              2 → 3: views vazio)
  id                        → igual ao id do projeto (nome e datas ficam no SQLite)
  settings { displayUnit: 'm'|'cm', gridMm, snapToGrid }
  layers: Layer[]           → do fundo para o topo; mínimo 1
     Layer { id, name, visible, locked, opacity, elementIds[] (fundo → topo) }
  elements: { [id]: Element }   → image | wall | opening (porta/janela, docs/openings.md) | room (docs/rooms.md) | dimension (docs/dimensions.md)
  wallNodes: { [id]: { id, x, y } }   → nós do grafo de paredes (docs/walls.md)
  views: [{ id, name, mode: orbit|walk, position, target }] → vistas 3D salvas, em mm (docs/3d.md)
```

`parseDocument(dados)` é a única porta de entrada para dados externos (arquivo, banco).
Além da forma, ela valida a **integridade referencial**: cada elemento está em exatamente uma
camada, que é a indicada no seu `layerId`, e toda referência aponta para algo existente.

## Elementos (`model/elements.ts`)

União discriminada por `type`. Cada tipo entra na tarefa que o implementa.

| Tipo                        | Tarefa  | Campos próprios                                                                                         |
| --------------------------- | ------- | ------------------------------------------------------------------------------------------------------- |
| `image`                     | 1.3     | `assetId`, `transform`, `widthMm`, `heightMm`, `opacity`                                                |
| `wall`, `door`, `window`    | 4.1–4.2 | (planejado)                                                                                             |
| `room`, `dimension`, `text` | 4.3     | (planejado)                                                                                             |
| `furniture`                 | 4.4     | `catalogId`, `transform`, `widthMm`, `heightMm` (profundidade), `tallMm`, `mirrored` — ver furniture.md |

Comuns a todos: `id`, `layerId`, `name?`, `visible`, `locked`.

## Operações (`model/operations.ts`)

Alterações de um **rascunho** do documento: `addLayerOnTop`, `addElement`, `setElementGeometry`
(posição, rotação e tamanho), `removeElements`, `updateLayer`, `moveLayer`, `removeLayer` (nunca a última),
`updateElement` (nome, visibilidade, bloqueio, opacidade), `updateSettings`, `insertElementAfter` (duplicar) e
`moveElementInLayer` (ordem dentro da camada). As de atualização validam o resultado
com o esquema Zod. Lançam erro em uso inválido
(camada inexistente, id repetido). Nunca são chamadas sobre o estado real: rodam dentro de um comando.

## Comandos (`commands/commands.ts`)

Um `Command` é uma alteração com nome: `{ type, label, run(rascunho) }`. Exemplo: `imageImported(camada, imagem)`
→ tipo `ImageImported`, rótulo "Importar planta.png". Outros: `elementsGeometryChanged` (`ElementMoved`,
`ElementResized`, `ElementRotated` — "Mover 3 elementos"), `elementsRemoved`, `elementRenamed`,
`elementOpacityChanged`, `elementsDuplicated` (gera os ids das cópias fora de `run`, para quem chamou selecioná-las),
`elementsReordered`, `layerRenamed`, `layerVisibilityChanged`, `layerLockChanged`, `layerMoved`, `layerRemoved` e
`settingsChanged`. Um comando pode combinar várias operações e é desfeito
como uma unidade. Os tipos crescem com as tarefas (`ElementMoved`… na 2.2, `WallCreated` na 4.1).

## Consultas (`model/queries.ts`)

`isSelectable`, `selectableElementsInRect` (seleção por retângulo), `allSelectable`, `contentBounds`
(enquadrar), `canReorder` e `describeElements` (texto dos rótulos).

## Geometria (`geometry/`)

- `bounds.ts`: retângulo envolvente de elementos girados, interseção, retângulo entre dois cantos, normalização de ângulos.
- `snap.ts`: encaixe de valores e de elementos na grade (pelo canto do retângulo envolvente).

## Imagens (`images/imageFile.ts`)

Formatos aceitos reconhecidos pela assinatura dos bytes (PNG, JPEG, WEBP) e limites de tamanho:
50 MB por arquivo, 12 000 px por lado, 50 megapixels.

**Convenção de `transform`:** `x`/`y` são o **centro** do elemento, em mm. A rotação (graus,
sentido horário) é em torno do centro, então girar não muda a posição.

## Paredes (`walls/`)

Grafo de nós e paredes; decisões em `docs/walls.md`.

- `model/elements.ts`: `WallElement { startNodeId, endNodeId, thicknessMm, heightMm }`, padrões de 15 cm e 2,70 m.
  Imagens são `TransformableElement` (`isTransformable`): só elas passam pela caixa de mover/girar/redimensionar.
- `walls/geometry.ts`: segmentos, paredes num nó, projeção no segmento, trava de 45°, ponto a uma distância.
- `walls/outline.ts`: `wallOutlines(doc)` — contorno de cada parede com as junções (esquadria entre vizinhas,
  chanfro acima do limite, nó no contorno para preencher T e cruz).
- `walls/operations.ts`: `drawWall` (cria nós, divide a parede atingida para o T, recusa parede curta ou repetida
  com `WallError`), `splitWall`, `wallLayerId`. Coordenadas de nós arredondadas a 0,001 mm.
- `walls/snap.ts`: `snapWallPoint` — nó → eixo de parede → grade; só paredes visíveis atraem.
- Comando `wallDrawn` (ids gerados fora do `run`; cria a camada "Paredes" na primeira parede).
- `walls/edit.ts`: `moveNodes`, `moveNode` (ponto, unir a nó, T sobre parede), `mergeNodes`, `healNodes`,
  `setWallLength`, `updateWalls` (limites em `WALL_LIMITS`), `duplicateWalls`. Lança `WallError` se alguma
  parede ligada ficaria curta demais; o comando inteiro é recusado.
- Comandos de edição: `selectionMoved` (imagens + nós), `wallNodeMoved`, `wallsChanged`, `wallLengthChanged`;
  `elementsDuplicated` aceita paredes.
- `removeElements` apaga também os nós que ficam soltos (`removeOrphanWallNodes`) e reúne paredes divididas
  (`healNodes`).

## Portas e janelas (`walls/openings.ts`)

Decisões em `docs/openings.md`. `openings.ts`: referencial da parede (`wallFrame`, `framePoint`, `toFrame`),
`openingProblem` (cabe? sobrepõe?), `placeOpening`, `assertOpeningsFit` (chamada pelas operações de edição de
parede), `openingCenters`/`reattachOpenings` (dividir e reunir), `cutOutline` (vãos) e `openingSymbol`.
`openingPlacement.ts`: onde a abertura cai com o cursor. `display.ts`: pedaços e símbolos para o canvas.
`WallError` mora em `walls/errors.ts`. Comandos `openingPlaced`, `openingChanged` (`updateOpening`, com
limites e checagem da altura da parede) e `openingsFlipped`.

## Ambientes (`rooms/`)

Decisões em `docs/rooms.md`. `polygon.ts` (área, perímetro, cruzamento, rótulo), `rooms.ts` (faces do grafo,
`faceAt`, `innerPolygon`, `roomPolygon`, `reconcileRooms` — chamado por `splitWall`, `mergeNodes`,
`healNodes` e `removeElements`), `operations.ts` (`addRoom`, `updateRoom`, `roomLayerId`). Comandos
`roomCreated` e `roomChanged`.

## Cotas (`dimensions/`)

Decisões em `docs/dimensions.md`. `dimensions.ts`: `resolveAnchor`, `dimensionEnds`, `dimensionGeometry`,
`offsetThrough`, `snapDimensionPoint`, `addDimension`, `setDimensionOffset` e `reconcileDimensions`.
`walls/links.ts` (`captureLinks`, `restoreLinks`, `renameNode`) reúne o que depende do grafo (ambientes e
cotas) e é chamado por `splitWall`, `mergeNodes`, `healNodes` e `removeElements`. Comandos `dimensionCreated`
e `dimensionOffsetChanged`.

## Móveis (`furniture/`)

Decisões em `docs/furniture.md`. `catalog.ts` (itens, `catalogItem`, `searchCatalog`), `symbol.ts`
(`placeShape`), `operations.ts` (`furnitureLayerId`, `addFurniture`, `updateFurniture`), `wallSnap.ts`
(`snapFurnitureToWall`). Comandos `furniturePlaced`, `furnitureChanged`, `furnitureMirrored`. Móveis são
`TransformableElement` (como imagens): os comandos de geometria e duplicar valem para eles.
