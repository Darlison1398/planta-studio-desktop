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
- Roda a detecção com sensibilidade 0,3, 0,5 e 0,7 e mede, contra o gabarito:
  - **precisão** (do que foi detectado, quanto está sobre uma parede traçada) e **cobertura** (das paredes
    traçadas, quanto foi detectado), com pontos a cada 2 px;
  - tolerância **estrita** = meia espessura + 3 px, e **folgada** = espessura + 6 px (o traçado à mão não
    é exato);
  - número de segmentos (fragmentação), erro de espessura e tempo.
- Marca com `*` a sensibilidade de melhor equilíbrio (F1) e salva a comparação dela em
  `eval/out/<nome>.png` (verde: gabarito; vermelho: detectado) e tudo em `eval/out/results.json`, também
  fora do git.

Imagens sem projeto traçado aparecem como "sem gabarito" (a comparação mostra só o detectado).

Testes: `tests/test_evaluation.py` monta um banco no formato do app com uma planta sintética (imagem girada
90°, 12,5 mm/px) e confere a volta para pixels e as medidas.

## Resultados

_Ainda não há: dependem das plantas reais (passo do usuário acima)._ Serão registrados aqui (só números, sem
as imagens) antes da 5.4b.
