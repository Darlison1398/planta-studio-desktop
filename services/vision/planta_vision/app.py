"""Aplicação FastAPI. Toda rota exige o token da execução (cabeçalho Authorization)."""

from __future__ import annotations

import secrets
import time

import cv2
import numpy as np
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field, ValidationError

from . import __version__, lama
from .inpaint import MAX_POINTS, MAX_RADIUS_PX, MAX_STROKES, Stroke, inpaint, stroke_mask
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

class StrokeIn(BaseModel):
    points: list[tuple[float, float]] = Field(min_length=1, max_length=MAX_POINTS)
    radius: float = Field(gt=0, le=MAX_RADIUS_PX, allow_inf_nan=False)


class InpaintIn(BaseModel):
    strokes: list[StrokeIn] = Field(min_length=1, max_length=MAX_STROKES)


MAX_META_BYTES = 2 * 1024 * 1024

SERVICE_NAME = "planta-vision"


async def read_image_body(request: Request) -> bytes:
    declared = int(request.headers.get("content-length") or 0)
    if declared > MAX_IMAGE_BYTES + MAX_META_BYTES:
        raise HTTPException(413, "Imagem maior que 30 MB")
    body = await request.body()
    if not body:
        raise HTTPException(400, "Corpo vazio")
    return body


def decode_checked(data: bytes, flags: int) -> np.ndarray:
    if not data or len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(413 if data else 400, "Imagem vazia ou maior que 30 MB")
    image = cv2.imdecode(np.frombuffer(data, np.uint8), flags)
    if image is None:
        raise HTTPException(415, "Formato de imagem não reconhecido")
    if image.shape[0] * image.shape[1] > MAX_PIXELS:
        raise HTTPException(413, "Imagem com pixels demais")
    return image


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
    def health() -> dict[str, str | bool]:
        return {
            "status": "ok",
            "service": SERVICE_NAME,
            "version": __version__,
            "opencv": cv2.__version__,
            "lama": lama.available(),
        }

    @app.post("/walls/detect", response_model=WallsOut)
    async def walls_detect(
        request: Request,
        sensitivity: float = Query(0.5, ge=0, le=1),
        orthogonal: bool = True,
        join_gaps: bool = True,
        min_thickness_px: float | None = Query(None, gt=0, le=500),
        max_thickness_px: float | None = Query(None, gt=0, le=1000),
        roi_x: int | None = Query(None, ge=0, le=100_000),
        roi_y: int | None = Query(None, ge=0, le=100_000),
        roi_w: int | None = Query(None, gt=0, le=100_000),
        roi_h: int | None = Query(None, gt=0, le=100_000),
    ) -> WallsOut:
        roi_parts = (roi_x, roi_y, roi_w, roi_h)
        if any(v is not None for v in roi_parts) and any(v is None for v in roi_parts):
            raise HTTPException(422, "Região incompleta")
        if min_thickness_px and max_thickness_px and min_thickness_px > max_thickness_px:
            raise HTTPException(422, "Espessura mínima maior que a máxima")
        gray = decode_checked(await read_image_body(request), cv2.IMREAD_GRAYSCALE)
        roi = None
        if roi_x is not None and roi_y is not None and roi_w and roi_h:
            if roi_x >= gray.shape[1] or roi_y >= gray.shape[0]:
                raise HTTPException(422, "Região fora da imagem")
            roi = (roi_x, roi_y, roi_w, roi_h)
        started = time.perf_counter()
        det = detect_walls(
            gray,
            DetectParams(
                sensitivity=sensitivity,
                orthogonal_only=orthogonal,
                join_gaps=join_gaps,
                min_thickness_px=min_thickness_px,
                max_thickness_px=max_thickness_px,
                roi=roi,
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

    @app.post("/image/inpaint")
    async def image_inpaint(
        request: Request, engine: str = Query("opencv", pattern="^(opencv|lama)$")
    ) -> Response:
        """Corpo: [u32 LE: tamanho do JSON][JSON {"strokes": [...]}, pixels da imagem][imagem].
        Devolve PNG do mesmo tamanho, com a área pintada reconstruída. `engine`: "opencv" (rápido,
        sem modelo) ou "lama" (exige `npm run vision:setup-lama`)."""
        if engine == "lama" and not lama.available():
            raise HTTPException(409, "LaMa não instalado: rode npm run vision:setup-lama")
        body = await read_image_body(request)
        meta_len = int.from_bytes(body[:4], "little") if len(body) >= 4 else -1
        if not 0 < meta_len <= MAX_META_BYTES or len(body) < 4 + meta_len:
            raise HTTPException(400, "Corpo malformado")
        try:
            meta = InpaintIn.model_validate_json(body[4 : 4 + meta_len])
        except ValidationError as error:
            raise HTTPException(422, "Pinceladas inválidas") from error
        if sum(len(s.points) for s in meta.strokes) > MAX_POINTS:
            raise HTTPException(422, "Pinceladas com pontos demais")
        image = decode_checked(body[4 + meta_len :], cv2.IMREAD_UNCHANGED)
        if image.dtype != np.uint8:  # PNG de 16 bits: reduz para 8
            image = (image // 257).astype(np.uint8)
        h, w = image.shape[:2]
        if any(not (-w <= x <= 2 * w and -h <= y <= 2 * h) for s in meta.strokes for x, y in s.points):
            raise HTTPException(422, "Pincelada fora da imagem")
        mask = stroke_mask((h, w), [Stroke(list(s.points), s.radius) for s in meta.strokes])
        if not mask.any():
            raise HTTPException(422, "Nada pintado sobre a imagem")
        if engine == "lama":
            try:
                result = await run_in_threadpool(lama.lama_inpaint, image, mask, lama.load_model())
            except RuntimeError as error:
                raise HTTPException(500, f"Falha no LaMa: {str(error)[:150]}") from error
        else:
            result = inpaint(image, mask)
        ok, png = cv2.imencode(".png", result)
        if not ok:
            raise HTTPException(500, "Falha ao gerar a imagem")
        return Response(png.tobytes(), media_type="image/png")

    return app
