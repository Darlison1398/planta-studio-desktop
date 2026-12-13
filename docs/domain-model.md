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
  schemaVersion: 1          → migrações entram em parseDocument quando houver v2
  id                        → igual ao id do projeto (nome e datas ficam no SQLite)
  settings { displayUnit: 'm'|'cm', gridMm, snapToGrid }
  layers: Layer[]           → do fundo para o topo; mínimo 1
     Layer { id, name, visible, locked, opacity, elementIds[] (fundo → topo) }
  elements: { [id]: Element }
```

`parseDocument(dados)` é a única porta de entrada para dados externos (arquivo, banco).
Além da forma, ela valida a **integridade referencial**: cada elemento está em exatamente uma
camada, que é a indicada no seu `layerId`, e toda referência aponta para algo existente.

## Elementos (`model/elements.ts`)

União discriminada por `type`. Cada tipo entra na tarefa que o implementa.

| Tipo | Tarefa | Campos próprios |
|---|---|---|
| `image` | 1.3 | `assetId`, `transform`, `widthMm`, `heightMm`, `opacity` |
| `wall`, `door`, `window` | 4.1–4.2 | (planejado) |
| `room`, `dimension`, `text` | 4.3 | (planejado) |
| `furniture` | 4.4 | (planejado) |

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
