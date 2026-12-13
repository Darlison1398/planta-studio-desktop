"""Ponto de entrada: `python -m planta_vision`.

Iniciado pelo app (src-tauri/src/vision.rs):
- token em PLANTA_VISION_TOKEN (variável de ambiente, não argumento: não aparece no `ps`);
- escuta só em 127.0.0.1, numa porta livre escolhida aqui; avisa no stdout:
  `PLANTA_VISION_READY port=<porta>`;
- termina quando o stdin fecha (o app saiu ou matou o processo).
"""

from __future__ import annotations

import os
import socket
import sys
import threading

import uvicorn

from .app import create_app


def _exit_when_parent_goes() -> None:
    sys.stdin.read()  # bloqueia até EOF
    os._exit(0)


def main() -> None:
    token = os.environ.pop("PLANTA_VISION_TOKEN", "")
    app = create_app(token)
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.bind(("127.0.0.1", 0))
    # Escuta já: quem receber o aviso pode conectar na hora (a conexão espera na fila até o
    # servidor começar a atender).
    sock.listen(64)
    port = sock.getsockname()[1]
    threading.Thread(target=_exit_when_parent_goes, daemon=True).start()
    config = uvicorn.Config(app, log_level="warning", access_log=False)
    server = uvicorn.Server(config)
    print(f"PLANTA_VISION_READY port={port}", flush=True)
    server.run(sockets=[sock])


if __name__ == "__main__":
    main()
