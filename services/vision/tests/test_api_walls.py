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


def test_faixa_e_regiao_pela_api() -> None:
    from tests.synth import make_humanized

    plan, (x, y, w, h) = make_humanized(1)
    t = plan.thickness
    client = TestClient(create_app(TOKEN))
    q = f"min_thickness_px={0.5 * t}&max_thickness_px={2 * t}&roi_x={x}&roi_y={y}&roi_w={w}&roi_h={h}"
    r = client.post(f"/walls/detect?{q}", content=png(plan.image), headers=AUTH)
    assert r.status_code == 200, r.text
    assert all(s["y1"] <= y + h + 1 for s in r.json()["segments"])
    bad = client.post("/walls/detect?roi_x=1&roi_y=1", content=png(plan.image), headers=AUTH)
    assert bad.status_code == 422
    inverted = client.post("/walls/detect?min_thickness_px=30&max_thickness_px=10", content=png(plan.image), headers=AUTH)
    assert inverted.status_code == 422
    outside = client.post("/walls/detect?roi_x=99999&roi_y=0&roi_w=5&roi_h=5", content=png(plan.image), headers=AUTH)
    assert outside.status_code == 422
