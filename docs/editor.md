# Editor

## Coordenadas

- **Documento:** milímetros. Eixo X para a direita, **Y para baixo** (convenção de tela e do Konva).
- **Tela:** px CSS. `tela = documento × scale + (x, y)` — ver `features/editor/viewport/viewport.ts`.
- **Zoom 100% = 0,1 px/mm** (1 m = 100 px). Limites: 5% a 20 000%.
- O zoom e o pan mudam só a viewport (estado de interface), nunca o documento.

## Navegação

| Ação | Como |
|---|---|
| Zoom no cursor | Roda do mouse |
| Mover a vista | Botão do meio arrastando, ou Espaço + botão esquerdo |
| Zoom centrado | Botões − / + na barra de status |
| Voltar a 100% com a origem no centro | Clique no percentual |

## Camadas do Konva

Fixas e técnicas (as camadas do usuário serão `Group`s dentro da de conteúdo):

1. **Grade** — um único `Shape` desenhado em coordenadas de tela, sem eventos. Adaptativa:
   o menor passo legível (≥ 10 px) entre 1 cm, 5 cm, 10 cm, 50 cm, 1 m… e linhas de destaque a cada 10 passos.
   Os eixos da origem aparecem em azul.
2. **Conteúdo** — tarefa 1.5.
3. **Interação** (seleção, transformador, guias) — tarefa 2.2.

A grade exibida é só referência visual; o passo de encaixe é `settings.gridMm` (snap na 2.2).

## Stores

| Store | Conteúdo | Salvo no projeto? |
|---|---|---|
| `documentStore` | o `ProjectDocument` aberto | sim (Fase 3) |
| `viewportStore` | tamanho do canvas, zoom/pan, cursor em mm | não |
| `uiStore` | painéis abertos | não |
