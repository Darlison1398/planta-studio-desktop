"""Avalia a detecção de paredes em plantas reais contra o gabarito traçado no app.

    npm run vision:eval            (na pasta desktop)

Imagens em eval/images/ (fora do git). Para cada uma, procura no banco do app (só leitura) um
projeto com a mesma imagem importada (pelo conteúdo) e paredes traçadas sobre ela. Resultados no
terminal, em eval/out/results.json e em imagens comparativas eval/out/<nome>.png
(verde: gabarito; vermelho: detectado). Ver docs/vision-eval.md.
"""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import cv2
import numpy as np

from planta_vision.evaluation import DEFAULT_DB, find_ground_truth, region_around, sha256_file
from planta_vision.metrics import score
from planta_vision.walls import DetectParams, detect_walls

HERE = Path(__file__).resolve().parent
IMAGES = HERE / "eval/images"
OUT = HERE / "eval/out"
SENSITIVITIES = (0.3, 0.5, 0.7)
# Faixa padrão do app (wallDetection.ts: DEFAULT_WALL_RANGE_MM).
WALL_RANGE_MM = (80, 300)
EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}


def overlay(gray: np.ndarray, truth, detected, path: Path) -> None:
    img = cv2.cvtColor((gray * 0.5 + 127).astype(np.uint8), cv2.COLOR_GRAY2BGR)
    lw = max(2, round(max(gray.shape) / 500))
    for x1, y1, x2, y2 in truth:
        cv2.line(img, (round(x1), round(y1)), (round(x2), round(y2)), (60, 180, 60), lw * 3)
    for x1, y1, x2, y2 in detected:
        cv2.line(img, (round(x1), round(y1)), (round(x2), round(y2)), (40, 40, 230), lw)
    scale = min(1.0, 2000 / max(img.shape[:2]))
    if scale < 1:
        img = cv2.resize(img, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    cv2.imwrite(str(path), img)


def evaluate(path: Path, db: Path) -> dict:
    gray = cv2.imread(str(path), cv2.IMREAD_GRAYSCALE)
    if gray is None:
        return {"image": path.name, "error": "não foi possível ler a imagem"}
    gt = find_ground_truth(db, sha256_file(path)) if db.exists() else None
    result: dict = {"image": path.name, "size": [gray.shape[1], gray.shape[0]]}
    if gt is None:
        result["error"] = "sem gabarito (importe no app e trace as paredes)"
        det = detect_walls(gray)
        overlay(gray, [], [(s.x1, s.y1, s.x2, s.y2) for s in det.segments], OUT / f"{path.stem}.png")
        return result
    truth = gt.axes
    t_gt = float(np.median(gt.thickness_px))
    result |= {"project": gt.project, "walls": len(truth), "thicknessPx": round(t_gt, 1)}
    if not gt.calibrated:
        result["warning"] = "imagem não calibrada no projeto"
    lo, hi = (mm / gt.mm_per_px for mm in WALL_RANGE_MM)
    roi = region_around(gt, 3 * hi)
    result["guided"] = {"thicknessPx": [round(lo, 1), round(hi, 1)], "region": list(roi)}
    modes = {
        "sem ajuda": lambda s: DetectParams(sensitivity=s),
        "faixa+região": lambda s: DetectParams(sensitivity=s, min_thickness_px=lo, max_thickness_px=hi, roi=roi),
    }
    runs = []
    best = None
    for (mode, make), sensitivity in ((m, s) for m in modes.items() for s in SENSITIVITIES):
        started = time.perf_counter()
        det = detect_walls(gray, make(sensitivity))
        elapsed = time.perf_counter() - started
        axes = [(s.x1, s.y1, s.x2, s.y2) for s in det.segments]
        strict = score(axes, truth, t_gt / 2 + 3)
        loose = score(axes, truth, t_gt + 6)
        thick = float(np.median([s.thickness for s in det.segments])) if det.segments else 0.0
        run = {
            "mode": mode,
            "sensitivity": sensitivity,
            "precision": round(strict[0], 3),
            "recall": round(strict[1], 3),
            "precisionLoose": round(loose[0], 3),
            "recallLoose": round(loose[1], 3),
            "segments": len(axes),
            "thicknessErr": round(abs(thick - t_gt) / t_gt, 3) if t_gt else None,
            "ms": round(elapsed * 1000),
        }
        runs.append(run)
        f1 = 2 * strict[0] * strict[1] / ((strict[0] + strict[1]) or 1)
        run["f1"] = round(f1, 3)
        if best is None or f1 > best[0]:
            best = (f1, (mode, sensitivity), axes)
    result["runs"] = runs
    if best:
        result["best"] = list(best[1])
        overlay(gray, truth, best[2], OUT / f"{path.stem}.png")
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--db", type=Path, default=DEFAULT_DB, help="banco do app (só leitura)")
    parser.add_argument("--images", type=Path, default=IMAGES)
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    files = sorted(p for p in args.images.glob("*") if p.suffix.lower() in EXTENSIONS)
    if not files:
        print(f"Nenhuma imagem em {args.images} (PNG, JPG ou WEBP).")
        return
    results = [evaluate(p, args.db) for p in files]
    for r in results:
        print(f"\n{r['image']}  {r.get('size', '')}")
        if "error" in r:
            print(f"  {r['error']}")
            continue
        print(f"  projeto \"{r['project']}\": {r['walls']} paredes, espessura {r['thicknessPx']} px")
        if "warning" in r:
            print(f"  aviso: {r['warning']}")
        g = r["guided"]
        print(f"  faixa {g['thicknessPx'][0]}–{g['thicknessPx'][1]} px, região {g['region']}")
        print("  modo           sens.  precisão  cobertura  (folgada)        segm.  erro esp.  tempo")
        for run in r["runs"]:
            mark = "*" if [run["mode"], run["sensitivity"]] == r.get("best") else " "
            err = f"{run['thicknessErr'] * 100:.0f}%" if run["thicknessErr"] is not None else "—"
            print(
                f" {mark}{run['mode']:<13} {run['sensitivity']:.1f}   {run['precision']:.3f}     {run['recall']:.3f}"
                f"      ({run['precisionLoose']:.3f}/{run['recallLoose']:.3f})"
                f"   {run['segments']:5d}   {err:>6}   {run['ms']} ms"
            )
    (OUT / "results.json").write_text(json.dumps(results, ensure_ascii=False, indent=2))
    print(f"\nComparações em {OUT} (verde: gabarito, vermelho: detectado).")


if __name__ == "__main__":
    main()
