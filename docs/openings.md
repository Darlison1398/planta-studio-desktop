# Portas e janelas

Proposta aprovada na tarefa 4.2. Entregas: **4.2a** (modelo, vão, desenho, posicionar) e **4.2b** (selecionar,
arrastar ao longo da parede, propriedades, distâncias editáveis, inverter) — as duas feitas.

## Modelo

Elemento `opening` (`domain/model/elements.ts`), sempre **numa parede** e na mesma camada dela:

| Campo                                 | Significado                                                                                |
| ------------------------------------- | ------------------------------------------------------------------------------------------ |
| `kind`                                | `door` ou `window`                                                                         |
| `style`                               | modelo da porta (ver "Tipos de porta"); janela sempre `single`                             |
| `wallId`                              | parede onde está                                                                           |
| `offsetMm`                            | distância do nó inicial da parede até o **centro** da abertura, ao longo do eixo           |
| `widthMm`, `heightMm`, `sillHeightMm` | largura, altura e peitoril (altura e peitoril para o 3D)                                   |
| `hinge`                               | `start`/`end`: ponta da abertura com a dobradiça (relativo à direção início→fim da parede) |
| `swing`                               | `left`/`right`: lado da parede para onde a porta abre (esquerda = +perpendicular)          |

Padrões: porta 80 × 210 cm; janela 120 × 120 cm com peitoril de 110 cm. Tipo novo na união de elementos:
documentos da versão 2 continuam válidos, sem migração.

Integridade (`parseDocument`): a parede existe e está na mesma camada; a abertura cabe inteira na parede;
aberturas da mesma parede não se sobrepõem (encostar pode).

## Quando a parede muda

- **Dividir** (T): a abertura vai para o pedaço que a contém; dividir dentro de um vão é recusado.
- **Esticar, encurtar, mover cantos**: a abertura mantém a distância do nó inicial; se deixar de caber,
  a operação inteira é recusada com aviso.
- **Apagar a parede**: as aberturas dela saem junto (um Ctrl+Z).
- **Reunir** paredes divididas: as aberturas são religadas pela posição.
- **Unir cantos** que apaga uma parede (comprimento zero ou repetida): as aberturas dela saem junto.
- **Duplicar** paredes: as aberturas são copiadas.

## Desenho

`domain/walls/display.ts` calcula tudo de uma vez: o contorno de cada parede é **recortado** em pedaços nos
vãos (`cutOutline`, recorte por semiplanos ao longo do eixo) e cada abertura ganha as linhas do símbolo
(`openingSymbol`): porta = folha aberta a 90° a partir da dobradiça, na face do lado em que abre, e o arco do
giro; janela = as duas faces e a linha do vidro. As linhas de corte dos pedaços viram os batentes.

## Tipos de porta (4.2c)

`style` aceita cinco modelos (`DOOR_STYLES` em `elements.ts`). Arquivos antigos (`single`) continuam
válidos sem migração; um arquivo com os tipos novos não abre em versões antigas do app.

| `style`          | Painel               | Planta (`openingSymbol`)                                                           | 3D (`openings3d.ts`)                                              | `swing`           | `hinge`               |
| ---------------- | -------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ----------------- | --------------------- |
| `single`         | De abrir (1 folha)   | folha a 90° e arco                                                                 | folha aberta a 90°                                                | lado em que abre  | dobradiça             |
| `double`         | De abrir (2 folhas)  | duas folhas de meia largura, uma em cada batente                                   | duas folhas abertas a 90°                                         | lado em que abre  | —                     |
| `sliding`        | De correr aparente   | folha (4 cm) na face da parede, 5 cm além do vão de cada lado; seta do sentido     | folha aberta ao lado do vão, na face, e o trilho de metal em cima | face em que corre | ponta para onde corre |
| `pocket`         | De correr embutida   | folha no meio da parede, o vão interno (uma largura além do batente) e a seta      | folha dentro da parede; só 8 cm aparecem no vão                   | —                 | ponta para onde corre |
| `sliding-double` | De correr (2 folhas) | duas folhas em trilhos paralelos dentro da parede, sobrepostas no meio; duas setas | folhas de vidro com moldura; uma aberta por trás da outra         | —                 | —                     |

No painel da porta, **Tipo de porta** troca o modelo (uma entrada no Ctrl+Z) e vira o padrão das próximas
portas desta sessão. Os botões aparecem conforme o tipo: **Inverter lado** (F) quando o lado importa;
**Inverter dobradiça** (Shift+F) no giro ou **Inverter sentido** nas de correr de uma folha.

Não verificado: se há parede livre ao lado do vão para a folha correr (a aparente e a embutida podem
"passar" da ponta da parede ou de outra abertura).

Teclado: com o foco num rádio ou caixa de marcar, só as setas e o espaço ficam com o campo; as outras teclas
(D, V, Delete…) vão para o editor, como num botão (`lib/dom.ts`).

## Ferramentas Porta (D) e Janela (J)

- Sobre uma parede (dentro da espessura + 10 px), a prévia mostra a abertura e as **distâncias até as duas
  pontas** da parede. Fora de parede, nada.
- Posição: encaixa no **centro** da parede, senão na grade ao longo do eixo (Alt solta); fica sempre inteira
  dentro da parede. Vermelha quando sobrepõe outra abertura ou não cabe — o clique então avisa e não coloca.
- O **lado do cursor** define para onde a porta abre; a dobradiça fica do lado do canto mais próximo.
- Só paredes visíveis e desbloqueadas, em camadas visíveis e desbloqueadas, recebem aberturas.
- Cada clique coloca uma (uma entrada no Ctrl+Z); a ferramenta continua ativa.

## Edição (4.2b)

Com a ferramenta Selecionar:

- **Clique** seleciona a porta/janela (Shift soma/tira); o retângulo de seleção também pega aberturas. A
  selecionada ganha o contorno do vão em azul.
- **Arrastar** desliza ao longo da própria parede (não sai dela), com encaixe no centro e na grade (Alt
  solta). Sobre outra abertura o contorno fica vermelho e, ao soltar, aparece um aviso e nada muda.
- **Painel**: nome, largura e altura; peitoril (janelas); **distâncias até as duas pontas** da parede, com o
  nome do lado como aparece na tela (esquerda/direita, ou acima/abaixo em paredes verticais), sempre
  esquerda/acima primeiro. Mudar a largura mantém o centro. Medidas do eixo das paredes até a borda da abertura.
- **Inverter** (portas): lado para onde abre (**F**) e ponta da dobradiça (**Shift+F**), também por botões.
- Recusas com mensagem no campo: largura ou altura abaixo de 10 cm, peitoril negativo, peitoril + altura
  acima da altura da parede, não cabe, sobrepõe outra.
- **Delete** apaga só a abertura (a parede fecha o vão).

Implementação: `updateOpening` e comandos `openingChanged`/`openingsFlipped` no domínio; no canvas,
`startOpeningDrag` (`selection/wallEditing.ts`, prévia `kind: 'opening'`), `OpeningNode` com área de clique
no vão, destaque em `WallSelection.tsx`, painel `properties/OpeningProperties.tsx`.

Fora do escopo da 4.2: vãos sem porta, aberturas em duas paredes, esquadrias detalhadas, biblioteca.
