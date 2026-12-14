import json
import math
import sqlite3
import uuid
from pathlib import Path

import cv2
import pytest

import eval_real
from planta_vision.evaluation import document_to_pixel, find_ground_truth, sha256_file
from tests.synth import make_plan

SCHEMA = """
CREATE TABLE projects (id TEXT PRIMARY KEY, name TEXT, created_at TEXT, updated_at TEXT, opened_at TEXT);
CREATE TABLE document_revisions (id INTEGER PRIMARY KEY AUTOINCREMENT, project_id TEXT,
  schema_version INTEGER, kind TEXT, document_json TEXT, saved_at TEXT);
CREATE TABLE assets (project_id TEXT, id TEXT, sha256 TEXT, mime TEXT, file_name TEXT,
  size_bytes INTEGER, width_px INTEGER, height_px INTEGER, created_at TEXT);
"""


def pixel_to_document(image: dict, size, px: float, py: float):
    """Mesma fórmula de imagePixelToDocument (desktop/src/domain/vision/detectedWalls.ts)."""
    t = image["transform"]
    u = (px / size[0] - 0.5) * image["widthMm"]
    v = (py / size[1] - 0.5) * image["heightMm"]
    r = math.radians(t["rotationDeg"])
    return t["x"] + u * math.cos(r) - v * math.sin(r), t["y"] + u * math.sin(r) + v * math.cos(r)


def test_ida_e_volta_com_rotacao() -> None:
    image = {"transform": {"x": 1200, "y": -300, "rotationDeg": 33}, "widthMm": 12000, "heightMm": 9000}
    size = (1400, 1050)
    for px, py in [(0, 0), (700, 525), (1400, 13), (91.5, 1000)]:
        x, y = pixel_to_document(image, size, px, py)
        bx, by = document_to_pixel(image, size, x, y)
        assert bx == pytest.approx(px, abs=1e-6) and by == pytest.approx(py, abs=1e-6)


def make_db(tmp: Path, image_path: Path, plan, mm_per_px: float, traced: bool = True) -> Path:
    h, w = plan.image.shape
    asset_id, image_id = str(uuid.uuid4()), str(uuid.uuid4())
    image = {
        "id": image_id, "type": "image", "assetId": asset_id, "calibrated": True,
        "transform": {"x": 500, "y": 200, "rotationDeg": 90},
        "widthMm": w * mm_per_px, "heightMm": h * mm_per_px,
    }
    elements = {image_id: image}
    nodes = {}
    for x1, y1, x2, y2 in plan.axes if traced else []:
        ids = []
        for px, py in ((x1, y1), (x2, y2)):
            nid = str(uuid.uuid4())
            x, y = pixel_to_document(image, (w, h), px, py)
            nodes[nid] = {"id": nid, "x": x, "y": y}
            ids.append(nid)
        wid = str(uuid.uuid4())
        elements[wid] = {"id": wid, "type": "wall", "startNodeId": ids[0], "endNodeId": ids[1],
                         "thicknessMm": plan.thickness * mm_per_px}
    db = tmp / "app.db"
    con = sqlite3.connect(db)
    con.executescript(SCHEMA)
    con.execute("INSERT INTO projects VALUES ('p1', 'Casa da praia', '', '2026-12-01', NULL)")
    con.execute("INSERT INTO assets VALUES ('p1', ?, ?, 'image/png', 'x.png', 0, ?, ?, '')",
                (asset_id, sha256_file(image_path), w, h))
    doc = {"elements": elements, "wallNodes": nodes}
    con.execute("INSERT INTO document_revisions (project_id, schema_version, kind, document_json, saved_at)"
                " VALUES ('p1', 2, 'manual', ?, '')", (json.dumps(doc),))
    con.commit()
    con.close()
    return db


def test_avaliacao_completa(tmp_path: Path, monkeypatch) -> None:
    plan = make_plan(7)
    image_path = tmp_path / "planta.png"
    cv2.imwrite(str(image_path), plan.image)
    db = make_db(tmp_path, image_path, plan, mm_per_px=12.5)

    gt = find_ground_truth(db, sha256_file(image_path))
    assert gt and gt.project == "Casa da praia" and len(gt.axes) == len(plan.axes)
    for got, want in zip(gt.axes, plan.axes):
        assert got == pytest.approx(want, abs=1e-6)
    assert gt.thickness_px[0] == pytest.approx(plan.thickness)

    monkeypatch.setattr(eval_real, "OUT", tmp_path / "out")
    (tmp_path / "out").mkdir()
    result = eval_real.evaluate(image_path, db)
    best = max(result["runs"], key=lambda r: r["f1"])
    assert best["precision"] >= 0.9 and best["recall"] >= 0.9
    # 80–300 mm a 12,5 mm/px = 6,4–24 px; os dois modos rodam nas três sensibilidades.
    assert result["guided"]["thicknessPx"] == [6.4, 24.0]
    assert {r["mode"] for r in result["runs"]} == {"sem ajuda", "faixa+região"}
    assert len(result["runs"]) == 6
    assert (tmp_path / "out" / "planta.png").exists()


def test_planta_humanizada_melhora_com_faixa_e_regiao(tmp_path: Path, monkeypatch) -> None:
    from tests.synth import make_humanized

    plan, _ = make_humanized(3)
    image_path = tmp_path / "humanizada.png"
    cv2.imwrite(str(image_path), plan.image)
    # Escala para a espessura sintética (~9–21 px) cair dentro de 80–300 mm.
    db = make_db(tmp_path, image_path, plan, mm_per_px=150 / plan.thickness)
    monkeypatch.setattr(eval_real, "OUT", tmp_path)
    runs = eval_real.evaluate(image_path, db)["runs"]
    best = {m: max(r["f1"] for r in runs if r["mode"] == m) for m in ("sem ajuda", "faixa+região")}
    assert best["faixa+região"] >= 0.9 and best["faixa+região"] > best["sem ajuda"], best


def test_sem_gabarito(tmp_path: Path, monkeypatch) -> None:
    plan = make_plan(8, noise=False)
    image_path = tmp_path / "outra.png"
    cv2.imwrite(str(image_path), plan.image)
    db = make_db(tmp_path, image_path, plan, mm_per_px=10, traced=False)
    monkeypatch.setattr(eval_real, "OUT", tmp_path)
    assert "sem gabarito" in eval_real.evaluate(image_path, db)["error"]
