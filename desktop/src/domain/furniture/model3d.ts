/*
 * Volumes 3D dos móveis do catálogo (docs/3d.md). Como os símbolos 2D (catalog.ts): caixa
 * normalizada com x de 0 a 1 na largura e y de 0 a 1 na profundidade (costas em y = 0); `z0`/`z1`
 * são frações da altura do móvel (`tallMm`) e podem passar de 1 (ex.: a TV sobre o rack).
 * Formas simples e originais: blocos retos ou elípticos, cada um com um material.
 */

/** Materiais da cena 3D (o desenho escolhe a cor de cada um). */
export type SceneMaterial =
  'wall' | 'wood' | 'fabric' | 'cushion' | 'white' | 'metal' | 'dark' | 'glass' | 'door' | 'frame';

export interface Block {
  shape: 'box' | 'round';
  x: number;
  y: number;
  w: number;
  h: number;
  z0: number;
  z1: number;
  material: SceneMaterial;
}

const box = (
  x: number,
  y: number,
  w: number,
  h: number,
  z0: number,
  z1: number,
  material: SceneMaterial,
): Block => ({ shape: 'box', x, y, w, h, z0, z1, material });

/** Elipse pelo centro e raios (como no catálogo 2D). */
const round = (
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  z0: number,
  z1: number,
  material: SceneMaterial,
): Block => ({ shape: 'round', x: cx - rx, y: cy - ry, w: 2 * rx, h: 2 * ry, z0, z1, material });

/** Quatro pernas finas nos cantos do retângulo (x, y, w, h), do chão até `top`. */
function legs(x: number, y: number, w: number, h: number, top: number, size = 0.05): Block[] {
  return [
    box(x, y, size, size, 0, top, 'metal'),
    box(x + w - size, y, size, size, 0, top, 'metal'),
    box(x, y + h - size, size, size, 0, top, 'metal'),
    box(x + w - size, y + h - size, size, size, 0, top, 'metal'),
  ];
}

function sofa(seats: number): Block[] {
  const arm = 0.09;
  const inner = 1 - 2 * arm;
  return [
    box(0, 0, 1, 0.3, 0, 1, 'fabric'), // encosto
    box(arm, 0.3, inner, 0.7, 0, 0.42, 'fabric'), // base do assento
    box(0, 0.08, arm, 0.92, 0, 0.68, 'fabric'), // braços
    box(1 - arm, 0.08, arm, 0.92, 0, 0.68, 'fabric'),
    ...Array.from({ length: seats }, (_, i) =>
      box(
        arm + (inner / seats) * i + 0.01,
        0.32,
        inner / seats - 0.02,
        0.66,
        0.42,
        0.52,
        'cushion',
      ),
    ),
  ];
}

function bed(pillows: number): Block[] {
  const gap = 0.06;
  const w = (1 - gap * (pillows + 1)) / pillows;
  return [
    box(0, 0, 1, 0.04, 0, 2, 'wood'), // cabeceira (1 m)
    box(0, 0.04, 1, 0.96, 0, 0.55, 'wood'), // estrado
    box(0.02, 0.05, 0.96, 0.94, 0.55, 1, 'cushion'), // colchão
    ...Array.from({ length: pillows }, (_, i) =>
      box(gap + i * (w + gap), 0.07, w, 0.11, 1, 1.25, 'white'),
    ),
  ];
}

/** Cadeira num retângulo do catálogo; as costas ficam do lado `back` (y menor ou maior). */
function chair(x: number, y: number, w: number, h: number, back: 'low' | 'high'): Block[] {
  // Em frações da altura da mesa (750 mm): assento a 45 cm, encosto até 90 cm.
  const seat = 0.6;
  const backY = back === 'low' ? y : y + h - 0.03;
  return [
    ...legs(x, y, w, h, seat - 0.05, 0.03),
    box(x, y, w, h, seat - 0.05, seat, 'wood'),
    box(x, backY, w, 0.03, seat, 1.2, 'wood'),
  ];
}

const RECIPES: Record<string, Block[]> = {
  'sofa-2': sofa(2),
  'sofa-3': sofa(3),
  poltrona: sofa(1),
  'mesa-centro': [box(0, 0, 1, 1, 0.85, 1, 'wood'), ...legs(0.03, 0.03, 0.94, 0.94, 0.85, 0.06)],
  'rack-tv': [
    box(0, 0, 1, 1, 0, 1, 'wood'),
    box(0.45, 0.1, 0.1, 0.12, 1, 1.15, 'dark'), // pé da TV
    box(0.2, 0.12, 0.6, 0.05, 1.15, 2.3, 'dark'), // tela
  ],
  'cama-casal': bed(2),
  'cama-queen': bed(2),
  'cama-solteiro': bed(1),
  'criado-mudo': [box(0, 0, 1, 1, 0.1, 1, 'wood'), ...legs(0.04, 0.04, 0.92, 0.92, 0.1, 0.08)],
  'guarda-roupa': [box(0, 0, 1, 1, 0, 1, 'wood')],
  'fogao-4': [box(0, 0, 1, 1, 0, 0.94, 'white'), box(0, 0, 1, 1, 0.94, 1, 'dark')],
  geladeira: [box(0, 0, 1, 1, 0, 1, 'white')],
  'pia-cuba': [box(0, 0, 1, 0.97, 0, 0.94, 'wood'), box(0, 0, 1, 1, 0.94, 1, 'dark')],
  'mesa-4': [
    box(0, 0.23, 1, 0.54, 0.95, 1, 'wood'),
    ...legs(0.03, 0.25, 0.94, 0.5, 0.95, 0.05),
    ...chair(0.2, 0, 0.25, 0.18, 'low'),
    ...chair(0.55, 0, 0.25, 0.18, 'low'),
    ...chair(0.2, 0.82, 0.25, 0.18, 'high'),
    ...chair(0.55, 0.82, 0.25, 0.18, 'high'),
  ],
  vaso: [
    box(0.05, 0, 0.9, 0.28, 0, 1.9, 'white'), // caixa acoplada (76 cm)
    round(0.5, 0.62, 0.3, 0.3, 0, 0.9, 'white'), // pé
    round(0.5, 0.62, 0.46, 0.37, 0.9, 1, 'white'), // assento
  ],
  lavatorio: [round(0.5, 0.35, 0.14, 0.14, 0, 0.8, 'white'), box(0, 0, 1, 1, 0.8, 1, 'white')],
  'box-chuveiro': [
    box(0, 0, 1, 1, 0, 0.03, 'white'), // piso do box
    box(0, 0.98, 1, 0.02, 0.03, 1, 'glass'),
    box(0.98, 0, 0.02, 0.98, 0.03, 1, 'glass'),
  ],
  banheira: [box(0, 0, 1, 1, 0, 1, 'white')],
  tanque: [box(0.1, 0.1, 0.8, 0.8, 0, 0.7, 'white'), box(0, 0, 1, 1, 0.7, 1, 'white')],
  'maquina-lavar': [box(0, 0, 1, 1, 0, 1, 'white')],
  'mesa-trabalho': [box(0, 0, 1, 1, 0.95, 1, 'wood'), ...legs(0.02, 0.02, 0.96, 0.96, 0.95, 0.04)],
  cadeira: [
    ...legs(0.1, 0.2, 0.8, 0.74, 0.47, 0.06),
    box(0.08, 0.18, 0.84, 0.78, 0.47, 0.52, 'fabric'),
    box(0.08, 0.1, 0.84, 0.1, 0.47, 1, 'fabric'), // encosto, apoiado na traseira do assento
  ],
};

/** Caixa lisa para ids que o catálogo não conhece. */
const FALLBACK: Block[] = [box(0, 0, 1, 1, 0, 1, 'fabric')];

/** Blocos do móvel; id desconhecido vira uma caixa da altura do móvel. */
export function furnitureBlocks(catalogId: string): readonly Block[] {
  return RECIPES[catalogId] ?? FALLBACK;
}

/**
 * Material que a cor escolhida pelo usuário substitui: tecido, senão madeira, senão branco
 * (sofá → tecido; cama e mesa → madeira; geladeira e louças → branco).
 */
export function mainMaterial(blocks: readonly Block[]): SceneMaterial | null {
  const used = new Set(blocks.map((b) => b.material));
  return (['fabric', 'wood', 'white'] as const).find((m) => used.has(m)) ?? null;
}

/** Ids com receita própria (para os testes conferirem o catálogo inteiro). */
export function hasRecipe(catalogId: string): boolean {
  return catalogId in RECIPES;
}
