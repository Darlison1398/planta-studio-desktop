"""Instala o LaMa (tarefa 6.2): onnxruntime (~18 MB, do PyPI) e o modelo lama_fp32.onnx (208 MB,
do Hugging Face, Apache 2.0) em services/vision/models/. Confere tamanho e SHA-256 antes de
guardar. Só roda quando o usuário pede (npm run vision:setup-lama); o app nunca baixa nada.
"""

from __future__ import annotations

import hashlib
import subprocess
import sys
import urllib.request
from pathlib import Path

from planta_vision.lama import MODEL_BYTES, MODEL_SHA256, MODEL_URL, model_path

ORT_REQUIREMENT = "onnxruntime>=1.20,<2"
CHUNK = 1024 * 1024


def sha256_of(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as f:
        while block := f.read(CHUNK):
            digest.update(block)
    return digest.hexdigest()


def download(target: Path) -> None:
    partial = target.with_suffix(".part")
    partial.parent.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(MODEL_URL, timeout=60) as response, partial.open("wb") as out:  # noqa: S310 (URL fixa)
        done = 0
        while block := response.read(CHUNK):
            done += len(block)
            if done > MODEL_BYTES:
                partial.unlink()
                sys.exit("Download maior que o esperado: interrompido")
            out.write(block)
            print(f"\r  {done / 1e6:6.1f} / {MODEL_BYTES / 1e6:.1f} MB", end="", flush=True)
    print()
    if partial.stat().st_size != MODEL_BYTES or sha256_of(partial) != MODEL_SHA256:
        partial.unlink()
        sys.exit("O arquivo baixado não confere (tamanho ou SHA-256): descartado")
    partial.replace(target)


def main() -> None:
    print(f"Instalando {ORT_REQUIREMENT} …")
    subprocess.run([sys.executable, "-m", "pip", "install", ORT_REQUIREMENT], check=True)
    target = model_path()
    if target.is_file() and target.stat().st_size == MODEL_BYTES and sha256_of(target) == MODEL_SHA256:
        print(f"Modelo já instalado e conferido: {target}")
    else:
        print(f"Baixando o modelo ({MODEL_BYTES / 1e6:.0f} MB) de {MODEL_URL}")
        download(target)
        print(f"Modelo conferido (SHA-256) e guardado em {target}")
    print("Pronto. No app: Assistente → Parar e Iniciar serviço; em Remover objetos, Qualidade: Melhor (LaMa).")


if __name__ == "__main__":
    main()
