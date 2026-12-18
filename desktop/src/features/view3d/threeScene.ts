import {
  Box3,
  type BufferGeometry,
  Color,
  DoubleSide,
  EdgesGeometry,
  ExtrudeGeometry,
  GridHelper,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  Vector2,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import type { RoomColor } from '@/domain/model/elements';
import type { Point } from '@/domain/model/primitives';
import type { Bounds3D, Scene3D, SceneMaterial } from '@/domain/scene3d/scene';
import { BACKDROPS, view3dTheme, type Backdrop } from './theme';

export { view3dTheme };

/*
 * Tradução da cena do domínio (mm, planta com y para baixo) para o three.js (metros, Y para
 * cima). Mapa: x → X, y → Z, altura → Y. Visto de cima com a câmera "em pé" para −Z, a planta
 * aparece como no 2D, sem espelhar.
 */

const MM = 1 / 1000;

/** Materiais compartilhados por todas as reconstruções da cena (descartados só no fim). */
export interface SceneMaterials {
  byKind: Record<SceneMaterial, MeshStandardMaterial>;
  /** Material do tipo `kind` com a cor escolhida pelo usuário (criado na primeira vez e guardado). */
  colored: (kind: SceneMaterial, hex: string) => MeshStandardMaterial;
  ground: MeshStandardMaterial;
  ceiling: MeshStandardMaterial;
  edge: LineBasicMaterial;
  floor: Record<RoomColor, MeshStandardMaterial>;
  dispose: () => void;
}

export function createMaterials(): SceneMaterials {
  const byKind = Object.fromEntries(
    Object.entries(view3dTheme.material).map(([key, color]) => [
      key,
      key === 'glass'
        ? new MeshStandardMaterial({
            color,
            roughness: 0.1,
            transparent: true,
            opacity: view3dTheme.glassOpacity,
            depthWrite: false,
            side: DoubleSide,
          })
        : new MeshStandardMaterial({
            color,
            roughness: key === 'metal' ? 0.5 : key === 'water' ? 0.2 : 0.9,
          }),
    ]),
  ) as Record<SceneMaterial, MeshStandardMaterial>;
  const ground = new MeshStandardMaterial({ color: BACKDROPS.dark.ground, roughness: 1 });
  // As luzes vêm de cima: o teto visto de baixo ficaria escuro; um brilho próprio o clareia.
  const ceiling = new MeshStandardMaterial({
    color: view3dTheme.ceiling,
    emissive: view3dTheme.ceilingGlow,
    roughness: 1,
    side: DoubleSide,
  });
  const edge = new LineBasicMaterial({ color: view3dTheme.wallEdge });
  const floor = Object.fromEntries(
    Object.entries(view3dTheme.floor).map(([key, color]) => [
      key,
      new MeshStandardMaterial({ color, roughness: 1, side: DoubleSide }),
    ]),
  ) as Record<RoomColor, MeshStandardMaterial>;
  const all: Material[] = [
    ...Object.values(byKind),
    ground,
    ceiling,
    edge,
    ...Object.values(floor),
  ];
  const cache = new Map<string, MeshStandardMaterial>();
  const colored = (kind: SceneMaterial, hex: string) => {
    const key = `${kind}:${hex}`;
    let material = cache.get(key);
    if (!material) {
      material = byKind[kind].clone();
      material.color.set(hex);
      cache.set(key, material);
      all.push(material);
    }
    return material;
  };
  return {
    byKind,
    colored,
    ground,
    ceiling,
    edge,
    floor,
    dispose: () => {
      for (const m of all) m.dispose();
    },
  };
}

/** Contorno da planta como `Shape` no plano XY, com y invertido (ver `toWorld`). */
function shapeOf(polygon: readonly Point[]): Shape {
  return new Shape(polygon.map((p) => new Vector2(p.x * MM, -p.y * MM)));
}

/**
 * Leva a geometria do plano XY (extrudada em +Z) para o mundo: girar −90° em X manda
 * (x, −y, d) → (x, d, y), ou seja, a extrusão vira altura e o y da planta vira Z.
 */
function toWorld(geometry: BufferGeometry, bottomM: number): BufferGeometry {
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, bottomM, 0);
  return geometry;
}

/** Grupo com paredes, aberturas, móveis, pisos, chão e grade. Descarte com `disposeGroup` (as geometrias são dele). */
export function buildGroup(scene: Scene3D, materials: SceneMaterials): Group {
  const group = new Group();
  group.name = 'planta';

  for (const prism of scene.prisms) {
    const height = (prism.topMm - prism.bottomMm) * MM;
    if (height <= 0 || prism.polygon.length < 3) continue;
    const geometry = toWorld(
      new ExtrudeGeometry(shapeOf(prism.polygon), { depth: height, bevelEnabled: false }),
      prism.bottomMm * MM,
    );
    const material = prism.color
      ? materials.colored(prism.material, prism.color)
      : materials.byKind[prism.material];
    const mesh = new Mesh(geometry, material);
    mesh.name = `${prism.part}:${prism.sourceId}`;
    group.add(mesh);
    // O vidro fica sem arestas (só a transparência); a tinta também (as da parede já bastam).
    if (prism.material === 'glass' || prism.part === 'paint') continue;
    const edges = new LineSegments(new EdgesGeometry(geometry, 25), materials.edge);
    edges.name = `edges:${prism.sourceId}`;
    group.add(edges);
  }

  for (const floor of scene.floors) {
    // Um milímetro acima do chão, para não brigar com a grade.
    const geometry = toWorld(new ShapeGeometry(shapeOf(floor.polygon)), 0.001);
    const mesh = new Mesh(geometry, materials.floor[floor.color]);
    mesh.name = `floor:${floor.roomId}`;
    group.add(mesh);
    // Teto: escondido na órbita (taparia a vista de cima); o visualizador mostra na caminhada.
    const ceiling = new Mesh(
      toWorld(new ShapeGeometry(shapeOf(floor.polygon)), floor.ceilingMm * MM),
      materials.ceiling,
    );
    ceiling.name = `ceiling:${floor.roomId}`;
    ceiling.visible = false;
    group.add(ceiling);
  }

  if (scene.bounds) {
    const size = groundSize(scene.bounds);
    const center = new Vector3(
      ((scene.bounds.minX + scene.bounds.maxX) / 2) * MM,
      0,
      ((scene.bounds.minY + scene.bounds.maxY) / 2) * MM,
    );
    // Chão liso sob tudo (aparece nas soleiras das portas e fora dos ambientes), grade por cima.
    // Separados por milímetros para a profundidade não "brigar" a vários metros da câmera.
    const ground = new Mesh(new PlaneGeometry(size, size).rotateX(-Math.PI / 2), materials.ground);
    ground.name = 'chão';
    ground.position.copy(center).setY(-0.01);
    group.add(ground);
    const grid = gridOf(size, 'dark');
    grid.position.copy(center).setY(-0.005);
    group.add(grid);
  }
  return group;
}

/**
 * Aplica o fundo: cor do chão (material compartilhado) e grade refeita nas cores dele. O fundo
 * da cena (`scene.background`) fica com quem chama.
 */
export function applyBackdrop(
  group: Object3D | null,
  materials: SceneMaterials,
  backdrop: Backdrop,
): void {
  materials.ground.color.set(BACKDROPS[backdrop].ground);
  const old = group?.getObjectByName('grade');
  if (!group || !(old instanceof GridHelper)) return;
  const grid = gridOf(old.userData.size as number, backdrop);
  grid.position.copy(old.position);
  group.remove(old);
  (old.material as Material).dispose();
  old.geometry.dispose();
  group.add(grid);
}

/** Lado do chão (m): a maior medida da planta com folga de 2 m em volta. */
function groundSize(b: Bounds3D): number {
  return Math.ceil(Math.max(b.maxX - b.minX, b.maxY - b.minY) * MM) + 4;
}

/** Grade de 1 m. */
function gridOf(size: number, backdrop: Backdrop): GridHelper {
  const colors = BACKDROPS[backdrop];
  const grid = new GridHelper(size, size, new Color(colors.gridMajor), new Color(colors.gridMinor));
  grid.name = 'grade';
  grid.userData.size = size;
  return grid;
}

/** Libera as geometrias do grupo (os materiais são compartilhados e ficam). */
export function disposeGroup(group: Object3D): void {
  group.traverse((obj) => {
    if (obj instanceof Mesh || obj instanceof LineSegments) {
      (obj.geometry as BufferGeometry).dispose();
    }
    if (obj instanceof GridHelper) {
      (obj.material as Material).dispose();
    }
  });
}

/** Caixa da cena no mundo (metros). */
export function worldBox(b: Bounds3D): Box3 {
  return new Box3(
    new Vector3(b.minX * MM, 0, b.minY * MM),
    new Vector3(b.maxX * MM, b.maxZ * MM, b.maxY * MM),
  );
}

/**
 * Posição da câmera para enquadrar a caixa: olhando o centro, bem de cima e de frente-direita
 * (a "frente" é o lado de baixo da planta), a uma distância em que a esfera da caixa cabe.
 */
export function framingFor(
  box: Box3,
  fovDeg: number,
  aspect: number,
): { position: Vector3; target: Vector3 } {
  const target = box.getCenter(new Vector3());
  const radius = Math.max(box.getSize(new Vector3()).length() / 2, 0.5);
  const halfFov = ((fovDeg / 2) * Math.PI) / 180;
  // Na janela estreita, o que limita é o campo horizontal.
  const limiting = aspect < 1 ? Math.atan(Math.tan(halfFov) * aspect) : halfFov;
  const distance = (radius / Math.sin(limiting)) * 1.05;
  // Uns 55° acima do chão: dá para ver dentro dos cômodos por cima das paredes.
  const direction = new Vector3(0.6, 1.65, 1).normalize();
  return { position: target.clone().addScaledVector(direction, distance), target };
}
