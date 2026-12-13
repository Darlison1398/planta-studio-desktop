#!/usr/bin/env bash
# Cria o ambiente do serviço de visão em services/vision/.venv (docs/vision.md).
# Baixa as dependências do PyPI (~100 MB). Usa requirements.lock se existir (versões fixadas).
set -euo pipefail
cd "$(dirname "$0")"

if ! python3 -c "import ensurepip" 2>/dev/null; then
  echo "Falta o suporte a ambientes virtuais do Python. Rode uma vez:" >&2
  echo "  sudo apt install python3-venv" >&2
  exit 1
fi

python3 -m venv .venv
.venv/bin/python -m pip install --upgrade pip
if [[ -f requirements.lock ]]; then
  .venv/bin/python -m pip install -r requirements.lock
  .venv/bin/python -m pip install --no-deps -e .
else
  .venv/bin/python -m pip install -e ".[dev]"
  .venv/bin/python -m pip freeze --exclude-editable > requirements.lock
  echo "Versões fixadas em services/vision/requirements.lock"
fi
echo "Pronto. Teste com: npm run vision:test"
