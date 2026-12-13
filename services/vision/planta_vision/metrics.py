"""Precisão e cobertura de segmentos detectados contra um gabarito (sintético ou traçado à mão)."""

from __future__ import annotations

import numpy as np

Axis = tuple[float, float, float, float]


def samples(a: Axis, step: float = 2.0) -> np.ndarray:
    x1, y1, x2, y2 = a
    n = max(2, int(np.hypot(x2 - x1, y2 - y1) / step))
    s = np.linspace(0, 1, n)
    return np.column_stack([x1 + (x2 - x1) * s, y1 + (y2 - y1) * s])


def dist_to_segments(points: np.ndarray, segs: list[Axis]) -> np.ndarray:
    best = np.full(len(points), np.inf)
    for x1, y1, x2, y2 in segs:
        a, b = np.array([x1, y1]), np.array([x2, y2])
        ab = b - a
        denom = float(ab @ ab) or 1.0
        t = np.clip(((points - a) @ ab) / denom, 0, 1)
        proj = a + t[:, None] * ab
        best = np.minimum(best, np.hypot(*(points - proj).T))
    return best


def score(detected: list[Axis], truth: list[Axis], tol: float) -> tuple[float, float]:
    """(precisão, cobertura): fração dos pontos (a cada 2 px) de um conjunto a até `tol` px do outro."""
    if not detected or not truth:
        return 0.0, 0.0
    det = np.vstack([samples(a) for a in detected])
    gt = np.vstack([samples(a) for a in truth])
    precision = float(np.mean(dist_to_segments(det, truth) <= tol))
    recall = float(np.mean(dist_to_segments(gt, detected) <= tol))
    return precision, recall
