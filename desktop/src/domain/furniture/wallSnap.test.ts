import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { wallDrawn } from '../commands/commands';
import { createEmptyDocument, createLayer, type ProjectDocument } from '../model/document';
import { wallLayerId, type WallEndpoint } from '../walls/operations';
import { snapFurnitureToWall } from './wallSnap';

const pt = (x: number, y: number): WallEndpoint => ({ kind: 'point', point: { x, y } });

/** Cômodo 4 × 3 m (eixos), paredes de 10 cm: faces internas em x 50…3950, y 50…2950. */
function roomDoc(): ProjectDocument {
  let doc = createEmptyDocument();
  const corners = [pt(0, 0), pt(4000, 0), pt(4000, 3000), pt(0, 3000)];
  for (let i = 0; i < 4; i++) {
    const layer = wallLayerId(doc) ?? createLayer('Paredes');
    const from = corners[i] ?? pt(0, 0);
    const to = corners[(i + 1) % 4] ?? pt(0, 0);
    doc = produce(doc, wallDrawn({ layer, from, to, thicknessMm: 100 }).command.run);
  }
  return doc;
}

const sofa = { widthMm: 2000, depthMm: 800 };

describe('encostar móvel na parede', () => {
  it('costas na face mais próxima, de frente para o cômodo, nas quatro paredes', () => {
    const doc = roomDoc();
    expect(snapFurnitureToWall(doc, sofa, { x: 2000, y: 500 }, 200)).toEqual({
      center: { x: 2000, y: 450 },
      rotationDeg: 0,
    });
    expect(snapFurnitureToWall(doc, sofa, { x: 2000, y: 2500 }, 200)).toEqual({
      center: { x: 2000, y: 2550 },
      rotationDeg: 180,
    });
    expect(snapFurnitureToWall(doc, sofa, { x: 3500, y: 1500 }, 200)).toEqual({
      center: { x: 3550, y: 1500 },
      rotationDeg: 90,
    });
    expect(snapFurnitureToWall(doc, sofa, { x: 450, y: 1500 }, 200)).toEqual({
      center: { x: 450, y: 1500 },
      rotationDeg: 270,
    });
  });

  it('longe das paredes não encosta', () => {
    expect(snapFurnitureToWall(roomDoc(), sofa, { x: 2000, y: 1500 }, 200)).toBeNull();
  });

  it('perto do canto encosta também na parede perpendicular', () => {
    expect(snapFurnitureToWall(roomDoc(), sofa, { x: 1150, y: 500 }, 200)).toEqual({
      center: { x: 1050, y: 450 },
      rotationDeg: 0,
    });
    // Do lado de fora da casa: costas na face externa, virado para fora.
    expect(snapFurnitureToWall(roomDoc(), sofa, { x: 2000, y: -500 }, 200)).toEqual({
      center: { x: 2000, y: -450 },
      rotationDeg: 180,
    });
  });
});
