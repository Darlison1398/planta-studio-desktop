# Imagens: calibração de escala

Proposta aprovada na tarefa 4.5 (decisões 1 e 2). Entrega **4.5a**.

Toda imagem importada entra na escala provisória **1 px = 1 cm**. Para desenhar por cima de uma planta
escaneada em escala real, calibre a imagem.

## Calibrar por dois pontos

Com **uma imagem selecionada**: botão **Calibrar escala…** no painel ou **Calibrar escala da imagem** no menu
de contexto (só aparece com uma imagem selecionada). Ferramenta `calibrate` (`tools/calibrate/`):

1. Clique no 1º ponto de uma medida conhecida (ex.: a ponta de uma cota impressa).
2. Clique no 2º ponto (**Shift** alinha na horizontal/vertical). A linha tracejada laranja mostra a medida.
3. Na barra no topo do canvas, digite a **distância real** (o campo sugere a medida atual) e Enter.

A imagem é escalada em torno do **1º ponto** (ele fica parado); a rotação não muda. Um passo no Desfazer
("Calibrar escala de planta.png"). **Esc** ou Cancelar sai sem mudar nada. Limites: pontos a pelo menos
1 mm, distância de 1 mm a 1 km, imagem de no máximo 10 km.

Depois, o aviso "Escala calibrada" oferece **Bloquear camada**, para a imagem não sair do lugar enquanto se
desenha por cima.

## Tamanho de 1 pixel

No painel da imagem, o campo **Tamanho de 1 pixel** (em cm, 3 casas) é editável: digite a escala conhecida
e a imagem é redimensionada em torno do centro.

## Código

`domain/images/calibration.ts`: `calibrateImage(image, a, b, realMm)` e `imageWithPixelSize(image, widthPx,
mmPerPx)` devolvem a nova geometria; o comando é `elementsGeometryChanged('ImageCalibrated', …)`. Avisos
podem ter um botão (`Notification.action`).
