# Serviço local de visão (Fase 5)

Proposta aprovada na Fase 5. Entregas: **5.1** (serviço, ciclo de vida, painel Assistente), 5.2 (detecção de
paredes no OpenCV), 5.3 (revisão das sugestões no editor), 5.4 (avaliação do SAM 2 com plantas reais).

O editor funciona sem o serviço. Nada do que ele sugere entra no projeto sem confirmação.

## Instalação (uma vez)

```bash
sudo apt install python3-venv      # suporte a ambientes virtuais do Python (Ubuntu)
cd desktop
npm run vision:setup               # cria services/vision/.venv e baixa ~100 MB (FastAPI, OpenCV…)
npm run vision:test                # testes do serviço (pytest)
npm run vision:bench               # qualidade da detecção em plantas sintéticas
npm run vision:eval                # qualidade em plantas reais (docs/vision-eval.md)
```

O primeiro `vision:setup` grava as versões instaladas em `services/vision/requirements.lock` (versionado);
os seguintes instalam exatamente essas versões. Nenhum modelo de IA é baixado.

## Arquitetura

```
frontend ── comandos Tauri (vision_status/start/stop) ──▶ Rust (src-tauri/src/vision.rs)
                                                            │  inicia/para; HTTP com token
                                                            ▼
                                     python -m planta_vision (services/vision, 127.0.0.1)
```

- **O Rust é o intermediário.** O frontend nunca fala com o Python: não conhece porta nem token, e o CSP
  continua fechado.
- **Comando fixo:** `services/vision/.venv/bin/python -m planta_vision` (caminho definido na compilação).
  Nada do frontend entra na linha de comando.
- **Token** novo a cada execução (32 bytes de `/dev/urandom`), passado por variável de ambiente (não aparece
  no `ps`); o serviço exige `Authorization: Bearer <token>` em toda rota (comparação em tempo constante) e não
  publica `/docs` nem `/openapi.json`.
- **Porta:** o serviço escuta só em `127.0.0.1`, numa porta livre que ele mesmo escolhe e anuncia no stdout
  (`PLANTA_VISION_READY port=<porta>`). O Rust espera até 30 s, confere `/health` (formato e tamanhos
  validados; limite de 16 KB) e só então considera pronto.
- **Ciclo de vida:** iniciar é idempotente; parar mata o processo; ao fechar o app, o Rust o encerra, e o
  serviço também sai sozinho quando o stdin fecha (se o app cair). Se o processo morrer, o estado vira erro,
  com as últimas linhas do stderr.
- Estados: `notInstalled` (sem `.venv`), `stopped`, `ready` (versões do serviço e do OpenCV), `error`
  (mensagem); no navegador e nos testes e2e, `unavailable`.

## Detecção de paredes (5.2)

`planta_vision/walls.py` — OpenCV clássico, só CPU (~35 ms numa planta de 1400 px):

1. Tons de cinza (reduz se o lado maior passar de 4000 px) e binarização Otsu, ajustada pela
   **sensibilidade** (0…1).
2. **Espessura das paredes:** 2 × distância à borda nos pontos de crista da tinta, percentil 95 (as paredes
   são os traços mais grossos).
3. **Abertura com um disco** de 45% dessa espessura: some o que é mais fino (texto, cotas, móveis, linhas de
   janela). Disco, não quadrado, para não apagar paredes inclinadas.
4. **Barras horizontais e verticais** por aberturas com barras longas (2,5 × espessura); cada componente
   vira um eixo, com espessura = área / comprimento. Com **só ortogonais** desligado, diagonais pelo
   retângulo mínimo do que sobrou.
5. **Pontas:** se caem dentro de uma barra perpendicular, vão para o eixo dela (cantos e T viram um nó só);
   senão ficam na borda.
6. **União de colineares:** vão vazio até 7 × espessura (porta) ou, se cruzado de ponta a ponta por traços
   finos (símbolo de janela, olhado na imagem em cinza), até 20 ×. Vãos vazios largos (ex.: dois lados de
   um corredor) ficam separados. **Unir vãos** desligado: nada é unido além de falhas pequenas.

Saída em pixels da imagem original: segmentos (eixo + espessura) e a espessura estimada.

### Com faixa de espessura e região (correção da 5.4)

A estimativa automática da espessura (percentil 95) funciona em plantas técnicas de traço preto, mas falha em
plantas "humanizadas" (paredes cinza-escuras, móveis e pisos sombreados, folha com fachada e tabelas): as
manchas escuras grandes viram a "espessura" e as paredes reais somem (docs/vision-eval.md). Quando o app manda
a faixa de espessura (`min_thickness_px` e `max_thickness_px`) e, opcionalmente, a região (`roi_*`):

1. Só a **região** é analisada (as coordenadas de saída continuam na imagem inteira).
2. **Binarização pelo tom mais escuro:** Otsu de novo entre os pixels escuros. Nas plantas humanizadas as
   paredes são o preenchimento mais escuro; móveis, tapetes e sombras ficam num cinza médio.
3. **Remove manchas** mais grossas que 1,25 × a máxima (bancadas, tapetes, carros, fotos).
4. **Espessura** = percentil 75 das cristas dentro da faixa; abertura com disco de 80% da mínima.
5. Barras mais grossas que 1,3 × a máxima são descartadas, e também as que têm **tinta dos dois lados**
   (textura de granito, hachura): parede de verdade tem piso claro de pelo menos um lado.

Sem a faixa, o comportamento antigo continua igual.

**Rota** `POST /walls/detect?sensitivity=&orthogonal=&join_gaps=[&min_thickness_px=&max_thickness_px=]
[&roi_x=&roi_y=&roi_w=&roi_h=]` com a imagem crua no corpo: até 30 MB e 60 Mpx, formato conferido pelo
OpenCV (415 se não for imagem), parâmetros validados (422: fora dos limites, mínima maior que a máxima,
região incompleta ou fora da imagem).

**Comando** `vision_detect_walls(projectId, assetId, params)`: o Rust lê a imagem do armazenamento do projeto
(os bytes não passam pelo frontend), confere os parâmetros (sensibilidade 0…1, espessuras finitas e
positivas, mínima ≤ máxima, região não vazia e dentro de 100 000 px), envia com o token (tempo máximo 120 s)
e valida a resposta: até 5000
segmentos, números finitos, coordenadas dentro da imagem (±10%), espessuras positivas. O frontend valida de
novo (Zod, `TauriVisionService`).

### Qualidade (plantas sintéticas)

`tests/synth.py` gera plantas com 2–5 paredes internas mais finas que as externas, portas, janelas (vão com
duas linhas finas), textos (alguns em negrito), cota, móveis com traço de 1–3 px, fundo cinza, sujeira,
desfoque e JPEG 60%. A medida compara pontos a cada 2 px dos eixos: **precisão** (do detectado, quanto está
sobre uma parede real) e **cobertura** (das paredes reais, quanto foi detectado), com tolerância de meia
espessura + 3 px.

`npm run vision:bench` (50 plantas): precisão média 0,999 (mín. 0,983), cobertura média 1,000 (mín.
0,987), erro de espessura médio 9% (máx. 17%), 1,0 segmento por parede desenhada, ~35 ms. Os testes exigem
precisão e cobertura ≥ 0,9 em 8 plantas, cantos a até 3 px, diagonal opcional, janela une e corredor não, e
uma planta de 5000 px em menos de 6 s.

**Limite importante:** sintéticas não substituem plantas reais (traços tracejados, hachuras, paredes
desenhadas só com o contorno, fotos tortas ou com sombra). A avaliação com plantas reais é a 5.4.

## Painel Assistente

Botão **Assistente** (✨) na barra de ferramentas: painel à esquerda do canvas (dá lugar ao catálogo enquanto
a ferramenta Móveis está ativa) com o estado do serviço, **Iniciar / Parar serviço** e **Verificar de novo**.
Sem instalação, mostra os comandos acima.

## Revisão no editor (5.3)

Com o serviço pronto, a seção **Detectar paredes** do painel:

1. **Imagem:** a selecionada, ou a única do desenho.
2. **Exige escala calibrada.** Uma imagem só conta como calibrada depois de **Calibrar escala…** ou do campo
   **Tamanho de 1 pixel** (o comando marca `calibrated: true` no elemento; documentos antigos não têm a marca
   e pedem calibração). Sem isso, o botão fica desabilitado e o painel oferece **Calibrar escala…**.
3. **Parâmetros:**
   - **Espessura das paredes**, de 8 a 30 cm por padrão (2 cm a 1 m; a mínima não passa da máxima). O app
     converte para pixels pela escala da imagem e o serviço ignora o que é mais fino ou mais grosso.
   - **Região:** "Escolher região…" e arrastar um retângulo sobre a planta (Esc ou Cancelar desiste; soltar
     o botão fora do canvas também termina). Aparece tracejada em azul; "Imagem inteira" volta ao padrão.
     Vale para a imagem em que foi escolhida; a parte dela que cai fora da imagem é recortada.
   - Sensibilidade (0–100%), Só paredes retas, Unir através de portas e janelas.
4. **Detectar paredes:** os segmentos (pixels) viram sugestões no desenho pela posição, tamanho e rotação
   atuais da imagem (`imagePixelToDocument`); espessura em mm arredondada a 5 mm (25 mm a 1 m).
5. **Revisão:** faixas rosa na espessura detectada, com o eixo tracejado, por cima de tudo. **Clique numa
   sugestão** para descartá-la (o clique não chega à ferramenta ativa). **Aceitar todas** ou **Descartar
   todas** no painel. As sugestões ficam fora do documento (não são salvas), somem se a imagem for apagada
   ou o projeto trocar, e ficam escondidas enquanto o painel está fechado.
6. **Aceitar todas:** um comando só, `DetectedWallsAccepted` ("Aceitar N paredes detectadas", um Ctrl+Z),
   na camada de paredes (criada no mesmo comando se ainda não houver; recusa se estiver bloqueada/oculta):
   - pontas próximas (até meia espessura) viram um nó só (cantos);
   - ponta que encosta no meio de outra sugestão divide essa (junção em T);
   - ponta perto de um nó existente se liga a ele; perto do eixo de uma parede existente (fora de portas e
     janelas), divide essa parede;
   - trechos que ficariam todos sobre paredes existentes são pulados (detectar de novo não duplica).

Nos testes e2e o navegador não tem o serviço: `infrastructure/fake/FakeVisionService.ts` devolve paredes
fixas para a planta de teste. Ele só existe em desenvolvimento e só com `localStorage['planta.fakeVision']
= '1'`.

## Código

- `services/vision/`: `planta_vision/app.py` (`create_app(token)`, `/health`), `__main__.py` (porta, aviso,
  saída com o stdin), `tests/`, `setup.sh`, `pyproject.toml`.
- `src-tauri/src/vision.rs`: `VisionState` (`status`, `start`, `stop`, `endpoint`), testes com um serviço
  falso (só biblioteca padrão do Python) e um contra o serviço real, fora da rodada padrão:
  `cd src-tauri && cargo test --lib servico_real -- --ignored` (exige o `vision:setup`).
- Frontend: porta `domain/ports/VisionService.ts`; `infrastructure/tauri/TauriVisionService.ts` (respostas
  validadas com Zod) e `infrastructure/visionService.ts`; `features/assistant/` (painel, store,
  `wallDetection.ts` com detectar/aceitar/descartar, `SuggestionsLayer.tsx`, `WallDetectionSection.tsx`);
  `domain/vision/detectedWalls.ts` (conversão px→mm e criação das paredes conectadas).

Limitação: o caminho do serviço é o do repositório (desenvolvimento). Empacotar o serviço junto do instalador
fica para quando o app for distribuído.
