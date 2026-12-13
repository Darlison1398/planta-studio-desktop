"""Aplicação FastAPI. Toda rota exige o token da execução (cabeçalho Authorization)."""

from __future__ import annotations

import secrets

import cv2
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from . import __version__

SERVICE_NAME = "planta-vision"


def create_app(token: str) -> FastAPI:
    if len(token) < 32:
        raise ValueError("token curto demais")
    app = FastAPI(title=SERVICE_NAME, version=__version__, docs_url=None, redoc_url=None, openapi_url=None)
    expected = f"Bearer {token}".encode()

    @app.middleware("http")
    async def require_token(request: Request, call_next):  # type: ignore[no-untyped-def]
        given = request.headers.get("authorization", "").encode()
        if not secrets.compare_digest(given, expected):
            return JSONResponse({"error": "unauthorized"}, status_code=401)
        return await call_next(request)

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok", "service": SERVICE_NAME, "version": __version__, "opencv": cv2.__version__}

    return app
