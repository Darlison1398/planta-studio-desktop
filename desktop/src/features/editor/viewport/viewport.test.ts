import { describe, expect, it } from 'vitest';
import {
  BASE_SCALE,
  MAX_SCALE,
  MIN_SCALE,
  centeredViewport,
  documentToScreen,
  fitViewport,
  panBy,
  screenToDocument,
  wheelZoomFactor,
  zoomAt,
  zoomPercent,
  type Viewport,
} from './viewport';

const vp: Viewport = { scale: 0.1, x: 400, y: 300 };

describe('conversão documento ↔ tela', () => {
  it('em 100%, 1 m do documento ocupa 100 px', () => {
    expect(documentToScreen({ x: 1000, y: 0 }, vp)).toEqual({ x: 500, y: 300 });
    expect(screenToDocument({ x: 500, y: 300 }, vp)).toEqual({ x: 1000, y: 0 });
  });

  it('as duas conversões são inversas', () => {
    const vp2: Viewport = { scale: 0.37, x: -120.5, y: 88 };
    const doc = { x: 3456.7, y: -1200 };
    const back = screenToDocument(documentToScreen(doc, vp2), vp2);
    expect(back.x).toBeCloseTo(doc.x, 6);
    expect(back.y).toBeCloseTo(doc.y, 6);
  });
});

describe('zoomAt', () => {
  it('mantém fixo o ponto do documento sob o cursor', () => {
    const cursor = { x: 640, y: 210 };
    const before = screenToDocument(cursor, vp);
    const zoomed = zoomAt(vp, cursor, 2.5);
    const after = screenToDocument(cursor, zoomed);
    expect(zoomed.scale).toBeCloseTo(0.25);
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
  });

  it('respeita os limites de zoom', () => {
    expect(zoomAt(vp, { x: 0, y: 0 }, 1e6).scale).toBe(MAX_SCALE);
    expect(zoomAt(vp, { x: 0, y: 0 }, 1e-6).scale).toBe(MIN_SCALE);
  });

  it('não altera as dimensões reais: só a transformação muda', () => {
    const zoomed = zoomAt(vp, { x: 10, y: 10 }, 3);
    const a = screenToDocument(documentToScreen({ x: 0, y: 0 }, zoomed), zoomed);
    const b = screenToDocument(documentToScreen({ x: 3000, y: 0 }, zoomed), zoomed);
    expect(b.x - a.x).toBeCloseTo(3000, 6);
  });
});

describe('outras operações', () => {
  it('panBy desloca sem mudar o zoom', () => {
    expect(panBy(vp, 15, -5)).toEqual({ scale: 0.1, x: 415, y: 295 });
  });

  it('centeredViewport põe a origem no centro, em 100%', () => {
    expect(centeredViewport({ width: 800, height: 600 })).toEqual({
      scale: BASE_SCALE,
      x: 400,
      y: 300,
    });
  });

  it('zoomPercent', () => {
    expect(zoomPercent(vp)).toBe(100);
    expect(zoomPercent({ ...vp, scale: 0.025 })).toBe(25);
  });
});

describe('wheelZoomFactor', () => {
  it('rolar para cima aproxima e para baixo afasta', () => {
    expect(wheelZoomFactor(-100, 0)).toBeGreaterThan(1);
    expect(wheelZoomFactor(100, 0)).toBeLessThan(1);
  });

  it('ida e volta retorna ao zoom original', () => {
    expect(wheelZoomFactor(-100, 0) * wheelZoomFactor(100, 0)).toBeCloseTo(1, 10);
  });

  it('converte linhas em pixels e limita saltos grandes', () => {
    expect(wheelZoomFactor(3, 1)).toBeCloseTo(wheelZoomFactor(48, 0), 10);
    expect(wheelZoomFactor(10_000, 0)).toBe(wheelZoomFactor(200, 0));
  });
});

describe('fitViewport', () => {
  it('enquadra o retângulo inteiro, centralizado, com margem', () => {
    const size = { width: 1000, height: 600 };
    const rect = { x: -7500, y: -5000, width: 15_000, height: 10_000 };
    const vp = fitViewport(size, rect, 50);
    // A altura limita: (600 - 100) / 10 000 = 0,05 px/mm
    expect(vp.scale).toBeCloseTo(0.05);
    const topLeft = documentToScreen({ x: rect.x, y: rect.y }, vp);
    const bottomRight = documentToScreen({ x: rect.x + rect.width, y: rect.y + rect.height }, vp);
    expect(topLeft.y).toBeCloseTo(50);
    expect(bottomRight.y).toBeCloseTo(550);
    expect((topLeft.x + bottomRight.x) / 2).toBeCloseTo(500);
  });
});
