import cv2
from fastapi.testclient import TestClient

from planta_vision.app import create_app
from tests.synth import make_plan

TOKEN = "t" * 40
AUTH = {"Authorization": f"Bearer {TOKEN}"}


def png(img) -> bytes:
    ok, buf = cv2.imencode(".png", img)
    assert ok
    return buf.tobytes()


def test_detecta_paredes_pela_api() -> None:
    plan = make_plan(1)
    r = TestClient(create_app(TOKEN)).post("/walls/detect", content=png(plan.image), headers=AUTH)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["width"] == plan.image.shape[1]
    assert 6 <= len(body["segments"]) <= 12
    assert abs(body["wallThicknessPx"] - plan.thickness) / plan.thickness < 0.25


def test_parametros_e_entradas_invalidas() -> None:
    client = TestClient(create_app(TOKEN))
    img = png(make_plan(1, noise=False).image)
    assert client.post("/walls/detect?sensitivity=2", content=img, headers=AUTH).status_code == 422
    assert client.post("/walls/detect", content=b"nao e imagem", headers=AUTH).status_code == 415
    assert client.post("/walls/detect", content=b"", headers=AUTH).status_code == 400
    assert client.post("/walls/detect", content=img).status_code == 401
    r = client.post("/walls/detect?orthogonal=false&join_gaps=false", content=img, headers=AUTH)
    assert r.status_code == 200
