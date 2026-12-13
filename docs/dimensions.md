# Cotas

Proposta aprovada na tarefa 4.3 (decisão 5). Entrega **4.3b**.

## Modelo

Elemento `dimension` (`domain/model/elements.ts`): `start`, `end` (pontas) e `offsetMm` — afastamento da
linha de cota na perpendicular (positivo = à esquerda de início→fim). Cota **alinhada**: mede a distância
entre as pontas (com Shift no segundo clique, horizontal ou vertical).

Cada ponta (`DimensionAnchor`) é:

| `kind`    | Presa a                                                                   | Acompanha as paredes |
| --------- | ------------------------------------------------------------------------- | -------------------- |
| `node`    | um canto (nó do grafo, no eixo)                                           | sim                  |
| `face`    | uma face de parede: `wallId`, `side` (left/right), `u` (mm do nó inicial) | sim                  |
| `opening` | borda de porta/janela: `openingId`, `edge` (from/to), `side`              | sim                  |
| `point`   | ponto fixo em mm                                                          | não                  |

Integridade: pontas ligadas apontam para nó, parede ou abertura existentes. Tipo novo, sem migração. Cotas
ficam na camada "Cotas", criada no **topo**, e são desenhadas por cima de tudo.

## Quando as paredes mudam

Mover/esticar: as pontas ligadas são recalculadas (também ao vivo durante o arraste). Mudanças no grafo
(dividir, reunir, unir cantos, apagar) passam por `captureLinks`/`restoreLinks` (`domain/walls/links.ts`, o
mesmo caminho dos ambientes): a ponta que deixou de resolver, ou que mudou de lugar porque a referência
mudou, é religada pelo ponto onde estava — a um nó ali, a uma face que passa ali — ou vira **ponto fixo**.
Assim uma cota numa face sobrevive à parede ser dividida (T) ou reunida; apagar a parede e seus cantos deixa
a cota com pontas fixas, sem sumir.

## Ferramenta Cota (M)

Três cliques: **início**, **fim**, **afastamento** (a linha passa pelo terceiro ponto). Encaixe por prioridade
(10 px): **canto** (círculo laranja) → **borda de porta/janela** numa face (quadrado azul) → **face de
parede** (ponto verde) → **grade** (cruz); Alt desliga. Shift alinha o fim com o início (horizontal ou
vertical). Esc cancela. A medida aparece ao vivo.

## Desenho técnico

`canvas/elements/DimensionShape.tsx` (usado pela cota e pela prévia): linhas de chamada (com folga junto ao
ponto medido e passando da linha de cota), linha de cota, traços a 45° nas pontas e o valor na unidade do
projeto, do lado de fora, nunca de cabeça para baixo (vertical lê de baixo para cima). Espessuras e textos
com tamanho fixo na tela.

## Edição

Clique na linha (ou no texto) seleciona; **arrastar** muda o afastamento (passos da grade; Alt solta).
Painel: medida, a que cada ponta está presa, afastamento editável e **Trocar de lado**. Delete apaga.

Fora do escopo: cotas automáticas (cadeia de uma parede com os vãos), cotas angulares, editar as pontas de
uma cota existente (apague e refaça).
