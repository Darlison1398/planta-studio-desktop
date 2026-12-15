"""Remover objetos com o LaMa (docs/vision.md, tarefa 6.2): modelo de reconstrução de imagens
(big-lama convertido para ONNX, Apache 2.0), rodado no processador pelo onnxruntime.

O modelo e o onnxruntime são opcionais: instalados só por `npm run vision:setup-lama` (o serviço
nunca baixa nada). Sem eles, `available()` é falso e a rota recusa o motor "lama".

O modelo tem entrada fixa de 512 × 512. Para cada área pintada: recorte quadrado em volta, com
margem de contexto → reduz/amplia para 512 → modelo → volta ao tamanho do recorte → cola só os
pixels pintados, com a borda suavizada. Fora da área, nada muda.
"""

from __future__ import annotations

import threading
from pathlib import Path
from typing import Protocol

import cv2
import numpy as np

MODEL_DIR = Path(__file__).resolve().parent.parent / "models"
MODEL_FILE = "lama_fp32.onnx"
MODEL_URL = "https://huggingface.co/Carve/LaMa-ONNX/resolve/main/lama_fp32.onnx"
MODEL_SHA256 = "1faef5301d78db7dda502fe59966957ec4b79dd64e16f03ed96913c7a4eb68d6"
MODEL_BYTES = 208_044_816
SIZE = 512

# Contexto em volta da área: o modelo precisa ver o entorno para inventar o fundo.
CONTEXT = 1.0  # margem = este fator × o maior lado da área
MIN_CROP = 256  # recortes menores que isto perdem contexto (e seriam ampliados demais)
FEATHER_PX = 3


class Model(Protocol):
    """Recebe RGB uint8 512×512×3 e máscara uint8 512×512 (255 = reconstruir); devolve RGB uint8."""

    def __call__(self, rgb: np.ndarray, mask: np.ndarray) -> np.ndarray: ...


def model_path() -> Path:
    return MODEL_DIR / MODEL_FILE


def available() -> bool:
    """Modelo baixado (no tamanho certo; o hash foi conferido na instalação) e onnxruntime presente."""
    path = model_path()
    if not path.is_file() or path.stat().st_size != MODEL_BYTES:
        return False
    try:
        import onnxruntime  # noqa: F401
    except ImportError:
        return False
    return True


class OnnxModel:
    """O modelo real: entradas "image" (1×3×512×512, RGB 0–1) e "mask" (1×1×512×512, 0 ou 1);
    saída 1×3×512×512 RGB 0–255. Os formatos são conferidos ao carregar."""

    def __init__(self, path: Path) -> None:
        import onnxruntime as ort

        options = ort.SessionOptions()
        options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        self.session = ort.InferenceSession(str(path), options, providers=["CPUExecutionProvider"])
        inputs = {i.name: i for i in self.session.get_inputs()}
        self.image_name = next((n for n in inputs if "image" in n.lower()), None)
        self.mask_name = next((n for n in inputs if "mask" in n.lower()), None)
        if not self.image_name or not self.mask_name or len(inputs) != 2:
            raise RuntimeError(f"Modelo com entradas inesperadas: {list(inputs)}")
        for name, channels in ((self.image_name, 3), (self.mask_name, 1)):
            shape = list(inputs[name].shape)
            if shape[1:] != [channels, SIZE, SIZE]:
                raise RuntimeError(f"Entrada {name} com formato inesperado: {shape}")

    def __call__(self, rgb: np.ndarray, mask: np.ndarray) -> np.ndarray:
        image = rgb.astype(np.float32).transpose(2, 0, 1)[None] / 255.0
        m = (mask > 0).astype(np.float32)[None, None]
        # Entrada 0–1, saída 0–255 (conferido com o modelo da Carve, tarefa 6.2b).
        out = self.session.run(None, {self.image_name: image, self.mask_name: m})[0][0]
        return np.clip(out.transpose(1, 2, 0), 0, 255).astype(np.uint8)


_lock = threading.Lock()
_model: Model | None = None


def load_model() -> Model:
    """Carrega o modelo uma vez, no primeiro uso (não ao iniciar o serviço)."""
    global _model
    with _lock:
        if _model is None:
            _model = OnnxModel(model_path())
        return _model


def crop_box(x: int, y: int, w: int, h: int, shape: tuple[int, int]) -> tuple[int, int, int, int]:
    """Recorte quadrado em volta da área (x, y, w, h), com contexto, dentro da imagem."""
    H, W = shape
    side = max(w, h) * (1 + 2 * CONTEXT)
    side = int(min(max(side, MIN_CROP), max(W, H)))
    cx, cy = x + w / 2, y + h / 2
    x0 = int(round(min(max(cx - side / 2, 0), max(W - side, 0))))
    y0 = int(round(min(max(cy - side / 2, 0), max(H - side, 0))))
    return x0, y0, min(W, x0 + side), min(H, y0 + side)


def lama_inpaint(image: np.ndarray, mask: np.ndarray, model: Model) -> np.ndarray:
    """Como `inpaint.inpaint`: `image` BGR, BGRA ou cinza (uint8), `mask` 255 onde reconstruir;
    devolve o mesmo formato (alfa intacto)."""
    alpha = None
    if image.ndim == 3 and image.shape[2] == 4:
        image, alpha = image[:, :, :3], image[:, :, 3]
    gray = image.ndim == 2
    bgr = cv2.cvtColor(image, cv2.COLOR_GRAY2BGR) if gray else image.copy()
    mask = cv2.dilate(mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    # Áreas próximas viram um recorte só (o modelo vê as duas de uma vez).
    joined = cv2.dilate(mask, cv2.getStructuringElement(cv2.MORPH_RECT, (31, 31)))
    n, _, stats, _ = cv2.connectedComponentsWithStats(joined, connectivity=8)
    for i in range(1, n):
        x, y, w, h, _ = stats[i]
        x0, y0, x1, y1 = crop_box(int(x), int(y), int(w), int(h), mask.shape)
        crop_mask = mask[y0:y1, x0:x1]
        if not crop_mask.any():
            continue
        crop = bgr[y0:y1, x0:x1]
        ch, cw = crop.shape[:2]
        shrink = cw > SIZE or ch > SIZE
        small = cv2.resize(crop, (SIZE, SIZE), interpolation=cv2.INTER_AREA if shrink else cv2.INTER_CUBIC)
        small_mask = cv2.resize(crop_mask, (SIZE, SIZE), interpolation=cv2.INTER_NEAREST)
        small_mask = cv2.dilate(small_mask, np.ones((3, 3), np.uint8))
        out = model(cv2.cvtColor(small, cv2.COLOR_BGR2RGB), small_mask)
        if out.shape != (SIZE, SIZE, 3) or out.dtype != np.uint8:
            raise RuntimeError("Saída do modelo com formato inesperado")
        back = cv2.resize(cv2.cvtColor(out, cv2.COLOR_RGB2BGR), (cw, ch), interpolation=cv2.INTER_CUBIC)
        # Borda suave por dentro da área: o original fora dela fica intacto.
        inside = (crop_mask > 0).astype(np.float32)
        soft = np.minimum(cv2.GaussianBlur(inside, (0, 0), FEATHER_PX) * 2, 1.0) * inside
        soft = soft[:, :, None]
        bgr[y0:y1, x0:x1] = np.clip(soft * back + (1 - soft) * crop, 0, 255).astype(np.uint8)
    result = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY) if gray else bgr
    return result if alpha is None else np.dstack([result, alpha])
