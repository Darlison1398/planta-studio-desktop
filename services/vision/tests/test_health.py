from fastapi.testclient import TestClient

from planta_vision.app import create_app

TOKEN = "t" * 40


def client() -> TestClient:
    return TestClient(create_app(TOKEN))


def test_health_com_token() -> None:
    r = client().get("/health", headers={"Authorization": f"Bearer {TOKEN}"})
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["service"] == "planta-vision"
    assert body["opencv"]


def test_sem_token_ou_token_errado_recusa() -> None:
    assert client().get("/health").status_code == 401
    assert client().get("/health", headers={"Authorization": "Bearer errado"}).status_code == 401


def test_sem_documentacao_publica() -> None:
    headers = {"Authorization": f"Bearer {TOKEN}"}
    assert client().get("/docs", headers=headers).status_code == 404
    assert client().get("/openapi.json", headers=headers).status_code == 404


def test_token_curto_recusado() -> None:
    import pytest

    with pytest.raises(ValueError):
        create_app("curto")
