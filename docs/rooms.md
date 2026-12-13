# Ambientes

Proposta aprovada na tarefa 4.3 (ambientes e cotas). Entregas: **4.3a** ambientes e **4.3b** cotas (`docs/dimensions.md`).

## Modelo

Elemento `room` (`domain/model/elements.ts`): `name` (obrigatório), `color` (chave de uma paleta curta:
neutral, sand, sage, sky, rose, lavender — o canvas traduz em cor) e `boundary`:

- `{ kind: 'walls', nodeIds }` — **ligado às paredes**: sequência de nós de uma região fechada. O contorno
  é o **interno** (face das paredes) e acompanha mudanças nas paredes.
- `{ kind: 'free', points }` — **polígono livre** em mm (varanda, quintal, área sem parede).

Integridade: ligado aponta para nós existentes (≥ 3 distintos); livre tem área > 0 e não se cruza.
Tipo novo, sem migração. Ambientes ficam na camada "Ambientes", criada **abaixo** da camada das paredes.

## Regiões e área

- `domain/rooms/rooms.ts`: `wallFaces` — faces do grafo de paredes (percorre as meias-arestas em ordem de
  ângulo; poda antes as pontas soltas, então paredes que não fecham nada não atrapalham); `faceAt` — a menor
  região que contém o ponto.
- `innerPolygon`: cada lado do ciclo recua meia espessura da parede dele para dentro; cantos pelas
  interseções (chanfro em ângulos muito agudos). A área mostrada é a **área útil** desse polígono;
  o painel mostra também o perímetro. Paredes soltas dentro do cômodo não são descontadas.
- `domain/rooms/polygon.ts`: área, perímetro, ponto dentro, cruzamento, ponto do rótulo (centroide, ou o meio
  do trecho mais largo em polígonos em L/U). `domain/units/area.ts`: "12,35 m²".

## Quando as paredes mudam

`reconcileRooms` roda (via `captureLinks`/`restoreLinks`, `domain/walls/links.ts`) depois de toda mudança no grafo (dividir, unir cantos, reunir, apagar):

- nós que sumiram saem da sequência; nós de paredes divididas (T) entram;
- unir cantos troca o nó na sequência;
- se o contorno se **rompe** (parede apagada), o ambiente **vira polígono livre** com o contorno que tinha,
  mantendo nome e cor. O painel oferece **Religar às paredes** (procura a região fechada sob o rótulo).

Mover e esticar paredes não muda a sequência: contorno e área são recalculados na hora (também ao vivo,
durante o arraste).

## Ferramenta Ambiente (A)

- Sem desenho em andamento, a região fechada sob o cursor fica destacada; o **clique** cria o ambiente
  ligado ("Ambiente N"), já selecionado. Repetir na mesma região avisa "Este ambiente já existe".
- Fora de região fechada, cliques desenham um **polígono livre** (encaixe em nós, eixos e grade; Alt solta).
  Fecha clicando no primeiro ponto ou com Enter; Backspace desfaz o último ponto; Esc cancela.

## Seleção e painel

- O piso se comporta como o vazio para a seleção por retângulo: **arrastar** sobre ele faz retângulo,
  **clicar** seleciona o ambiente (Shift soma). O retângulo só pega um ambiente se o envolver inteiro (assim
  selecionar paredes não leva o cômodo junto). Selecionado: contorno tracejado.
- Painel: nome (com sugestões: Sala, Cozinha, Quarto, Banheiro, Área de serviço, Varanda, Garagem,
  Circulação), cor do piso, área útil, perímetro e o estado do contorno (ligado/livre, Religar).
- Rótulo no canvas: nome e área, tamanho fixo na tela, por cima das paredes. Delete apaga; Ctrl+Z desfaz.

Fora do escopo: ambientes com furos, áreas por pavimento, tabela de áreas (com a 4.5), editar os vértices de
um polígono livre (apague e desenhe de novo).
