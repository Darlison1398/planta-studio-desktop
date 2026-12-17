# Prancha em PDF (tarefas 7.5a e 7.5b)

Uma folha pronta para imprimir: a planta **em escala real**, carimbo, quadro de áreas e escala
gráfica.

## Uso

Botão **Exportar PDF** na barra superior (ícone de documento) ou **Ctrl+P** (também com a vista 3D aberta).

- **Folha:** A4 (297 × 210 mm) ou A3 (420 × 297 mm), **deitada** ou **em pé**.
- **Escala:** automática (a maior entre 1:20 e 1:500 em que o desenho cabe; o valor aparece na
  lista) ou fixa: 1:20, 1:25, 1:50, 1:75, 1:100, 1:200. Se o desenho não cabe na escala escolhida,
  o diálogo avisa e sugere a que cabe ("Em 1:20 o desenho não cabe numa A4 em pé. Cabe em 1:50.");
  o botão Exportar fica desligado.
- **Incluir:** quadro de áreas, cotas, nomes e áreas dos ambientes, imagens de referência.
- **Vistas 3D (7.5b):** cada vista salva (painel Vistas da vista 3D) vira uma página depois da
  planta, na ordem do painel. Todas vêm marcadas (as novas também); desmarque as que não quiser.
  Abaixo da prévia: "PDF de 3 páginas: a planta e 2 vistas 3D." A vista 3D não precisa estar
  aberta. **Fundo das vistas:** claro (padrão, gasta menos tinta) ou escuro.
- Prévia da folha inteira ao lado, refeita a cada mudança. Com vistas 3D, setas **Página anterior** /
  **Próxima página** mostram cada página ("Página 2 de 3 · Vista 1"), com a imagem 3D gerada em baixa
  resolução no fundo escolhido. Opções lembradas durante a sessão.
- Nome sugerido: "Projeto - Planta.pdf". Grava pelo mesmo "Salvar como" da exportação de imagem;
  o aviso mostra folha e escala.
- **Imprimir em tamanho real** (100%, sem "ajustar à página"), senão a escala não vale.

## A folha

- Moldura a 10 mm da borda. Deitada: coluna de 70 mm à direita com o quadro de áreas em cima e
  o carimbo embaixo. Em pé: faixa de 56 mm embaixo, quadro à esquerda e carimbo à direita.
- **Planta:** o desenho visível (camadas ocultas não saem), centrado na área livre, sempre no tema
  de impressão (fundo branco), a 300 dpi. Textos e traços da planta têm tamanho fixo no papel
  (a cena é montada a 96 dpi e ampliada), em qualquer escala.
- **Carimbo:** nome do projeto, "Planta baixa", escala, folha, data (dd/mm/aaaa) e área útil
  total (soma dos ambientes visíveis).
- **Quadro de áreas:** ambientes visíveis na ordem das camadas, com a área útil e o total. Se não
  couberem, os últimos viram uma linha "+ N ambientes" (com a soma deles).
- **Escala gráfica:** segmentos alternados de passo redondo (0,25 m a 50 m, cada um com pelo
  menos 8 mm), para conferir a escala com uma régua.

Página de vista: mesma folha e orientação, a imagem ocupando a moldura (JPEG a 200 dpi, câmera e
campo de visão da vista, com teto nas de caminhada) e uma faixa embaixo com o nome da vista,
projeto, data e "Página N de M". Com mais de uma página, o carimbo da planta também mostra
"Página 1 de M".

## Como funciona

- `domain/export/sheet.ts` (puro): tamanhos de folha, `sheetLayout` (retângulos em mm do
  papel), `planSheet` (escala, automática ou fixa, e o trecho do desenho em mm reais que preenche
  a área da planta), `roomAreas` e `sheetOps`: a folha como lista de desenhos (retângulo, linha,
  texto, imagem da planta) em mm.
- `features/sheet/sheetPdf.ts`: desenha a planta com `renderArea` (o mesmo desenho da exportação
  de imagem, `features/export/renderPlan.tsx`) e monta o PDF com **pdf-lib** (fontes Helvetica
  embutidas no padrão do PDF; caracteres fora do alfabeto latino viram "?").
- `features/sheet/SheetPreview.tsx`: a mesma lista de desenhos em SVG, para a prévia.
- Vistas: `features/view3d/renderViews.ts` monta um `Viewer3D` fora da tela com a cena do
  documento e usa `renderImage` (o mesmo da exportação 3D) para cada vista; `viewPageOps` desenha
  a página. Sem WebGL, o PDF com vistas não sai (o aviso pede para desmarcá-las).
- Gravação: `export_image` no Rust aceita o formato `pdf` (confere o cabeçalho `%PDF-`, até 50 MB).

## Testes

- `domain/export/sheet.test.ts`: diagramação, escala automática, trecho centrado, aviso de "não
  cabe", carimbo e quadro (com resumo quando lotado), escala gráfica, nome do arquivo e data.
- `src-tauri/src/export.rs`: aceita PDF só com o cabeçalho certo.
- `e2e/sheet.spec.ts`: Ctrl+P, prévia, escala automática 1:50, download do PDF (uma página A4
  deitada, conferida com pdf-lib), aviso de escala que não cabe, quadro de áreas opcional,
  vistas salvas virando páginas (3 páginas com duas vistas, 2 depois de desmarcar uma).
- Conferido à mão: de eixo a eixo das paredes de 6 m, 120,0 mm no PDF em 1:50.

## Limitações

- A planta vai como imagem (300 dpi): nítida na impressão, mas não é vetor (não amplia sem perder
  nitidez, não dá para editar num programa de CAD).
- A planta ocupa sempre uma página só (sem dividir em várias folhas).
- Sem norte, sem carimbo editável (responsável, endereço) e sem margem de encadernação.
