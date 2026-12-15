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


def image_element(document: dict, asset_id: str) -> dict | None:
    for e in document.get("elements", {}).values():
        if e.get("type") == "image" and e.get("assetId") == asset_id:
            return e
    return None


def walls_in_pixels(
    document: dict, asset_id: str, size: tuple[int, int], image: dict | None = None
) -> GroundTruth | None:
    """Paredes do documento em pixels da imagem `asset_id` (pela posição dela neste documento, ou
    pela de `image` se dada); None se a imagem não está no desenho."""
    elements = document.get("elements", {})
    image = image or image_element(document, asset_id)
    if not image:
        return None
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
    # A imagem mudou de lugar ou de escala depois de aceitar (a comparação usa a posição de antes).
    image_moved: bool = False


# "Aceitar todas" cria todas as paredes de uma vez: um salto de 0 para pelo menos isto.
MIN_ACCEPTED_WALLS = 5


def find_correction_pair(db: Path, sha256: str) -> CorrectionPair | None:
    """Projeto com esta imagem cujo histórico tem o momento de "Aceitar todas" (a última versão em que
    as paredes saltam de nenhuma para várias de uma vez) e versões depois dele. `after` é a mais
    recente. Não depende de salvamentos manuais: as automáticas também contam (o app guarda as 20
    últimas, então o salto se perde se houver mais de 20 salvamentos automáticos depois dele)."""
    con = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
    try:
        projects = con.execute(
            """SELECT p.id, p.name, a.id, a.width_px, a.height_px
                 FROM assets a JOIN projects p ON p.id = a.project_id
                WHERE a.sha256 = ? ORDER BY p.updated_at DESC""",
            (sha256,),
        ).fetchall()
        for pid, name, asset_id, w, h in projects:
            raw = [
                json.loads(doc)
                for (doc,) in con.execute(
                    "SELECT document_json FROM document_revisions WHERE project_id = ? ORDER BY id", (pid,)
                )
            ]
            docs = [walls_in_pixels(d, asset_id, (w, h)) for d in raw]
            jumps = [
                i
                for i in range(1, len(docs))
                if docs[i] and docs[i - 1] and not docs[i - 1].axes and len(docs[i].axes) >= MIN_ACCEPTED_WALLS
            ]
            latest = docs[-1] if docs else None
            if not jumps or not latest or not latest.axes:
                continue
            before = docs[jumps[-1]]
            assert before is not None
            # Paredes não acompanham a imagem: compara tudo pela posição dela ao aceitar.
            image_then = image_element(raw[jumps[-1]], asset_id)
            image_now = image_element(raw[-1], asset_id)
            after = walls_in_pixels(raw[-1], asset_id, (w, h), image_then)
            if after is None or not after.axes:
                continue
            moved = bool(image_now and image_then) and any(
                image_now[k] != image_then[k] for k in ("transform", "widthMm", "heightMm")
            )
            before.project = after.project = name
            return CorrectionPair(name, before, after, moved)
    finally:
        con.close()
    return None
