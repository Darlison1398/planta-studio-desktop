import json
import sqlite3
import uuid
from pathlib import Path

import cv2

import eval_effort
from planta_vision.evaluation import find_correction_pair, sha256_file
from tests.synth import make_plan
from tests.test_evaluation import SCHEMA, pixel_to_document


def doc_with(image: dict, size, walls_px, t_mm: float) -> dict:
    elements = {image["id"]: image}
    nodes = {}
    for x1, y1, x2, y2 in walls_px:
        ids = []
        for px, py in ((x1, y1), (x2, y2)):
            nid = str(uuid.uuid4())
            x, y = pixel_to_document(image, size, px, py)
            nodes[nid] = {"id": nid, "x": x, "y": y}
            ids.append(nid)
        wid = str(uuid.uuid4())
        elements[wid] = {"id": wid, "type": "wall", "startNodeId": ids[0], "endNodeId": ids[1], "thicknessMm": t_mm}
    return {"elements": elements, "wallNodes": nodes}


def test_compara_aceito_com_corrigido(tmp_path: Path, monkeypatch) -> None:
    plan = make_plan(5, noise=False)
    h, w = plan.image.shape
    path = tmp_path / "p.png"
    cv2.imwrite(str(path), plan.image)
    asset = str(uuid.uuid4())
    image = {"id": str(uuid.uuid4()), "type": "image", "assetId": asset, "calibrated": True,
             "transform": {"x": 0, "y": 0, "rotationDeg": 0}, "widthMm": w * 10, "heightMm": h * 10}
    t_mm = plan.thickness * 10
    real = list(plan.axes)
    bogus = [(300, 300, 300, 600), (500, 900, 800, 900)]  # aceitas por engano (móveis)
    accepted = real[:-1] + bogus  # faltou a última parede real
    final = real  # apagou as 2 falsas, desenhou a que faltava
    history = [
        ("manual", {"elements": {}, "wallNodes": {}}),  # projeto novo, sem imagem
        ("manual", doc_with(image, (w, h), [], t_mm)),  # marcador: imagem, sem paredes
        ("manual", doc_with(image, (w, h), accepted, t_mm)),  # logo depois de "Aceitar todas"
        ("auto", doc_with(image, (w, h), accepted[:-1], t_mm)),
        ("manual", doc_with(image, (w, h), final, t_mm)),  # corrigido
    ]
    db = tmp_path / "app.db"
    con = sqlite3.connect(db)
    con.executescript(SCHEMA)
    con.execute("INSERT INTO projects VALUES ('p1', 'projeto2', '', '2026-12-14', NULL)")
    con.execute("INSERT INTO assets VALUES ('p1', ?, ?, 'image/png', 'p.png', 0, ?, ?, '')",
                (asset, sha256_file(path), w, h))
    for kind, doc in history:
        con.execute("INSERT INTO document_revisions (project_id, schema_version, kind, document_json, saved_at)"
                    " VALUES ('p1', 2, ?, ?, '')", (kind, json.dumps(doc)))
    con.commit()
    con.close()

    pair = find_correction_pair(db, sha256_file(path))
    assert pair and len(pair.before.axes) == len(accepted) and len(pair.after.axes) == len(final)

    monkeypatch.setattr(eval_effort, "OUT", tmp_path)
    r = eval_effort.effort(path, db)
    assert (r["accepted"], r["final"], r["deleted"], r["drawn"]) == (len(accepted), len(real), 2, 1)
    assert 0.5 < r["usedLength"] < 1 and 0.5 < r["fromDetectionLength"] < 1


def test_sem_marcador(tmp_path: Path) -> None:
    from tests.test_evaluation import make_db

    plan = make_plan(6, noise=False)
    path = tmp_path / "q.png"
    cv2.imwrite(str(path), plan.image)
    db = make_db(tmp_path, path, plan, mm_per_px=10)  # só uma revisão, já com paredes
    assert find_correction_pair(db, sha256_file(path)) is None


def test_so_salvamentos_automaticos(tmp_path: Path, monkeypatch) -> None:
    """Sem Ctrl+S: o salto de 0 para várias paredes marca o "Aceitar todas"."""
    plan = make_plan(9, noise=False)
    h, w = plan.image.shape
    path = tmp_path / "r.png"
    cv2.imwrite(str(path), plan.image)
    asset = str(uuid.uuid4())
    image = {"id": str(uuid.uuid4()), "type": "image", "assetId": asset, "calibrated": True,
             "transform": {"x": 0, "y": 0, "rotationDeg": 0}, "widthMm": w * 10, "heightMm": h * 10}
    t = plan.thickness * 10
    old = list(plan.axes)
    history = [
        doc_with(image, (w, h), [], t),
        doc_with(image, (w, h), old, t),  # tentativa antiga
        doc_with(image, (w, h), [], t),  # apagou tudo
        doc_with(image, (w, h), old[:5], t),  # aceitou de novo (5 paredes)
        doc_with(image, (w, h), old[:4], t),  # apagou uma
    ]
    # Depois, a imagem foi arrastada 5 m (as paredes ficaram no lugar).
    moved = json.loads(json.dumps(history[-1]))
    moved["elements"][image["id"]]["transform"] = {"x": 5000, "y": 0, "rotationDeg": 0}
    history.append(moved)
    db = tmp_path / "app.db"
    con = sqlite3.connect(db)
    con.executescript(SCHEMA)
    con.execute("INSERT INTO projects VALUES ('p1', 'x', '', '2026-12-14', NULL)")
    con.execute("INSERT INTO assets VALUES ('p1', ?, ?, 'image/png', 'r.png', 0, ?, ?, '')",
                (asset, sha256_file(path), w, h))
    for doc in history:
        con.execute("INSERT INTO document_revisions (project_id, schema_version, kind, document_json, saved_at)"
                    " VALUES ('p1', 2, 'auto', ?, '')", (json.dumps(doc),))
    con.commit()
    con.close()
    monkeypatch.setattr(eval_effort, "OUT", tmp_path)
    r = eval_effort.effort(path, db)
    assert (r["accepted"], r["final"], r["deleted"], r["drawn"]) == (5, 4, 1, 0)
    assert r["unchanged"] is False and r["imageMoved"] is True
