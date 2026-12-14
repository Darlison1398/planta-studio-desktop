# Avaliação da detecção com plantas reais

Proposta aprovada na tarefa 5.4. Entregas: **5.4a** (avaliação do OpenCV atual, sem download) e **5.4b**
(SAM 2 comparado, com download autorizado à parte). O resultado final é uma recomendação: integrar o SAM 2
numa 5.5 ou ficar com o OpenCV e melhorá-lo.

## Como preparar (uma vez por planta)

1. Copie a planta para `services/vision/eval/images/` (PNG, JPG ou WEBP; PDF: exporte uma página como
   imagem antes). A pasta é ignorada pelo git: as imagens nunca saem do computador.
2. No Planta Studio, importe **o mesmo arquivo** num projeto (o nome do projeto não importa: o script acha o
   projeto pelo conteúdo da imagem, o hash SHA-256 que o app guarda).
3. **Calibre a escala** e **trace todas as paredes** por cima da imagem com a ferramenta Parede (W), com a
   espessura parecida com a do desenho. Esse traçado é o gabarito. Salve (Ctrl+S).
4. Na pasta `desktop`: `npm run vision:eval`.

Variedade ajuda: escaneada, foto de celular (torta, com sombra), exportada de PDF, desenho à mão.

## O que o script faz

`services/vision/eval_real.py` (lógica em `planta_vision/evaluation.py` e `metrics.py`):

- Lê o banco do app **só para leitura** (`~/.local/share/com.plantastudio.app/planta-studio.db`, ou
  `--db`). Para cada imagem, usa o projeto mais recente que tem essa imagem e paredes traçadas (a última
  revisão salva).
- Leva as paredes de volta para pixels da imagem pelo inverso da conversão do editor (posição, tamanho e
  rotação da imagem no projeto). A espessura também vai para pixels.
- Roda a detecção em dois modos, cada um com sensibilidade 0,3, 0,5 e 0,7:
  - **sem ajuda** (como antes da correção);
  - **faixa+região**: faixa padrão do app (8 a 30 cm, convertida pela escala da imagem no projeto) e, como
    região, o retângulo em volta das paredes traçadas com margem de 3 × a espessura máxima (simula o
    retângulo que o usuário escolheria).
- Mede, contra o gabarito:
  - **precisão** (do que foi detectado, quanto está sobre uma parede traçada) e **cobertura** (das paredes
    traçadas, quanto foi detectado), com pontos a cada 2 px;
  - tolerância **estrita** = meia espessura + 3 px, e **folgada** = espessura + 6 px (o traçado à mão não
    é exato);
  - número de segmentos (fragmentação), erro de espessura e tempo.
- Marca com `*` o modo e a sensibilidade de melhor equilíbrio (F1) e salva a comparação dela em
  `eval/out/<nome>.png` (verde: gabarito; vermelho: detectado) e tudo em `eval/out/results.json`, também
  fora do git.

Imagens sem projeto traçado aparecem como "sem gabarito" (a comparação mostra só o detectado).

Testes: `tests/test_evaluation.py` monta um banco no formato do app com uma planta sintética (imagem girada
90°, 12,5 mm/px) e confere a volta para pixels e as medidas.

## Esforço de correção (alternativa escolhida na 5.4a)

Em vez do traçado à mão, mede quanto trabalho a detecção economiza: aceitar as sugestões, corrigir (apagar o
que está errado, desenhar o que faltou) e comparar as duas versões. Mede bem o esforço; **não** mede a
precisão da geometria (as paredes aceitas ficam onde a detecção as pôs).

Passo a passo, para cada planta (projeto com a imagem importada de `eval/images/`):

1. Apague as paredes antigas (camada "Paredes"), se houver.
2. **Calibre pela cota impressa** (Calibrar escala…, clique nas duas pontas da cota e digite a medida).
3. **Ctrl+S** (marcador: imagem calibrada, sem paredes).
4. Assistente → Escolher região… (as plantas baixas) → Detectar paredes → **Aceitar todas** → **Ctrl+S**
   logo em seguida (marcador: o que a detecção entregou).
5. Corrija: apague as paredes erradas, desenhe as que faltaram (sem mover a imagem). **Ctrl+S** no fim.
6. `npm run vision:eval-effort` (na pasta `desktop`).

Os marcadores são salvamentos manuais porque o app guarda todos os manuais, mas só as 20 automáticas mais
recentes. O script (`eval_effort.py`, lógica em `planta_vision/evaluation.py: find_correction_pair`) usa o
último salvamento manual sem paredes, o primeiro manual com paredes depois dele, e a versão mais recente.

Medidas (em pixels da imagem, tolerância de meia espessura + 3 px):

- **aceitas → final**, **apagadas** (aceitas com menos da metade do comprimento no final) e **desenhadas**
  (finais com menos da metade vinda da detecção);
- **aproveitado:** fração do comprimento aceito que ficou no final;
- **veio da detecção:** fração do comprimento final que já estava no aceito.

Comparações em `eval/out/<nome>-correcao.png` (verde: final; vermelho: aceito) e `eval/out/effort.json`.

## Resultados

Números: _ainda não há_ (falta o gabarito traçado no app). Serão registrados aqui (só números, sem as
imagens) antes da 5.4b.

### Primeira observação, sem gabarito (3 plantas, 2026-12-13)

Plantas "humanizadas" (paredes cinza-escuras, móveis, pisos, tapetes e carros desenhados com sombra), em
folhas com mais coisas além da planta: título, cotas, tabelas, implantação no terreno e foto da fachada.
De 1101 × 1428 px a 1254 × 1254 px.

Visualmente, a detecção atual vai mal nelas: acha poucas paredes de verdade e pega escadas, mesa, tapete,
bancada, fachada e implantação.

Causa medida: a **espessura estimada** das paredes saiu entre **55 e 68 px**, e as paredes reais têm cerca de
**15 px** (externas) e 10 px (internas). O percentil 95 da espessura dos traços (bom em plantas técnicas de
traço preto) pega as manchas escuras grandes (bancadas, tapetes, carros, fachada). Com isso, a abertura
morfológica (45% da espessura) apaga as paredes reais e sobram as manchas. 25% a 34% da imagem vira
"tinta" na binarização.

Implicações (para a proposta seguinte):

- A espessura não precisa ser adivinhada: a imagem está calibrada, então o app sabe quantos mm vale 1 px e
  pode mandar uma faixa de espessura plausível (ex.: 8 a 30 cm) em pixels.
- A folha tem mais que a planta: detectar só numa **região escolhida** (retângulo sobre a planta) evita a
  fachada, a implantação e as tabelas.
- Só depois dessas correções faz sentido comparar com o SAM 2: o problema principal aqui não exige modelo.

### Correção aplicada (faixa de espessura e região)

Implementada como descrito em docs/vision.md ("Com faixa de espessura e região"). Inspeção visual nas 3
plantas, com a escala tirada das cotas impressas e a região sobre as plantas baixas: as paredes externas e
internas aparecem quase todas; fachada, implantação e tabelas ficam de fora; a textura de granito não vira
mais grade. Erros ainda visíveis: rack de TV, guarda-roupa e contorno dos carros (garagem dentro da região)
como paredes; trechos curtos de parede encostados em móveis escuros faltando.

Plantas sintéticas "humanizadas" (`make_humanized`, 6 sementes): com faixa e região, precisão ≥ 0,9 e
cobertura ≥ 0,85 em todas; sem ajuda, abaixo de 0,8 (registrado num teste). As plantas técnicas continuam
com precisão e cobertura ≥ 0,9 com a faixa.

Números nas plantas reais: pendentes.

### Primeira tentativa de gabarito (2026-12-14): descartada

Os três projetos traçados tinham as paredes vindas de "Aceitar todas", não traçadas à mão: o número de paredes
salta de 0 para 38–57 numa revisão, as espessuras são as arredondadas pela detecção (45, 65, 115 mm…), há
"paredes" nos carros e na fachada, e muitos eixos coincidem até 0,5 px com os detectados. A escala também foi
calibrada pela largura da imagem, não pela cota (Projeto7: 6,3 mm/px em vez de ~16,6). A avaliação deu
precisão e cobertura de 1,000, o que só mostra a detecção comparada com ela mesma. Números não registrados;
o usuário escolheu medir o esforço de correção (acima).
