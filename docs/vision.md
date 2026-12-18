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
   todas** no painel. **Descartar soltas (N)** tira de uma vez as sugestões que não encostam em nenhuma
   outra sugestão nem em parede existente (canto, junção em T, cruzamento ou sobreposição, com folga de
   meia espessura): costumam ser traços de móveis, textos ou cotas. Sem nenhuma, o botão mostra "Nenhuma
   sugestão solta" desligado. Regra em `looseSuggestions` (`domain/vision/detectedWalls.ts`); uma passada
   só (duas sugestões que só encostam uma na outra ficam). As sugestões ficam fora do documento (não são salvas), somem se a imagem for apagada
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
= '1'`; com `planta.fakeVision.loose = '1'` devolve também dois traços soltos.

## Remover objetos (6.1)

Uso: limpar móveis, textos ou manchas de uma planta importada (para traçar por cima com clareza, ou antes de
detectar paredes). Assistente → **Remover objetos**: tamanho do pincel (diâmetro, no desenho), **Pintar
área** (arrastar ou clicar sobre o desenho; Esc para), Desfazer pincelada, Limpar, **Remover área pintada**.

Fluxo, sem edição destrutiva:

1. As pinceladas ficam fora do documento (`features/assistant/objectRemoval.ts`), em mm, presas à imagem;
   pintar não entra no histórico. Na hora de remover viram pixels da imagem (`domain/vision/brush.ts`, que
   considera posição, escala e giro).
2. `vision_remove_objects` (Rust): lê o arquivo da imagem no armazenamento (os bytes não vêm do frontend),
   valida as pinceladas (até 500, 20 000 pontos, raio até 1000 px, coordenadas finitas perto da imagem), envia
   a `POST /image/inpaint` e confere que a resposta é um PNG do mesmo tamanho (cabeçalho IHDR).
3. O frontend guarda o PNG como imagem nova do projeto (`import_asset`, que valida de novo), decodifica e
   troca o arquivo da imagem com o comando `ImageEdited` ("Remover objetos de X", um Ctrl+Z). Posição e
   escala não mudam; o arquivo importado fica em `originalAssetId`, e **Voltar à original** volta a ele
   (também um comando).

Corpo de `/image/inpaint`: `[u32 LE: tamanho do JSON][{"strokes":[{"points":[[x,y],…],"radius":r}]}][imagem]`;
resposta `image/png` (transparência preservada; PNG de 16 bits vira 8).

Motor (`planta_vision/inpaint.py`), OpenCV sem modelo: a máscara é dilatada 2 px (pega a borda suavizada do
objeto); em cada área pintada, se o entorno é liso (desvio-padrão < 10), preenche com a cor mediana dele;
senão usa `cv2.inpaint` (Telea). Na Projeto8 (1254 px), ~0,1 s.

| Situação                                          | Resultado                                           |
| ------------------------------------------------- | --------------------------------------------------- |
| Texto, cota, símbolo sobre fundo liso             | limpo                                               |
| Objeto pequeno sobre piso                         | bom, leve borrão                                    |
| Móvel grande sobre tapete ou textura (sofá, cama) | mancha borrada: o fundo é inventado só pelas bordas |

Testado e descartado: preencher pela cor dominante do entorno (k-means; nenhuma cor domina nas plantas
humanizadas) e copiar um trecho vizinho (trouxe outros móveis e textos para o lugar). Para móveis grandes, o
próximo passo é o LaMa (6.2, modelo de ~200 MB, download só com autorização).

Teste: `tests/test_inpaint.py` (fundos liso, gradiente e piso com juntas: erro médio limitado e nada muda
fora da área), `tests/test_api_inpaint.py`; no Rust `valida_pinceladas`, `confere_o_png_devolvido` e
`remocao_real` (ignorado na rodada padrão); `e2e/object-removal.spec.ts` com o serviço falso (que devolve
uma imagem branca).

## LaMa (6.2)

Motor opcional para móveis grandes sobre textura. Qualidade, em Remover objetos: **Melhor (LaMa)**, o
padrão quando instalado, ou **Rápida (OpenCV)**. Sem o modelo, a opção LaMa fica desativada com a instrução.

Instalação, só quando o usuário roda: `npm run vision:setup-lama` (`services/vision/setup_lama.py`):

- `onnxruntime` (~18 MB, PyPI) no ambiente do serviço;
- `lama_fp32.onnx` de [Carve/LaMa-ONNX](https://huggingface.co/Carve/LaMa-ONNX) (big-lama convertido,
  Apache 2.0, 208.044.816 bytes), baixado para `services/vision/models/` (fora do git). O tamanho é
  conferido durante o download e o SHA-256 no fim; arquivo que não confere é descartado.

Depois, parar e iniciar o serviço: o `/health` informa `lama: true` e o painel mostra "LaMa: instalado".

Funcionamento (`planta_vision/lama.py`): o modelo tem entrada fixa de 512 × 512 e é carregado no primeiro
uso. Áreas pintadas próximas (até ~15 px) viram um recorte só. Cada recorte é quadrado, com margem de
contexto igual ao maior lado da área (mínimo de 256 px); é reduzido ou ampliado para 512, passa pelo modelo,
volta ao tamanho e só os pixels pintados são colados, com a borda suavizada. Rota: `POST
/image/inpaint?engine=lama` (409 se não instalado); o Rust aceita só `opencv` ou `lama` e espera até 10 min.

Formato conferido com o modelo baixado (6.2b): entradas `image` (1×3×512×512, RGB 0–1) e `mask`
(1×1×512×512, 0 ou 1), saída `output` (1×3×512×512, RGB 0–255). O carregador recusa outros formatos.

Medido neste computador (processador, sem placa de vídeo), onnxruntime 1.32 (o pacote veio com 27,8 MB, não
os ~18 MB estimados):

| Medida                          | Valor                 |
| ------------------------------- | --------------------- |
| Carregar o modelo (1ª remoção)  | 2,1 s                 |
| Cada área (recorte de 512 px)   | ~3 s                  |
| 5 áreas na Projeto8             | 15 s (OpenCV: 0,08 s) |
| Memória do serviço com o modelo | ~1 GB                 |

Comparação na Projeto8 (sofá, cama, vaso, texto, cota):

| Objeto                            | OpenCV         | LaMa                                    |
| --------------------------------- | -------------- | --------------------------------------- |
| Sofá sobre tapete                 | mancha borrada | tapete reconstruído, convincente        |
| Cama no quarto                    | mancha escura  | piso e tapete, com alguns borrões       |
| Texto sobre piso, coberto inteiro | mancha lisa    | piso com as juntas refeitas             |
| Texto coberto em parte            | sobra legível  | inventa letras falsas a partir da sobra |
| Vaso, cota                        | bom            | bom                                     |

Decisão: **fica o LaMa**, como padrão quando instalado; o OpenCV continua como opção rápida. Dica no painel:
cobrir o objeto inteiro.

Teste com o modelo real (pulado sem ele): `test_modelo_real_reconstroi_textura` (piso com juntas: erro menor
que o do OpenCV, nada muda fora da área); no Rust, `remocao_real` usa o LaMa quando instalado.

Testes sem o modelo: `tests/test_lama.py` (modelo falso: só a área muda, ordem das cores, recortes, área
grande reduzida, cinza e transparência, rota com e sem o LaMa) e `tests/test_setup_lama.py` (download
simulado: hash errado e arquivo maior são descartados).

## Código

- `services/vision/`: `planta_vision/app.py` (`create_app(token)`, `/health`), `__main__.py` (porta, aviso,
  saída com o stdin), `tests/`, `setup.sh`, `pyproject.toml`.
- `src-tauri/src/vision.rs`: `VisionState` (`status`, `start`, `stop`, `endpoint`), testes com um serviço
  falso (só biblioteca padrão do Python) e um contra o serviço real, fora da rodada padrão:
  `cd src-tauri && cargo test --lib servico_real -- --ignored` (exige o `vision:setup`).
- Frontend: porta `domain/ports/VisionService.ts`; `infrastructure/tauri/TauriVisionService.ts` (respostas
  validadas com Zod) e `infrastructure/visionService.ts`; `features/assistant/` (painel, store,
  `wallDetection.ts` com detectar/aceitar/descartar, `objectRemoval.ts` com pincel e remoção,
  `SuggestionsLayer.tsx` com sugestões, região e pincel, `WallDetectionSection.tsx`,
  `ObjectRemovalSection.tsx`); `domain/vision/detectedWalls.ts` (conversão px→mm e criação das paredes
  conectadas), `domain/vision/brush.ts` (pinceladas mm→px).

Limitação: o caminho do serviço é o do repositório (desenvolvimento). Empacotar o serviço junto do instalador
fica para quando o app for distribuído.
