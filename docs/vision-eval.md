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
2. **Calibre pela cota impressa:** Calibrar escala…, clique nas duas pontas da linha de cota (os tracinhos)
   e digite a medida. Projeto8: cota "6,00" do alto, pontas em x = 92 e 801 px da imagem → ~8,46 mm/px
   (o campo "1 px" do painel mostra ~0,85 cm). Guia: `eval/out/Projeto8-onde-calibrar.png`.
3. **Bloquear camada** da imagem (no aviso "Escala calibrada" ou no painel Camadas): evita arrastá-la sem
   querer depois.
4. Assistente → Escolher região… (as plantas baixas) → Detectar paredes → **Aceitar todas**.
5. Corrija: apague as paredes erradas, desenhe as que faltaram.
6. `npm run vision:eval-effort` (na pasta `desktop`).

O salvamento automático basta. O script (`eval_effort.py`, lógica em
`planta_vision/evaluation.py: find_correction_pair`) acha o momento de "Aceitar todas" pelo salto das paredes
de nenhuma para várias (5 ou mais) numa versão, e compara com a versão mais recente. Paredes não acompanham a
imagem quando ela é arrastada: por isso a comparação usa a posição da imagem no momento de aceitar, e o
script avisa se ela mudou. Limite: o app guarda só as 20 versões automáticas mais recentes; com mais de 20
salvamentos automáticos depois de aceitar, o salto se perde (um Ctrl+S logo depois de aceitar o preserva).
O script também avisa quando nada foi corrigido.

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

### Esforço de correção na Projeto8 (2026-12-14)

Projeto com a imagem do guia de calibração (a Projeto8 com dois círculos vermelhos fora da planta; como
`eval/images/Projeto8-guia.png`), escala pela cota de 6,00 m (8,47 mm/px), região sobre a planta baixa
inteira, faixa padrão de 8 a 30 cm, sensibilidade 50%.

| Medida                              | Valor                                           |
| ----------------------------------- | ----------------------------------------------- |
| Paredes aceitas                     | 16                                              |
| Apagadas (falsas)                   | 3: bancada da cozinha, rack da TV, guarda-roupa |
| Desenhadas (faltaram)               | 0                                               |
| Comprimento final vindo da detecção | 99%                                             |
| Comprimento aceito que ficou        | 90%                                             |

Excluídas da conta 4 paredes diagonais desenhadas por engano (zigue-zague sobre cozinha e sala, sem relação
com a planta); com elas, o script dá 18 finais, 4 desenhadas e 80% vindo da detecção.

Leitura: nesta planta a detecção achou todas as paredes; o trabalho foi apagar 3 móveis. Os três erros são
trechos soltos (não encostam em outra parede), o que sugere um filtro barato no OpenCV no futuro.

Limite: uma planta só, de um estilo só (humanizada, paredes cinza-escuras). As outras duas (Projeto7 e 9)
não foram medidas; a primeira tentativa de gabarito foi descartada (acima).

## Decisão sobre o SAM 2 (5.4b)

Critério aprovado: integrar o SAM 2 só se ganhasse do OpenCV com folga nas plantas reais. Com faixa de
espessura e região, o OpenCV não deixou parede faltando na Projeto8 (0 desenhadas) e errou só 3 móveis.
O SAM 2 não teria o que achar a mais, custaria ~350 MB de download (modelo e PyTorch) e seria mais lento.
**Decisão: não baixar nem integrar o SAM 2 agora.** Reavaliar se aparecerem plantas em que o OpenCV deixe
muitas paredes faltando (fotos tortas, desenho à mão).

### Primeira tentativa de gabarito (2026-12-14): descartada

Os três projetos traçados tinham as paredes vindas de "Aceitar todas", não traçadas à mão: o número de paredes
salta de 0 para 38–57 numa revisão, as espessuras são as arredondadas pela detecção (45, 65, 115 mm…), há
"paredes" nos carros e na fachada, e muitos eixos coincidem até 0,5 px com os detectados. A escala também foi
calibrada pela largura da imagem, não pela cota (Projeto7: 6,3 mm/px em vez de ~16,6). A avaliação deu
precisão e cobertura de 1,000, o que só mostra a detecção comparada com ela mesma. Números não registrados;
o usuário escolheu medir o esforço de correção (acima).
