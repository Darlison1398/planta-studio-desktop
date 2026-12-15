"""Remover objetos de uma imagem (docs/vision.md, tarefa 6.1): reconstrói a área pintada pelo
usuário a partir do entorno. OpenCV clássico, sem modelo.

Para cada região pintada (componente da máscara), olha o anel de pixels em volta:
- anel liso (papel, piso de uma cor só): preenche com a cor mediana dele — limpo, sem a mancha
  que a interpolação deixa em áreas grandes;
- senão: `cv2.inpaint` (Telea), que continua para dentro as cores das bordas. Bom para textos,
  cotas e objetos pequenos; em objetos grandes sobre textura (sofá sobre tapete) fica borrado.
A máscara é dilatada 2 px para pegar a borda suavizada (antialias) dos objetos.
"""

from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np

MAX_STROKES = 500
MAX_POINTS = 20_000  # no total
MAX_RADIUS_PX = 1000
FLAT_STD = 10.0  # desvio-padrão do anel abaixo disto: fundo liso
TELEA_RADIUS = 5


@dataclass(frozen=True)
class Stroke:
    """Pincelada em pixels da imagem: pontos do traço e raio do pincel."""

    points: list[tuple[float, float]]
    radius: float


def stroke_mask(shape: tuple[int, int], strokes: list[Stroke]) -> np.ndarray:
    mask = np.zeros(shape, np.uint8)
    for s in strokes:
        r = max(1, round(s.radius))
        pts = np.round(np.array(s.points, np.float64)).astype(np.int32)
        if len(pts) > 1:
            cv2.polylines(mask, [pts.reshape(-1, 1, 2)], False, 255, 2 * r, cv2.LINE_8)
        for x, y in pts[[0, -1]]:  # pontas redondas (e o ponto único)
            cv2.circle(mask, (int(x), int(y)), r, 255, -1, cv2.LINE_8)
    return mask


def inpaint(image: np.ndarray, mask: np.ndarray) -> np.ndarray:
    """`image` BGR, BGRA ou cinza (uint8); `mask` 255 onde reconstruir. Devolve o mesmo formato
    (o canal alfa fica como estava)."""
    alpha = None
    if image.ndim == 3 and image.shape[2] == 4:
        image, alpha = image[:, :, :3], image[:, :, 3]
    work = image if image.ndim == 3 else image[:, :, None]
    mask = cv2.dilate(mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    out = work.copy()
    n, labels, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
    textured = np.zeros_like(mask)
    ring_kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))
    pad = 6
    for i in range(1, n):
        x, y, w, h, _ = stats[i]
        x0, y0 = max(0, x - pad), max(0, y - pad)
        x1, y1 = min(mask.shape[1], x + w + pad), min(mask.shape[0], y + h + pad)
        region = (labels[y0:y1, x0:x1] == i).astype(np.uint8) * 255
        ring = cv2.dilate(region, ring_kernel) & ~region
        pixels = work[y0:y1, x0:x1][ring > 0]
        if pixels.size and float(pixels.std(axis=0).max()) < FLAT_STD:
            out[y0:y1, x0:x1][region > 0] = np.median(pixels, axis=0).astype(np.uint8)
        else:
            textured[y0:y1, x0:x1] |= region
    if textured.any():
        if work.shape[2] == 1:
            filled = cv2.inpaint(out[:, :, 0], textured, TELEA_RADIUS, cv2.INPAINT_TELEA)[:, :, None]
        else:
            filled = cv2.inpaint(out, textured, TELEA_RADIUS, cv2.INPAINT_TELEA)
        out[textured > 0] = filled[textured > 0]
    result = out if image.ndim == 3 else out[:, :, 0]
    return result if alpha is None else np.dstack([result, alpha])
