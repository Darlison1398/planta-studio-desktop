import time

import numpy as np
import pytest

from planta_vision.walls import DetectParams, detect_walls
from tests.synth import make_plan, score

SEEDS = range(8)


def axes(detection):
    return [(s.x1, s.y1, s.x2, s.y2) for s in detection.segments]


@pytest.mark.parametrize("seed", SEEDS)
def test_plantas_com_ruido_precisao_e_cobertura(seed: int) -> None:
    plan = make_plan(seed)
    det = detect_walls(plan.image)
    precision, recall = score(axes(det), plan.axes, tol=plan.thickness / 2 + 3)
    assert precision >= 0.9, f"precisão {precision:.2f}"
    assert recall >= 0.9, f"cobertura {recall:.2f}"
    assert abs(det.wall_thickness_px - plan.thickness) / plan.thickness <= 0.25
    thick = np.median([s.thickness for s in det.segments])
    assert abs(thick - plan.thickness) / plan.thickness <= 0.25


def test_poucos_segmentos_paredes_unidas_atraves_das_portas() -> None:
    plan = make_plan(3, noise=False)
    det = detect_walls(plan.image)
    # 6 eixos desenhados; sem portas quebrando, deve sair perto disso.
    assert 6 <= len(det.segments) <= 8, [(round(s.x1), round(s.y1), round(s.x2), round(s.y2)) for s in det.segments]
    apart = detect_walls(plan.image, DetectParams(join_gaps=False))
    assert len(apart.segments) >= len(det.segments) + 3


def test_cantos_e_t_nos_eixos() -> None:
    plan = make_plan(5, noise=False)
    det = detect_walls(plan.image)
    ends = np.array([[s.x1, s.y1] for s in det.segments] + [[s.x2, s.y2] for s in det.segments])
    x0, y0, x1, _ = plan.axes[0]
    for corner in [(x0, y0), (x1, y0)]:
        d = np.min(np.hypot(*(ends - np.array(corner)).T))
        assert d <= 3, f"canto {corner} a {d:.1f} px"


def test_diagonal_opcional() -> None:
    plan = make_plan(2, noise=False, diagonal=True)
    ortho = detect_walls(plan.image)
    _, r0 = score(axes(ortho), plan.diagonals, tol=plan.thickness / 2 + 3)
    full = detect_walls(plan.image, DetectParams(orthogonal_only=False))
    _, r1 = score(axes(full), plan.diagonals, tol=plan.thickness / 2 + 3)
    assert r0 < 0.3 and r1 >= 0.8, (r0, r1)


def test_imagem_vazia_e_grande() -> None:
    assert detect_walls(np.full((300, 300), 255, np.uint8)).segments == []
    big = make_plan(1, size=5000, noise=False)
    started = time.perf_counter()
    det = detect_walls(big.image)
    assert time.perf_counter() - started < 6
    precision, recall = score(axes(det), big.axes, tol=big.thickness / 2 + 6)
    assert precision >= 0.85 and recall >= 0.85


def _two_collinear(gap: float, window: bool) -> tuple[np.ndarray, float]:
    import cv2

    t = 16
    img = np.full((600, 1600), 255, np.uint8)
    cv2.rectangle(img, (100, 292), (700, 308), 0, -1)
    cv2.rectangle(img, (int(700 + gap), 292), (1500, 308), 0, -1)
    if window:
        for y in (296, 304):
            cv2.line(img, (700, y), (int(700 + gap), y), 0, 1)
    return img, t


def test_janela_une_vao_vazio_largo_nao() -> None:
    img, t = _two_collinear(gap=12 * 16, window=True)
    assert len(detect_walls(img).segments) == 1
    img, t = _two_collinear(gap=12 * 16, window=False)
    assert len(detect_walls(img).segments) == 2
    img, t = _two_collinear(gap=5 * 16, window=False)  # porta
    assert len(detect_walls(img).segments) == 1
