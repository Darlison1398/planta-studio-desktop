"""Detecção de paredes em plantas (docs/vision.md, tarefa 5.2). OpenCV clássico, só CPU.

1. Tons de cinza (reduz se o lado maior passar de MAX_SIDE) e binarização (Otsu, ajustada pela
   sensibilidade): tinta = 1.
2. Espessura das paredes: 2 × distância à borda nos pontos de crista da tinta; as paredes são os
   traços mais grossos (percentil alto).
3. Abertura com um disco de ~metade da espessura: some o que é mais fino (texto, cotas, móveis).
4. Aberturas com barras longas horizontais/verticais separam as paredes ortogonais; cada componente
   vira um segmento no eixo, com espessura = área / comprimento. Opcional: diagonais pelo retângulo
   mínimo do que sobrou.
5. Pontas: se caem dentro de uma barra perpendicular, vão para o eixo dela (onde fica o nó da
   junção); senão ficam na borda (ex.: vão de porta).
6. Une segmentos colineares (através de vãos de porta e de janela, se `join_gaps`) e descarta os
   curtos.

Coordenadas de saída em pixels da imagem original.
"""

from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np

MAX_SIDE = 4000
MAX_SEGMENTS = 2000


@dataclass(frozen=True)
class DetectParams:
    sensitivity: float = 0.5  # 0…1: maior pega traços mais claros
    orthogonal_only: bool = True
    join_gaps: bool = True
    # Faixa de espessura das paredes em px (o app calcula pela escala calibrada). Sem ela, a
    # espessura é estimada pelos traços mais grossos (bom para plantas técnicas de traço preto).
    min_thickness_px: float | None = None
    max_thickness_px: float | None = None
    # Região analisada (x, y, largura, altura) em px; None: a imagem toda.
    roi: tuple[int, int, int, int] | None = None


@dataclass
class Segment:
    x1: float
    y1: float
    x2: float
    y2: float
    thickness: float

    @property
    def length(self) -> float:
        return float(np.hypot(self.x2 - self.x1, self.y2 - self.y1))


@dataclass
class Detection:
    segments: list[Segment]
    wall_thickness_px: float
    width: int
    height: int


@dataclass
class _Bar:
    """Barra ortogonal: `a0…a1` ao longo do eixo, centro `c` no outro eixo, espessura `t`."""

    horizontal: bool
    a0: float
    a1: float
    c: float
    t: float


def _odd(n: float) -> int:
    k = max(3, int(round(n)))
    return k if k % 2 else k + 1


def binarize(gray: np.ndarray, sensitivity: float) -> np.ndarray:
    blur = cv2.GaussianBlur(gray, (3, 3), 0)
    otsu, _ = cv2.threshold(blur, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    t = float(np.clip(otsu * (0.75 + 0.5 * sensitivity), 1, 254))
    return np.where(blur < t, 255, 0).astype(np.uint8)


def estimate_wall_thickness(ink: np.ndarray) -> float:
    """Espessura (px) dos traços mais grossos: 2 × distância nos pontos de crista."""
    dist = cv2.distanceTransform(ink, cv2.DIST_L2, 5)
    ridge = (dist >= cv2.dilate(dist, np.ones((3, 3), np.uint8))) & (dist >= 1.5)
    samples = 2 * dist[ridge]
    if samples.size < 20:
        return 0.0
    return float(np.percentile(samples, 95))


def binarize_darkest(gray: np.ndarray, sensitivity: float) -> np.ndarray:
    """Só o tom mais escuro: Otsu de novo entre os pixels escuros. Em plantas "humanizadas" as
    paredes são o preenchimento mais escuro, e móveis, pisos e sombras ficam num cinza médio."""
    blur = cv2.GaussianBlur(gray, (3, 3), 0)
    otsu, _ = cv2.threshold(blur, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    dark = blur[blur < otsu]
    if dark.size < 100:
        return binarize(gray, sensitivity)
    otsu2, _ = cv2.threshold(dark.reshape(-1, 1), 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    t = float(np.clip(otsu2 * (0.75 + 0.5 * sensitivity) + 1, 1, otsu))
    return np.where(blur < t, 255, 0).astype(np.uint8)


def estimate_in_range(ink: np.ndarray, lo: float, hi: float) -> float:
    """Espessura típica das paredes sabendo a faixa plausível: só cristas dentro dela contam."""
    dist = cv2.distanceTransform(ink, cv2.DIST_L2, 5)
    ridge = (dist >= cv2.dilate(dist, np.ones((3, 3), np.uint8))) & (dist >= 1.0)
    samples = 2 * dist[ridge]
    samples = samples[(samples >= 0.8 * lo) & (samples <= hi)]
    if samples.size < 20:
        return float(np.clip(1.5 * lo, lo, hi))
    return float(np.clip(np.percentile(samples, 75), lo, hi))


def remove_blobs(ink: np.ndarray, max_t: float) -> np.ndarray:
    """Tira manchas mais grossas que qualquer parede (bancadas, tapetes, carros, fotos)."""
    k = _odd(max_t * 1.25)
    disk = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))
    blobs = cv2.morphologyEx(ink, cv2.MORPH_OPEN, disk)
    return cv2.bitwise_and(ink, cv2.bitwise_not(blobs))


def _bars(mask: np.ndarray, horizontal: bool, min_len: float) -> list[_Bar]:
    n, _, stats, centroids = cv2.connectedComponentsWithStats(mask, connectivity=8)
    bars: list[_Bar] = []
    for i in range(1, n):
        x, y, w, h, area = (int(v) for v in stats[i])
        length = w if horizontal else h
        if length < min_len:
            continue
        t = area / length
        if horizontal:
            bars.append(_Bar(True, x, x + w, float(centroids[i][1]), t))
        else:
            bars.append(_Bar(False, y, y + h, float(centroids[i][0]), t))
    return bars


def _side_ink(ink: np.ndarray, b: _Bar) -> tuple[float, float]:
    """Fração de tinta numa faixa logo fora de cada lado da barra (meia espessura de largura)."""
    gap, band = 2, max(2, round(b.t / 2))
    a0, a1 = int(b.a0), int(b.a1)
    lo_edge = int(round(b.c - b.t / 2)) - gap
    hi_edge = int(round(b.c + b.t / 2)) + gap
    out = []
    for c0, c1 in ((lo_edge - band, lo_edge), (hi_edge, hi_edge + band)):
        c0, c1 = max(c0, 0), max(c1, 0)
        region = ink[c0:c1, a0:a1] if b.horizontal else ink[a0:a1, c0:c1]
        out.append(float(region.mean() / 255) if region.size else 0.0)
    return out[0], out[1]


def _snap_ends(bars: list[_Bar]) -> list[_Bar]:
    """Pontas dentro de uma barra perpendicular vão para o eixo dela."""
    out: list[_Bar] = []
    for b in bars:
        others = [o for o in bars if o.horizontal != b.horizontal]
        ends = [b.a0, b.a1]
        for k, end in enumerate(ends):
            best = None
            for o in others:
                # A barra perpendicular cobre esta ponta e cruza a faixa de b.
                near = abs(end - o.c) <= o.t / 2 + 1
                crosses = o.a0 - 1 <= b.c <= o.a1 + 1
                if near and crosses and (best is None or abs(o.c - end) < abs(best - end)):
                    best = o.c
            if best is not None:
                ends[k] = best
        out.append(_Bar(b.horizontal, ends[0], ends[1], b.c, b.t))
    return out


def _bridged(gray: np.ndarray, a: _Bar, b: _Bar) -> bool:
    """O vão entre duas barras colineares é cruzado por traços finos (símbolo de janela)? Olha a
    imagem em cinza: linhas de 1 px ficam claras demais para a binarização depois do desfoque."""
    lo, hi = int(a.a1), int(b.a0)
    c0, c1 = int(round(a.c - a.t / 2)), int(round(a.c + a.t / 2)) + 1
    if hi - lo < 2:
        return True
    band = gray[max(c0, 0) : c1, lo:hi] if a.horizontal else gray[lo:hi, max(c0, 0) : c1].T
    if band.size == 0:
        return False
    background = float(np.median(gray))
    marked = band.min(axis=0) < background - 60
    return float(np.mean(marked)) >= 0.85


def _merge(bars: list[_Bar], door_gap: float, window_gap: float, gray: np.ndarray) -> list[_Bar]:
    """Une barras colineares (mesmo eixo, centros próximos): vão vazio até `door_gap` (porta);
    vão cruzado por traços finos até `window_gap` (janela)."""
    merged: list[_Bar] = []
    for horizontal in (True, False):
        group = sorted((b for b in bars if b.horizontal == horizontal), key=lambda b: (b.c, b.a0))
        lines: list[list[_Bar]] = []
        for b in group:
            for line in lines:
                ref = line[0]
                if abs(ref.c - b.c) <= max(ref.t, b.t) / 2 and 0.6 <= b.t / ref.t <= 1.6:
                    line.append(b)
                    break
            else:
                lines.append([b])
        for line in lines:
            line.sort(key=lambda b: b.a0)
            cur = line[0]
            for b in line[1:]:
                gap = b.a0 - cur.a1
                if gap <= door_gap or (gap <= window_gap and _bridged(gray, cur, b)):
                    la, lb = cur.a1 - cur.a0, b.a1 - b.a0
                    w = la + lb or 1
                    cur = _Bar(
                        horizontal,
                        min(cur.a0, b.a0),
                        max(cur.a1, b.a1),
                        (cur.c * la + b.c * lb) / w,
                        (cur.t * la + b.t * lb) / w,
                    )
                else:
                    merged.append(cur)
                    cur = b
            merged.append(cur)
    return merged


def _diagonals(thick: np.ndarray, ortho: np.ndarray, wall_t: float, min_len: float) -> list[Segment]:
    rest = cv2.bitwise_and(thick, cv2.bitwise_not(cv2.dilate(ortho, np.ones((5, 5), np.uint8))))
    n, labels, stats, _ = cv2.connectedComponentsWithStats(rest, connectivity=8)
    out: list[Segment] = []
    for i in range(1, n):
        if stats[i][4] < wall_t * min_len * 0.5:
            continue
        pts = np.column_stack(np.nonzero(labels == i))[:, ::-1].astype(np.float32)
        (cx, cy), (w, h), angle = cv2.minAreaRect(pts)
        long, short = max(w, h), min(w, h)
        if long < min_len or long < 3 * short:
            continue
        rad = np.deg2rad(angle if w >= h else angle + 90)
        dx, dy = np.cos(rad) * long / 2, np.sin(rad) * long / 2
        out.append(Segment(cx - dx, cy - dy, cx + dx, cy + dy, float(stats[i][4] / long)))
    return out


def detect_walls(gray: np.ndarray, params: DetectParams = DetectParams()) -> Detection:
    if gray.ndim != 2:
        raise ValueError("esperava imagem em tons de cinza")
    height, width = gray.shape
    scale = min(1.0, MAX_SIDE / max(height, width))
    if scale < 1:
        gray = cv2.resize(gray, (round(width * scale), round(height * scale)), interpolation=cv2.INTER_AREA)

    ox = oy = 0
    if params.roi:
        x, y, w, h = (round(v * scale) for v in params.roi)
        x, y = max(0, x), max(0, y)
        w, h = min(w, gray.shape[1] - x), min(h, gray.shape[0] - y)
        if w < 8 or h < 8:
            return Detection([], 0.0, width, height)
        gray = gray[y : y + h, x : x + w]
        ox, oy = x, y

    lo = params.min_thickness_px * scale if params.min_thickness_px else None
    hi = params.max_thickness_px * scale if params.max_thickness_px else None
    ink = binarize_darkest(gray, params.sensitivity) if lo and hi else binarize(gray, params.sensitivity)
    ink_raw = ink
    if lo and hi:
        ink = remove_blobs(ink, hi)
        wall_t = estimate_in_range(ink, lo, hi)
        min_t = max(2.0, 0.8 * lo)
    else:
        wall_t = estimate_wall_thickness(ink)
        if lo:
            wall_t = max(wall_t, lo)
            min_t = lo
        else:
            min_t = max(3.0, 0.45 * wall_t)
    if wall_t < 3:
        return Detection([], 0.0, width, height)

    k = _odd(min_t)
    # Disco (não quadrado): cabe numa parede de qualquer ângulo com a mesma largura.
    thick = cv2.morphologyEx(ink, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    long_k = max(int(round(2.5 * wall_t)), k + 2)
    horiz = cv2.morphologyEx(thick, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (long_k, 1)))
    vert = cv2.morphologyEx(thick, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, long_k)))

    min_len = 1.5 * wall_t
    bars = _bars(horiz, True, min_len) + _bars(vert, False, min_len)
    bars = [b for b in bars if b.t >= 0.5 * min_t and (not hi or b.t <= 1.3 * hi)]
    if lo and hi:
        # Textura (granito, hachura): a "barra" tem tinta dos dois lados; parede tem piso de um lado.
        bars = [b for b in bars if min(_side_ink(ink_raw, b)) < 0.5]
    bars = _snap_ends(bars)
    if params.join_gaps:
        bars = _merge(bars, 7 * wall_t, 20 * wall_t, gray)
    else:
        bars = _merge(bars, 1.5 * wall_t, 1.5 * wall_t, gray)

    segments = [
        Segment(b.a0, b.c, b.a1, b.c, b.t) if b.horizontal else Segment(b.c, b.a0, b.c, b.a1, b.t)
        for b in bars
        if b.a1 - b.a0 >= min_len
    ]
    if not params.orthogonal_only:
        segments += _diagonals(thick, cv2.bitwise_or(horiz, vert), wall_t, 3 * wall_t)

    inv = 1 / scale
    segments = [
        Segment((s.x1 + ox) * inv, (s.y1 + oy) * inv, (s.x2 + ox) * inv, (s.y2 + oy) * inv, s.thickness * inv)
        for s in segments
    ]
    segments.sort(key=lambda s: -s.length)
    return Detection(segments[:MAX_SEGMENTS], wall_t * inv, width, height)
