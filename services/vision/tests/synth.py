"""Plantas sintéticas com paredes conhecidas, para medir a detecção (tests/test_walls.py)."""

from __future__ import annotations

from dataclasses import dataclass, field

import cv2
import numpy as np

Axis = tuple[float, float, float, float]


@dataclass
class Plan:
    image: np.ndarray  # tons de cinza
    axes: list[Axis]  # eixos das paredes (contínuos através dos vãos de porta)
    thickness: float
    diagonals: list[Axis] = field(default_factory=list)


def _draw_wall(img: np.ndarray, a: Axis, t: float) -> None:
    x1, y1, x2, y2 = a
    length = np.hypot(x2 - x1, y2 - y1)
    ux, uy = (x2 - x1) / length, (y2 - y1) / length
    px, py = -uy * t / 2, ux * t / 2
    # Estende meia espessura nas pontas (cantos cheios).
    sx, sy = x1 - ux * t / 2, y1 - uy * t / 2
    ex, ey = x2 + ux * t / 2, y2 + uy * t / 2
    poly = np.array([[sx + px, sy + py], [ex + px, ey + py], [ex - px, ey - py], [sx - px, sy - py]])
    cv2.fillPoly(img, [np.round(poly).astype(np.int32)], 0)


def _gap(img: np.ndarray, a: Axis, t: float, at: float, width: float) -> None:
    """Abre um vão de porta de `width` px centrado em `at` (0…1) ao longo do eixo."""
    x1, y1, x2, y2 = a
    cx, cy = x1 + (x2 - x1) * at, y1 + (y2 - y1) * at
    if y1 == y2:
        cv2.rectangle(img, (int(cx - width / 2), int(cy - t)), (int(cx + width / 2), int(cy + t)), 255, -1)
    else:
        cv2.rectangle(img, (int(cx - t), int(cy - width / 2)), (int(cx + t), int(cy + width / 2)), 255, -1)


def make_plan(seed: int, *, size: int = 1400, noise: bool = True, diagonal: bool = False) -> Plan:
    """Casa retangular com 2–5 paredes internas (mais finas que as externas), portas, janelas e,
    com `noise`, textos (alguns em negrito), cota, móveis, sujeira, desfoque e JPEG."""
    rng = np.random.default_rng(seed)
    t = float(rng.integers(12, 22))  # externas
    ti = float(round(t * rng.uniform(0.6, 0.85)))  # internas
    img = np.full((size, size), 255, np.uint8)
    m = size * 0.12
    x0, y0 = m + rng.uniform(0, 60), m + rng.uniform(0, 60)
    x1, y1 = size - m - rng.uniform(0, 60), size - m - rng.uniform(0, 60)
    outer: list[Axis] = [(x0, y0, x1, y0), (x1, y0, x1, y1), (x0, y1, x1, y1), (x0, y0, x0, y1)]
    for a in outer:
        _draw_wall(img, a, t)
    # Uma parede vertical de ponta a ponta; horizontais saindo dela até as externas (T).
    vx = float(rng.uniform(x0 + 0.35 * (x1 - x0), x0 + 0.65 * (x1 - x0)))
    inner: list[Axis] = [(vx, y0, vx, y1)]
    for side_x in (x0, x1):
        ys = sorted(rng.uniform(y0 + 0.2 * (y1 - y0), y1 - 0.2 * (y1 - y0), int(rng.integers(0, 3))))
        if ys and len(ys) == 2 and ys[1] - ys[0] < 0.2 * (y1 - y0):
            ys = ys[:1]
        inner += [(min(side_x, vx), float(y), max(side_x, vx), float(y)) for y in ys]
    if len(inner) == 1:
        inner.append((x0, (y0 + y1) / 2, vx, (y0 + y1) / 2))
    for a in inner:
        _draw_wall(img, a, ti)
    door = t * 5.5
    _gap(img, outer[2], t, 0.25, door)  # entrada
    for a in inner:
        _gap(img, a, ti, float(rng.uniform(0.3, 0.7)), door)
    # Janelas: vão na externa com duas linhas finas (como no desenho técnico).
    for a, at in ((outer[0], 0.7), (outer[1], 0.4)):
        _gap(img, a, t, at, door * 1.4)
        ax1, ay1, ax2, ay2 = a
        cx, cy = ax1 + (ax2 - ax1) * at, ay1 + (ay2 - ay1) * at
        w = door * 1.4 / 2
        for off in (-t / 4, t / 4):
            if ay1 == ay2:
                cv2.line(img, (int(cx - w), int(cy + off)), (int(cx + w), int(cy + off)), 0, 1)
            else:
                cv2.line(img, (int(cx + off), int(cy - w)), (int(cx + off), int(cy + w)), 0, 1)

    diagonals: list[Axis] = []
    if diagonal:
        d = (vx + 0.15 * (x1 - vx), y0 + 0.55 * (y1 - y0), x1 - 0.1 * (x1 - vx), y1 - 0.1 * (y1 - y0))
        _draw_wall(img, d, ti)
        diagonals.append(d)

    if noise:
        for i in range(6):  # nomes dos cômodos (os dois primeiros em negrito)
            org = (int(rng.uniform(x0 + 40, x1 - 220)), int(rng.uniform(y0 + 60, y1 - 40)))
            cv2.putText(img, "QUARTO 12m2", org, cv2.FONT_HERSHEY_SIMPLEX, rng.uniform(0.7, 1.3), 0, 4 if i < 2 else 2)
        cy = int(y0 - t - 40)  # cota
        cv2.line(img, (int(x0), cy), (int(x1), cy), 0, 1)
        for x in (x0, x1):
            cv2.line(img, (int(x), cy - 12), (int(x), cy + 12), 0, 1)
        cv2.putText(img, "8,50", (int((x0 + x1) / 2), cy - 8), cv2.FONT_HERSHEY_SIMPLEX, 0.8, 0, 2)
        for _ in range(6):  # móveis (traço de 1–3 px)
            fx, fy = rng.uniform(x0 + 30, x1 - 200), rng.uniform(y0 + 30, y1 - 150)
            cv2.rectangle(img, (int(fx), int(fy)), (int(fx + 150), int(fy + 90)), 0, int(rng.integers(1, 4)))
        img = (img.astype(np.float32) * 0.92 + 12).astype(np.float32)
        img += rng.normal(0, 6, img.shape)
        dots = rng.random(img.shape) < 0.0008
        img[dots] = 40
        img = cv2.GaussianBlur(np.clip(img, 0, 255).astype(np.uint8), (3, 3), 0)
        ok, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 60])
        assert ok
        img = cv2.imdecode(buf, cv2.IMREAD_GRAYSCALE)
    return Plan(img, outer + inner, t, diagonals)


def _samples(a: Axis, step: float = 2.0) -> np.ndarray:
    x1, y1, x2, y2 = a
    n = max(2, int(np.hypot(x2 - x1, y2 - y1) / step))
    s = np.linspace(0, 1, n)
    return np.column_stack([x1 + (x2 - x1) * s, y1 + (y2 - y1) * s])


def _dist_to_segments(points: np.ndarray, segs: list[Axis]) -> np.ndarray:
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
    """(precisão, cobertura): fração dos pontos de um conjunto a até `tol` px do outro."""
    if not detected:
        return 0.0, 0.0
    det = np.vstack([_samples(a) for a in detected])
    gt = np.vstack([_samples(a) for a in truth])
    precision = float(np.mean(_dist_to_segments(det, truth) <= tol))
    recall = float(np.mean(_dist_to_segments(gt, detected) <= tol))
    return precision, recall
