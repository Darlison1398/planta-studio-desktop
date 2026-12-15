import { Box3, Mesh, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Scene3D } from '@/domain/scene3d/scene';
import { buildGroup, createMaterials, disposeGroup, framingFor, worldBox } from './threeScene';

/** Parede de (0,0) a (4000,0), 100 mm de espessura, 2,70 m; piso 4 × 3 m abaixo dela (y > 0). */
const scene: Scene3D = {
  prisms: [
    {
      sourceId: 'w',
      part: 'wall',
      material: 'wall',
      polygon: [
        { x: 0, y: -50 },
        { x: 4000, y: -50 },
        { x: 4000, y: 50 },
        { x: 0, y: 50 },
      ],
      bottomMm: 0,
      topMm: 2700,
    },
    {
      sourceId: 'w',
      part: 'lintel',
      material: 'wall',
      polygon: [
        { x: 1000, y: -50 },
        { x: 1800, y: -50 },
        { x: 1800, y: 50 },
        { x: 1000, y: 50 },
      ],
      bottomMm: 2100,
      topMm: 2700,
    },
  ],
  floors: [
    {
      roomId: 'r',
      color: 'sand',
      ceilingMm: 2700,
      polygon: [
        { x: 0, y: 0 },
        { x: 4000, y: 0 },
        { x: 4000, y: 3000 },
        { x: 0, y: 3000 },
      ],
    },
  ],
  bounds: { minX: 0, minY: -50, maxX: 4000, maxY: 3000, maxZ: 2700 },
};

function boxOf(name: string) {
  const materials = createMaterials();
  const group = buildGroup(scene, materials);
  const mesh = group.getObjectByName(name);
  if (!(mesh instanceof Mesh)) throw new Error(`sem ${name}`);
  const box = new Box3().setFromObject(mesh);
  disposeGroup(group);
  materials.dispose();
  return box;
}

const expectBox = (box: Box3, min: [number, number, number], max: [number, number, number]) => {
  min.forEach((v, i) => {
    expect(box.min.getComponent(i)).toBeCloseTo(v, 6);
  });
  max.forEach((v, i) => {
    expect(box.max.getComponent(i)).toBeCloseTo(v, 6);
  });
};

describe('cena no three.js', () => {
  it('parede: x → X, altura → Y, y da planta → Z, em metros', () => {
    expectBox(boxOf('wall:w'), [0, 0, -0.05], [4, 2.7, 0.05]);
  });

  it('verga começa no topo do vão', () => {
    expectBox(boxOf('lintel:w'), [1, 2.1, -0.05], [1.8, 2.7, 0.05]);
  });

  it('piso no chão, do mesmo lado da planta (y positivo → Z positivo), sem espelhar', () => {
    expectBox(boxOf('floor:r'), [0, 0.001, 0], [4, 0.001, 3]);
  });

  it('cria malha e arestas para cada prisma, piso, chão e grade', () => {
    const materials = createMaterials();
    const group = buildGroup(scene, materials);
    const names = group.children.map((c) => c.name);
    expect(names).toEqual([
      'wall:w',
      'edges:w',
      'lintel:w',
      'edges:w',
      'floor:r',
      'ceiling:r',
      'chão',
      'grade',
    ]);
    disposeGroup(group);
    materials.dispose();
  });

  it('enquadramento: a caixa inteira cabe no campo de visão', () => {
    const box = worldBox(scene.bounds ?? raise());
    for (const aspect of [0.5, 1, 2]) {
      const { position, target } = framingFor(box, 45, aspect);
      const camera = new PerspectiveCamera(45, aspect, 0.05, 500);
      camera.position.copy(position);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      for (const x of [box.min.x, box.max.x])
        for (const y of [box.min.y, box.max.y])
          for (const z of [box.min.z, box.max.z]) {
            const ndc = new Vector3(x, y, z).project(camera);
            expect(Math.abs(ndc.x)).toBeLessThanOrEqual(1);
            expect(Math.abs(ndc.y)).toBeLessThanOrEqual(1);
          }
    }
  });
});

function raise(): never {
  throw new Error('sem caixa');
}
