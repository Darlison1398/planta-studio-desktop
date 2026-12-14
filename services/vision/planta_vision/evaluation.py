"""Gabarito para avaliar a detecção em plantas reais (docs/vision-eval.md, tarefa 5.4a).

O gabarito são as paredes que o usuário traçou no Planta Studio por cima da planta importada. Elas
vêm do banco local (lido só para leitura) e voltam para pixels da imagem pela geometria do
elemento de imagem: o inverso de `imagePixelToDocument` (desktop/src/domain/vision).
"""

from __future__ import annotations

import hashlib
import json
import math
import sqlite3
from dataclasses import dataclass
from pathlib import Path

from .metrics import Axis

DEFAULT_DB = Path.home() / ".local/share/com.plantastudio.app/planta-studio.db"


@dataclass
class GroundTruth:
    project: str
    width: int
    height: int
    axes: list[Axis]  # eixos em pixels da imagem
    thickness_px: list[float]
    calibrated: bool
    mm_per_px: float


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def document_to_pixel(image: dict, size: tuple[int, int], x: float, y: float) -> tuple[float, float]:
    """Ponto do desenho (mm) para pixels da imagem (origem no canto superior esquerdo)."""
    t = image["transform"]
    rad = math.radians(t["rotationDeg"])
    dx, dy = x - t["x"], y - t["y"]
    u = dx * math.cos(rad) + dy * math.sin(rad)
    v = -dx * math.sin(rad) + dy * math.cos(rad)
    w, h = size
    return (u / image["widthMm"] + 0.5) * w, (v / image["heightMm"] + 0.5) * h


def walls_in_pixels(document: dict, asset_id: str, size: tuple[int, int]) -> GroundTruth | None:
    """Paredes do documento em pixels da imagem `asset_id`; None se a imagem não está no desenho."""
    elements = document.get("elements", {})
    images = [e for e in elements.values() if e.get("type") == "image" and e.get("assetId") == asset_id]
    if not images:
        return None
    image = images[0]
    mm_per_px = (image["widthMm"] / size[0] + image["heightMm"] / size[1]) / 2
    nodes = document.get("wallNodes", {})
    axes: list[Axis] = []
    thickness: list[float] = []
    for e in elements.values():
        if e.get("type") != "wall":
            continue
        a, b = nodes.get(e["startNodeId"]), nodes.get(e["endNodeId"])
        if not a or not b:
            continue
        x1, y1 = document_to_pixel(image, size, a["x"], a["y"])
        x2, y2 = document_to_pixel(image, size, b["x"], b["y"])
        axes.append((x1, y1, x2, y2))
        thickness.append(e["thicknessMm"] / mm_per_px)
    return GroundTruth("", size[0], size[1], axes, thickness, bool(image.get("calibrated")), mm_per_px)


def region_around(gt: GroundTruth, margin: float) -> tuple[int, int, int, int]:
    """Retângulo em volta das paredes traçadas (simula a região que o usuário escolheria)."""
    xs = [v for a in gt.axes for v in (a[0], a[2])]
    ys = [v for a in gt.axes for v in (a[1], a[3])]
    x0, y0 = max(0, int(min(xs) - margin)), max(0, int(min(ys) - margin))
    x1, y1 = min(gt.width, int(max(xs) + margin) + 1), min(gt.height, int(max(ys) + margin) + 1)
    return x0, y0, x1 - x0, y1 - y0


def find_ground_truth(db: Path, sha256: str) -> GroundTruth | None:
    """Projeto mais recente que contém esta imagem (pelo hash) e tem paredes traçadas sobre ela."""
    con = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
    try:
        rows = con.execute(
            """SELECT p.name, a.id, a.width_px, a.height_px,
                      (SELECT document_json FROM document_revisions r
                        WHERE r.project_id = p.id ORDER BY r.id DESC LIMIT 1)
                 FROM assets a JOIN projects p ON p.id = a.project_id
                WHERE a.sha256 = ?
                ORDER BY p.updated_at DESC""",
            (sha256,),
        ).fetchall()
    finally:
        con.close()
    for name, asset_id, w, h, doc_json in rows:
        if not doc_json:
            continue
        gt = walls_in_pixels(json.loads(doc_json), asset_id, (w, h))
        if gt and gt.axes:
            gt.project = name
            return gt
    return None


@dataclass
class CorrectionPair:
    """Paredes logo depois de aceitar a detecção (`before`) e depois das correções (`after`)."""

    project: str
    before: GroundTruth
    after: GroundTruth


def find_correction_pair(db: Path, sha256: str) -> CorrectionPair | None:
    """Projeto com esta imagem cujo histórico tem: um salvamento manual sem paredes, depois um
    manual com paredes (logo após "Aceitar todas") e, por último, a versão corrigida (a mais recente).
    Usa só revisões manuais como marcadores: o app nunca apaga as manuais."""
    con = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
    try:
        projects = con.execute(
            """SELECT p.id, p.name, a.id, a.width_px, a.height_px
                 FROM assets a JOIN projects p ON p.id = a.project_id
                WHERE a.sha256 = ? ORDER BY p.updated_at DESC""",
            (sha256,),
        ).fetchall()
        for pid, name, asset_id, w, h in projects:
            revisions = con.execute(
                "SELECT kind, document_json FROM document_revisions WHERE project_id = ? ORDER BY id",
                (pid,),
            ).fetchall()
            parsed = [(kind, walls_in_pixels(json.loads(doc), asset_id, (w, h))) for kind, doc in revisions]
            manual = [(i, gt) for i, (kind, gt) in enumerate(parsed) if kind == "manual" and gt]
            empty = [i for i, gt in manual if not gt.axes]
            if not empty:
                continue
            after_empty = [(i, gt) for i, gt in manual if i > empty[-1] and gt.axes]
            latest = parsed[-1][1]
            if not after_empty or not latest or not latest.axes:
                continue
            before = after_empty[0][1]
            before.project = latest.project = name
            return CorrectionPair(name, before, latest)
    finally:
        con.close()
    return None
