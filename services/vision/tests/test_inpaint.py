import cv2
import numpy as np
import pytest

from planta_vision.inpaint import Stroke, inpaint, stroke_mask


def scene(background: str, seed: int = 0):
    rng = np.random.default_rng(seed)
    h, w = 400, 600
    if background == "liso":
        bg = np.full((h, w, 3), (232, 228, 225), np.uint8)
    elif background == "gradiente":
        g = np.linspace(180, 245, w, dtype=np.float32)
        bg = np.repeat(np.repeat(g[None, :, None], h, 0), 3, 2).astype(np.uint8)
    else:  # piso com juntas: linhas finas a cada 40 px
        bg = np.full((h, w, 3), 220, np.uint8)
        for x in range(0, w, 40):
            cv2.line(bg, (x, 0), (x, h), (150, 150, 150), 1)
    bg = np.clip(bg.astype(np.int16) + rng.normal(0, 2, bg.shape), 0, 255).astype(np.uint8)
    img = bg.copy()
    # "Móvel": retângulo com contorno escuro e texto.
    cv2.rectangle(img, (200, 150), (380, 260), (90, 90, 90), -1, cv2.LINE_AA)
    cv2.putText(img, "SOFA", (240, 215), cv2.FONT_HERSHEY_SIMPLEX, 1, (20, 20, 20), 2, cv2.LINE_AA)
    obj = np.zeros((h, w), np.uint8)
    cv2.rectangle(obj, (198, 148), (382, 262), 255, -1)
    return bg, img, obj


@pytest.mark.parametrize("background,limit", [("liso", 4), ("gradiente", 8), ("juntas", 20)])
def test_reconstroi_o_fundo(background: str, limit: float) -> None:
    bg, img, obj = scene(background)
    out = inpaint(img, obj)
    err = np.abs(out.astype(np.int16) - bg.astype(np.int16))[obj > 0].mean()
    before = np.abs(img.astype(np.int16) - bg.astype(np.int16))[obj > 0].mean()
    assert err < limit, f"erro médio {err:.1f} (antes {before:.1f})"
    # Fora da área (dilatada 2 px), nada muda.
    outside = cv2.dilate(obj, np.ones((7, 7), np.uint8)) == 0
    assert np.array_equal(out[outside], img[outside])


def test_mascara_por_pinceladas_e_formatos() -> None:
    mask = stroke_mask((100, 200), [Stroke([(10, 10), (190, 10)], 5), Stroke([(50, 80)], 8)])
    assert mask[10, 100] == 255 and mask[10, 3] == 0 and mask[80, 50] == 255 and mask[50, 100] == 0
    gray = np.full((100, 200), 200, np.uint8)
    gray[40:60, 40:60] = 0
    m = np.zeros_like(gray)
    m[38:62, 38:62] = 255
    out = inpaint(gray, m)
    assert out.shape == gray.shape and out[50, 50] > 190
    rgba = np.dstack([np.full((100, 200, 3), 200, np.uint8), np.full((100, 200), 77, np.uint8)])
    out = inpaint(rgba, m)
    assert out.shape == (100, 200, 4) and (out[:, :, 3] == 77).all()
