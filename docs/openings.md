# Portas e janelas

Proposta aprovada na tarefa 4.2. Entregas: **4.2a** (modelo, vão, desenho, posicionar — feita) e
**4.2b** (arrastar ao longo da parede, propriedades, distâncias editáveis, inverter).

## Modelo

Elemento `opening` (`domain/model/elements.ts`), sempre **numa parede** e na mesma camada dela:

| Campo | Significado |
| --- | --- |
| `kind` | `door` ou `window` |
| `style` | `single` — reservado para outros modelos (correr, dupla…) sem mudar o formato |
| `wallId` | parede onde está |
| `offsetMm` | distância do nó inicial da parede até o **centro** da abertura, ao longo do eixo |
| `widthMm`, `heightMm`, `sillHeightMm` | largura, altura e peitoril (altura e peitoril para o 3D) |
| `hinge` | `start`/`end`: ponta da abertura com a dobradiça (relativo à direção início→fim da parede) |
| `swing` | `left`/`right`: lado da parede para onde a porta abre (esquerda = +perpendicular) |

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

## Ferramentas Porta (D) e Janela (J)

- Sobre uma parede (dentro da espessura + 10 px), a prévia mostra a abertura e as **distâncias até as duas
  pontas** da parede. Fora de parede, nada.
- Posição: encaixa no **centro** da parede, senão na grade ao longo do eixo (Alt solta); fica sempre inteira
  dentro da parede. Vermelha quando sobrepõe outra abertura ou não cabe — o clique então avisa e não coloca.
- O **lado do cursor** define para onde a porta abre; a dobradiça fica do lado do canto mais próximo.
- Só paredes visíveis e desbloqueadas, em camadas visíveis e desbloqueadas, recebem aberturas.
- Cada clique coloca uma (uma entrada no Ctrl+Z); a ferramenta continua ativa.

Até a 4.2b, aberturas não são selecionáveis: Ctrl+Z desfaz; apagar a parede as apaga.

Fora do escopo da 4.2: vãos sem porta, aberturas em duas paredes, esquadrias detalhadas, biblioteca.
