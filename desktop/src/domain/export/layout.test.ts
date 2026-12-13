import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { wallDrawn } from '../commands/commands';
import { createEmptyDocument, createLayer } from '../model/document';
import { DEFAULT_EXPORT_OPTIONS, exportArea, exportFileName, exportLayout } from './layout';

function oneWall() {
  return produce(
    createEmptyDocument(),
    wallDrawn({
      layer: createLayer('Paredes'),
      from: { kind: 'point', point: { x: 0, y: 0 } },
      to: { kind: 'point', point: { x: 10_000, y: 0 } },
      thicknessMm: 200,
    }).command.run,
  );
}

describe('exportação: área e tamanho', () => {
  it('área = elementos visíveis + margem (5% ou 0,5 m); vazio ou oculto → null', () => {
    const doc = oneWall();
    // Parede de 10 m × 20 cm (pontas retas: −100…10100); margem 5% de 10,2 m = 510.
    expect(exportArea(doc, DEFAULT_EXPORT_OPTIONS)).toEqual({
      x: -610,
      y: -610,
      width: 11_220,
      height: 1220,
    });
    expect(exportArea(createEmptyDocument(), DEFAULT_EXPORT_OPTIONS)).toBeNull();
    const hidden = produce(doc, (d) => {
      for (const l of d.layers) l.visible = false;
    });
    expect(exportArea(hidden, DEFAULT_EXPORT_OPTIONS)).toBeNull();
  });

  it('lado maior no tamanho escolhido; textos ampliados junto (pixelRatio)', () => {
    const layout = exportLayout({ x: 0, y: 0, width: 10_000, height: 5000 }, 'large');
    expect(layout).toMatchObject({ widthPx: 4000, heightPx: 2000, baseWidth: 1200 });
    expect(exportLayout({ x: 0, y: 0, width: 5000, height: 10_000 }, 'xlarge').heightPx).toBe(8000);
    expect(exportLayout({ x: 0, y: 0, width: 1000, height: 1000 }, 360).widthPx).toBe(360);
  });

  it('nome do arquivo a partir do projeto', () => {
    expect(exportFileName('Casa: térreo/fundos', 'png')).toBe('Casa térreofundos.png');
    expect(exportFileName('  ', 'jpeg')).toBe('planta.jpg');
  });
});
