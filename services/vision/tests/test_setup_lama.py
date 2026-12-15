"""O instalador do LaMa confere tamanho e SHA-256 (download simulado, sem rede)."""

import hashlib
import io

import pytest

import setup_lama


class FakeResponse(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.close()


def fake_download(monkeypatch: pytest.MonkeyPatch, payload: bytes) -> None:
    monkeypatch.setattr(setup_lama.urllib.request, "urlopen", lambda *a, **k: FakeResponse(payload))


def test_guarda_so_o_arquivo_que_confere(tmp_path, monkeypatch: pytest.MonkeyPatch) -> None:
    good = b"modelo de mentira"
    monkeypatch.setattr(setup_lama, "MODEL_BYTES", len(good))
    monkeypatch.setattr(setup_lama, "MODEL_SHA256", hashlib.sha256(good).hexdigest())
    target = tmp_path / "m" / "lama.onnx"

    fake_download(monkeypatch, b"x" * len(good))  # mesmo tamanho, hash errado
    with pytest.raises(SystemExit, match="não confere"):
        setup_lama.download(target)
    assert not target.exists() and not target.with_suffix(".part").exists()

    fake_download(monkeypatch, good + b"a mais")  # maior que o esperado
    with pytest.raises(SystemExit, match="maior"):
        setup_lama.download(target)
    assert not target.exists()

    fake_download(monkeypatch, good)
    setup_lama.download(target)
    assert target.read_bytes() == good
