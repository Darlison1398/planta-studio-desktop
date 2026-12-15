import json

import cv2
import numpy as np
from fastapi.testclient import TestClient

from planta_vision.app import create_app

TOKEN = "t" * 40
AUTH = {"Authorization": f"Bearer {TOKEN}"}


def body(strokes, image: bytes) -> bytes:
    meta = json.dumps({"strokes": strokes}).encode()
    return len(meta).to_bytes(4, "little") + meta + image


def png(img) -> bytes:
    ok, buf = cv2.imencode(".png", img)
    assert ok
    return buf.tobytes()


def test_remove_o_objeto_pintado() -> None:
    img = np.full((200, 300, 3), 240, np.uint8)
    cv2.putText(img, "TEXTO", (90, 110), cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 0, 0), 2)
    strokes = [{"points": [[85, 98], [215, 98]], "radius": 22}]
    r = TestClient(create_app(TOKEN)).post("/image/inpaint", content=body(strokes, png(img)), headers=AUTH)
    assert r.status_code == 200, r.text
    assert r.headers["content-type"] == "image/png"
    out = cv2.imdecode(np.frombuffer(r.content, np.uint8), cv2.IMREAD_UNCHANGED)
    assert out.shape == img.shape
    assert out[80:120, 85:215].min() > 230  # o texto sumiu


def test_mantem_transparencia_e_jpeg() -> None:
    client = TestClient(create_app(TOKEN))
    rgba = np.zeros((50, 60, 4), np.uint8)
    rgba[..., :3], rgba[..., 3] = 200, 128
    r = client.post("/image/inpaint", content=body([{"points": [[30, 25]], "radius": 5}], png(rgba)), headers=AUTH)
    out = cv2.imdecode(np.frombuffer(r.content, np.uint8), cv2.IMREAD_UNCHANGED)
    assert out.shape == (50, 60, 4) and (out[..., 3] == 128).all()
    ok, jpg = cv2.imencode(".jpg", np.full((50, 60, 3), 100, np.uint8))
    r = client.post("/image/inpaint", content=body([{"points": [[30, 25]], "radius": 5}], jpg.tobytes()), headers=AUTH)
    assert r.status_code == 200 and r.content.startswith(b"\x89PNG")


def test_entradas_invalidas() -> None:
    client = TestClient(create_app(TOKEN))
    img = png(np.full((50, 60, 3), 200, np.uint8))
    ok = [{"points": [[30, 25]], "radius": 5}]
    post = lambda content, headers=AUTH: client.post("/image/inpaint", content=content, headers=headers).status_code  # noqa: E731
    assert post(body(ok, img), {}) == 401
    assert post(b"") == 400
    assert post(b"\xff\xff\xff\x7f" + img) == 400  # tamanho do JSON absurdo
    assert post(body([], img)) == 422
    assert post(body([{"points": [[30, 25]], "radius": -1}], img)) == 422
    assert post(body([{"points": [[30, 25]], "radius": float("inf")}], img)) == 422
    assert post(body([{"points": [], "radius": 5}], img)) == 422
    assert post(body([{"points": [[9e6, 25]], "radius": 5}], img)) == 422
    assert post(body([{"points": [[-50, -40]], "radius": 5}], img)) == 422  # nada sobre a imagem
    assert post(body(ok, b"nao e imagem")) == 415
    meta = b"{nao json"
    assert post(len(meta).to_bytes(4, "little") + meta + img) == 422
