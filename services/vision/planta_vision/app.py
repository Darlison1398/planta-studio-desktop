"""Aplicação FastAPI. Toda rota exige o token da execução (cabeçalho Authorization)."""

from __future__ import annotations

import secrets
import time

import cv2
import numpy as np
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from . import __version__
from .walls import DetectParams, detect_walls

MAX_IMAGE_BYTES = 30 * 1024 * 1024
MAX_PIXELS = 60_000_000


class SegmentOut(BaseModel):
    x1: float
    y1: float
    x2: float
    y2: float
    thickness: float


class WallsOut(BaseModel):
    width: int
    height: int
    wallThicknessPx: float
    segments: list[SegmentOut]
    elapsedMs: int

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

    @app.post("/walls/detect", response_model=WallsOut)
    async def walls_detect(
        request: Request,
        sensitivity: float = Query(0.5, ge=0, le=1),
        orthogonal: bool = True,
        join_gaps: bool = True,
        min_thickness_px: float | None = Query(None, gt=0, le=500),
    ) -> WallsOut:
        declared = int(request.headers.get("content-length") or 0)
        if declared > MAX_IMAGE_BYTES:
            raise HTTPException(413, "Imagem maior que 30 MB")
        body = await request.body()
        if not body or len(body) > MAX_IMAGE_BYTES:
            raise HTTPException(413 if body else 400, "Imagem vazia ou maior que 30 MB")
        gray = cv2.imdecode(np.frombuffer(body, np.uint8), cv2.IMREAD_GRAYSCALE)
        if gray is None:
            raise HTTPException(415, "Formato de imagem não reconhecido")
        if gray.shape[0] * gray.shape[1] > MAX_PIXELS:
            raise HTTPException(413, "Imagem com pixels demais")
        started = time.perf_counter()
        det = detect_walls(
            gray,
            DetectParams(
                sensitivity=sensitivity,
                orthogonal_only=orthogonal,
                join_gaps=join_gaps,
                min_thickness_px=min_thickness_px,
            ),
        )
        return WallsOut(
            width=det.width,
            height=det.height,
            wallThicknessPx=round(det.wall_thickness_px, 2),
            segments=[
                SegmentOut(
                    x1=round(sg.x1, 2), y1=round(sg.y1, 2), x2=round(sg.x2, 2), y2=round(sg.y2, 2),
                    thickness=round(sg.thickness, 2),
                )
                for sg in det.segments
            ],
            elapsedMs=round((time.perf_counter() - started) * 1000),
        )

    return app
