"""Mede a detecção de paredes em plantas sintéticas: `npm run vision:bench` (docs/vision.md)."""

from __future__ import annotations

import sys
import time

import numpy as np

from planta_vision.walls import detect_walls
from tests.synth import make_plan, score


def main(n: int = 50) -> None:
    precision, recall, thick, counts, times = [], [], [], [], []
    for seed in range(n):
        plan = make_plan(seed)
        started = time.perf_counter()
        det = detect_walls(plan.image)
        times.append(time.perf_counter() - started)
        p, r = score([(s.x1, s.y1, s.x2, s.y2) for s in det.segments], plan.axes, plan.thickness / 2 + 3)
        precision.append(p)
        recall.append(r)
        thick.append(abs(det.wall_thickness_px - plan.thickness) / plan.thickness)
        counts.append(len(det.segments) / len(plan.axes))
    print(f"{n} plantas sintéticas (1400 px, com ruído)")
    print(f"  precisão   média {np.mean(precision):.3f}  mínima {np.min(precision):.3f}")
    print(f"  cobertura  média {np.mean(recall):.3f}  mínima {np.min(recall):.3f}")
    print(f"  espessura  erro médio {np.mean(thick) * 100:.1f}%  máximo {np.max(thick) * 100:.1f}%")
    print(f"  segmentos por parede desenhada: {np.mean(counts):.2f}")
    print(f"  tempo médio {np.mean(times) * 1000:.0f} ms")


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 50)
