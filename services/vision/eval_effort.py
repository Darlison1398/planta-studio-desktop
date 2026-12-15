"""Esforço de correção da detecção em plantas reais: `npm run vision:eval-effort` (docs/vision-eval.md).

Para cada imagem de eval/images/, acha no banco do app (só leitura) o projeto com ela e compara as
paredes logo depois de "Aceitar todas" com as paredes depois das correções do usuário:
quanto da detecção foi aproveitado, quanto do resultado final veio dela, quantas paredes foram
apagadas e quantas desenhadas. Resultados no terminal e em eval/out/effort.json.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import cv2
import numpy as np

from planta_vision.evaluation import DEFAULT_DB, find_correction_pair, sha256_file
from planta_vision.metrics import Axis, dist_to_segments, samples, score

HERE = Path(__file__).resolve().parent
IMAGES = HERE / "eval/images"
OUT = HERE / "eval/out"
EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}
# Uma parede "sobreviveu" se pelo menos metade do comprimento dela está no outro conjunto.
KEPT = 0.5


def covered(walls: list[Axis], other: list[Axis], tol: float) -> list[float]:
    """Fração do comprimento de cada parede que fica a até `tol` px de alguma do outro conjunto."""
    if not other:
        return [0.0 for _ in walls]
    return [float(np.mean(dist_to_segments(samples(w), other) <= tol)) for w in walls]


def length(walls: list[Axis]) -> float:
    return float(sum(np.hypot(x2 - x1, y2 - y1) for x1, y1, x2, y2 in walls))


def effort(path: Path, db: Path) -> dict:
    pair = find_correction_pair(db, sha256_file(path)) if db.exists() else None
    if pair is None:
        return {
            "image": path.name,
            "error": "nenhum projeto com esta imagem em que as paredes saltam de 0 para várias (Aceitar todas)",
        }
    before, after = pair.before.axes, pair.after.axes
    t = float(np.median(pair.after.thickness_px))
    tol = t / 2 + 3
    used, from_detection = score(before, after, tol)
    kept_before = covered(before, after, tol)
    kept_after = covered(after, before, tol)
    return {
        "image": path.name,
        "project": pair.project,
        "mmPerPx": round(pair.after.mm_per_px, 2),
        "calibrated": pair.after.calibrated,
        "accepted": len(before),
        "final": len(after),
        "deleted": sum(c < KEPT for c in kept_before),
        "drawn": sum(c < KEPT for c in kept_after),
        "usedLength": round(used, 3),
        "fromDetectionLength": round(from_detection, 3),
        "unchanged": before == after,
        "imageMoved": pair.image_moved,
        "acceptedLengthPx": round(length(before)),
        "finalLengthPx": round(length(after)),
    }


def overlay(path: Path, db: Path) -> None:
    pair = find_correction_pair(db, sha256_file(path))
    gray = cv2.imread(str(path), cv2.IMREAD_GRAYSCALE)
    if pair is None or gray is None:
        return
    img = cv2.cvtColor((gray * 0.5 + 127).astype(np.uint8), cv2.COLOR_GRAY2BGR)
    lw = max(2, round(max(gray.shape) / 500))
    for color, walls, width in ((60, 180, 60), pair.after.axes, lw * 3), ((40, 40, 230), pair.before.axes, lw):
        for x1, y1, x2, y2 in walls:
            cv2.line(img, (round(x1), round(y1)), (round(x2), round(y2)), color, width)
    cv2.imwrite(str(OUT / f"{path.stem}-correcao.png"), img)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--db", type=Path, default=DEFAULT_DB)
    parser.add_argument("--images", type=Path, default=IMAGES)
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    files = sorted(p for p in args.images.glob("*") if p.suffix.lower() in EXTENSIONS)
    results = []
    for p in files:
        r = effort(p, args.db)
        results.append(r)
        print(f"\n{r['image']}")
        if "error" in r:
            print(f"  {r['error']}")
            continue
        overlay(p, args.db)
        print(f"  projeto \"{r['project']}\", {r['mmPerPx']} mm/px{'' if r['calibrated'] else ' (NÃO calibrada)'}")
        if r["imageMoved"]:
            print("  aviso: a imagem foi movida ou reescalada depois de aceitar (comparado pela posição ao aceitar)")
        if r["unchanged"]:
            print("  aviso: nenhuma correção salva depois de aceitar (versão final igual à aceita)")
        print(f"  aceitas {r['accepted']} → final {r['final']}: apagadas {r['deleted']}, desenhadas {r['drawn']}")
        print(f"  da detecção aproveitado: {r['usedLength'] * 100:.0f}% do comprimento")
        print(f"  do resultado final veio da detecção: {r['fromDetectionLength'] * 100:.0f}% do comprimento")
    (OUT / "effort.json").write_text(json.dumps(results, ensure_ascii=False, indent=2))
    print(f"\nComparações em {OUT}/*-correcao.png (verde: final; vermelho: aceito da detecção).")


if __name__ == "__main__":
    main()
