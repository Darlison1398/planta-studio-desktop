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

## Painel Assistente

Botão **Assistente** (✨) na barra de ferramentas: painel à esquerda do canvas (dá lugar ao catálogo enquanto
a ferramenta Móveis está ativa) com o estado do serviço, **Iniciar / Parar serviço** e **Verificar de novo**.
Sem instalação, mostra os comandos acima.

## Código

- `services/vision/`: `planta_vision/app.py` (`create_app(token)`, `/health`), `__main__.py` (porta, aviso,
  saída com o stdin), `tests/`, `setup.sh`, `pyproject.toml`.
- `src-tauri/src/vision.rs`: `VisionState` (`status`, `start`, `stop`, `endpoint`), testes com um serviço
  falso (só biblioteca padrão do Python) e um contra o serviço real, fora da rodada padrão:
  `cd src-tauri && cargo test --lib servico_real -- --ignored` (exige o `vision:setup`).
- Frontend: porta `domain/ports/VisionService.ts`; `infrastructure/tauri/TauriVisionService.ts` (respostas
  validadas com Zod) e `infrastructure/visionService.ts`; `features/assistant/` (painel e store).

Limitação: o caminho do serviço é o do repositório (desenvolvimento). Empacotar o serviço junto do instalador
fica para quando o app for distribuído.
