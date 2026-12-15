"""Recorte e colagem do LaMa com um modelo falso (o real é testado na 6.2b, se instalado)."""

import json

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from planta_vision import lama
from planta_vision.app import create_app
from planta_vision.lama import SIZE, crop_box, lama_inpaint


class FakeModel:
    """Pinta de verde (RGB 0, 200, 0) o que a máscara cobre; guarda o que recebeu."""

    def __init__(self) -> None:
        self.calls: list[tuple[np.ndarray, np.ndarray]] = []

    def __call__(self, rgb: np.ndarray, mask: np.ndarray) -> np.ndarray:
        assert rgb.shape == (SIZE, SIZE, 3) and mask.shape == (SIZE, SIZE)
        assert rgb.dtype == np.uint8 and mask.dtype == np.uint8
        self.calls.append((rgb.copy(), mask.copy()))
        out = rgb.copy()
        out[mask > 0] = (0, 200, 0)
        return out


def scene(h: int = 800, w: int = 1200) -> tuple[np.ndarray, np.ndarray]:
    img = np.full((h, w, 3), 230, np.uint8)
    img[:, :, 0] = 40  # azul baixo: em RGB vira (230, 230, 40), dá para ver a ordem dos canais
    mask = np.zeros((h, w), np.uint8)
    cv2.rectangle(mask, (300, 300), (380, 360), 255, -1)
    return img, mask


def test_so_a_area_pintada_muda_e_a_ordem_das_cores_esta_certa() -> None:
    img, mask = scene()
    model = FakeModel()
    out = lama_inpaint(img, mask, model)
    assert out.shape == img.shape
    near = cv2.dilate(mask, np.ones((7, 7), np.uint8)) > 0
    assert np.array_equal(out[~near], img[~near])
    assert tuple(out[330, 340]) == (0, 200, 0)  # BGR do verde
    rgb, _ = model.calls[0]
    assert tuple(rgb[0, 0]) == (230, 230, 40)  # o modelo recebe RGB


def test_recorte_com_contexto_dentro_da_imagem() -> None:
    # Área pequena: recorte mínimo; perto da borda: empurrado para dentro.
    assert crop_box(10, 10, 20, 20, (800, 1200)) == (0, 0, 256, 256)
    x0, y0, x1, y1 = crop_box(500, 300, 100, 60, (800, 1200))
    assert x1 - x0 == y1 - y0 == 300 and x0 <= 500 and x1 >= 600
    # Área enorme: o recorte fica no máximo do tamanho da imagem.
    x0, y0, x1, y1 = crop_box(0, 0, 1200, 800, (800, 1200))
    assert (x0, y0, x1, y1) == (0, 0, 1200, 800)


def test_areas_separadas_e_proximas() -> None:
    img, mask = scene()
    cv2.circle(mask, (1000, 650), 30, 255, -1)  # longe: outro recorte
    cv2.rectangle(mask, (390, 300), (400, 360), 255, -1)  # perto da primeira: mesmo recorte
    model = FakeModel()
    out = lama_inpaint(img, mask, model)
    assert len(model.calls) == 2
    assert tuple(out[650, 1000]) == (0, 200, 0) and tuple(out[330, 395]) == (0, 200, 0)


def test_area_grande_reduzida_e_formatos() -> None:
    img, _ = scene()
    big = np.zeros(img.shape[:2], np.uint8)
    cv2.rectangle(big, (100, 100), (1100, 700), 255, -1)
    out = lama_inpaint(img, big, FakeModel())
    assert abs(int(out[400, 600, 1]) - 200) <= 2  # reduzida para 512 e ampliada de volta
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    _, mask = scene()
    out = lama_inpaint(gray, mask, FakeModel())
    assert out.shape == gray.shape and np.array_equal(out[:100], gray[:100])
    rgba = np.dstack([img, np.full(img.shape[:2], 77, np.uint8)])
    out = lama_inpaint(rgba, mask, FakeModel())
    assert out.shape == rgba.shape and (out[:, :, 3] == 77).all()


def test_saida_do_modelo_com_formato_errado() -> None:
    img, mask = scene()
    with pytest.raises(RuntimeError):
        lama_inpaint(img, mask, lambda rgb, m: np.zeros((10, 10, 3), np.uint8))


TOKEN = "t" * 40
AUTH = {"Authorization": f"Bearer {TOKEN}"}


def body(image: np.ndarray) -> bytes:
    meta = json.dumps({"strokes": [{"points": [[340, 330]], "radius": 30}]}).encode()
    ok, png = cv2.imencode(".png", image)
    assert ok
    return len(meta).to_bytes(4, "little") + meta + png.tobytes()


def test_rota_com_e_sem_lama(monkeypatch: pytest.MonkeyPatch) -> None:
    client = TestClient(create_app(TOKEN))
    img, _ = scene()
    monkeypatch.setattr(lama, "available", lambda: False)
    assert client.get("/health", headers=AUTH).json()["lama"] is False
    r = client.post("/image/inpaint?engine=lama", content=body(img), headers=AUTH)
    assert r.status_code == 409 and "setup-lama" in r.json()["detail"]
    assert client.post("/image/inpaint?engine=outro", content=body(img), headers=AUTH).status_code == 422

    monkeypatch.setattr(lama, "available", lambda: True)
    monkeypatch.setattr(lama, "load_model", FakeModel)
    assert client.get("/health", headers=AUTH).json()["lama"] is True
    r = client.post("/image/inpaint?engine=lama", content=body(img), headers=AUTH)
    assert r.status_code == 200, r.text
    out = cv2.imdecode(np.frombuffer(r.content, np.uint8), cv2.IMREAD_COLOR)
    assert tuple(out[330, 340]) == (0, 200, 0)
    # Sem engine: OpenCV, como antes.
    r = client.post("/image/inpaint", content=body(img), headers=AUTH)
    out = cv2.imdecode(np.frombuffer(r.content, np.uint8), cv2.IMREAD_COLOR)
    assert tuple(out[330, 340]) != (0, 200, 0)


def test_sem_modelo_nao_esta_disponivel(tmp_path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(lama, "MODEL_DIR", tmp_path)
    assert lama.available() is False
    (tmp_path / lama.MODEL_FILE).write_bytes(b"incompleto")
    assert lama.available() is False


@pytest.mark.skipif(not lama.available(), reason="LaMa não instalado (npm run vision:setup-lama)")
def test_modelo_real_reconstroi_textura() -> None:
    """Piso com juntas e um "móvel" em cima: o LaMa refaz as juntas melhor que o OpenCV."""
    from planta_vision.inpaint import inpaint

    bg = np.full((400, 600, 3), 225, np.uint8)
    for x in range(0, 600, 30):
        cv2.line(bg, (x, 0), (x, 400), (160, 160, 160), 2)
    img = bg.copy()
    cv2.rectangle(img, (220, 140), (380, 260), (60, 60, 120), -1)
    mask = np.zeros((400, 600), np.uint8)
    cv2.rectangle(mask, (216, 136), (384, 264), 255, -1)
    out = lama_inpaint(img, mask, lama.load_model())
    region = mask > 0
    err = lambda x: float(np.abs(x.astype(np.int16) - bg.astype(np.int16))[region].mean())  # noqa: E731
    assert err(out) < 12, err(out)
    assert err(out) < err(inpaint(img, mask))
    near = cv2.dilate(mask, np.ones((7, 7), np.uint8)) > 0
    assert np.array_equal(out[~near], img[~near])
