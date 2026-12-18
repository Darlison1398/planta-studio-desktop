/*
 * Volumes 3D dos móveis do catálogo (docs/3d.md). Como os símbolos 2D (catalog.ts): caixa
 * normalizada com x de 0 a 1 na largura e y de 0 a 1 na profundidade (costas em y = 0); `z0`/`z1`
 * são frações da altura do móvel (`tallMm`) e podem passar de 1 (ex.: a TV sobre o rack).
 * Formas simples e originais: blocos retos ou elípticos, cada um com um material.
 */

import { DINING_SETS, type ChairSpot, type DiningSet } from './dining';

/** Materiais da cena 3D (o desenho escolhe a cor de cada um). */
export type SceneMaterial =
  | 'wall'
  | 'wood'
  | 'fabric'
  | 'cushion'
  | 'white'
  | 'metal'
  | 'dark'
  | 'glass'
  | 'door'
  | 'frame'
  | 'plant'
  | 'water';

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

/** Cadeira de jantar cujo encosto fica do lado de fora da mesa (`side`). */
function sideChair(c: ChairSpot): Block[] {
  const seat = 0.6;
  const t = 0.03;
  const back =
    c.side === 'top'
      ? box(c.x, c.y, c.w, t, seat, 1.2, 'wood')
      : c.side === 'bottom'
        ? box(c.x, c.y + c.h - t, c.w, t, seat, 1.2, 'wood')
        : c.side === 'left'
          ? box(c.x, c.y, t, c.h, seat, 1.2, 'wood')
          : box(c.x + c.w - t, c.y, t, c.h, seat, 1.2, 'wood');
  return [
    ...legs(c.x, c.y, c.w, c.h, seat - 0.05, 0.03),
    box(c.x, c.y, c.w, c.h, seat - 0.05, seat, 'wood'),
    back,
  ];
}

/** Mesa de jantar (tampo, pés ou pedestal) com as cadeiras. */
function diningBlocks(set: DiningSet): Block[] {
  const { table: t } = set;
  const cx = t.x + t.w / 2;
  const cy = t.y + t.h / 2;
  const top = t.round
    ? [
        round(cx, cy, t.w / 2, t.h / 2, 0.95, 1, 'wood'),
        round(cx, cy, 0.05, 0.05, 0.04, 0.95, 'metal'), // pedestal
        round(cx, cy, t.w / 4, t.h / 4, 0, 0.04, 'metal'), // base
      ]
    : [
        box(t.x, t.y, t.w, t.h, 0.95, 1, 'wood'),
        ...legs(t.x + 0.02, t.y + 0.02, t.w - 0.04, t.h - 0.04, 0.95, 0.04),
      ];
  return [...top, ...set.chairs.flatMap(sideChair)];
}

/** Bancada: corpo de madeira com a frente recuada e tampo escuro. */
const counterBlocks = (): Block[] => [
  box(0, 0, 1, 0.97, 0, 0.94, 'wood'),
  box(0, 0, 1, 1, 0.94, 1, 'dark'),
];

/** Carro com a traseira em y = 0; `body` = altura da carroceria (fração da altura total). */
function carBlocks(body: number): Block[] {
  const wheel = 0.45 * body;
  return [
    box(0.03, 0.12, 0.1, 0.15, 0, wheel, 'dark'), // rodas
    box(0.87, 0.12, 0.1, 0.15, 0, wheel, 'dark'),
    box(0.03, 0.72, 0.1, 0.15, 0, wheel, 'dark'),
    box(0.87, 0.72, 0.1, 0.15, 0, wheel, 'dark'),
    box(0.04, 0.01, 0.92, 0.98, 0.15, body, 'white'), // carroceria (cor escolhida)
    box(0.11, 0.26, 0.78, 0.42, body, 0.95, 'glass'), // vidros
    box(0.12, 0.3, 0.76, 0.34, 0.95, 1, 'white'), // teto
    box(0.12, 0.3, 0.02, 0.34, body, 0.95, 'white'), // colunas
    box(0.86, 0.3, 0.02, 0.34, body, 0.95, 'white'),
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
  'mesa-2': diningBlocks(DINING_SETS['mesa-2']),
  'mesa-6': diningBlocks(DINING_SETS['mesa-6']),
  'mesa-8': diningBlocks(DINING_SETS['mesa-8']),
  'mesa-redonda-4': diningBlocks(DINING_SETS['mesa-redonda-4']),
  aparador: [
    box(0, 0, 1, 1, 0.94, 1, 'wood'),
    box(0.03, 0.05, 0.94, 0.9, 0.2, 0.24, 'wood'), // prateleira de baixo
    ...legs(0.02, 0.04, 0.96, 0.92, 0.94, 0.03),
  ],
  buffet: [box(0, 0, 1, 1, 0.12, 1, 'wood'), ...legs(0.03, 0.06, 0.94, 0.88, 0.12, 0.03)],
  cristaleira: [
    box(0, 0, 1, 1, 0, 0.45, 'wood'), // base com portas
    box(0, 0, 1, 0.08, 0.45, 0.97, 'wood'), // fundo
    box(0, 0, 0.04, 1, 0.45, 0.97, 'wood'), // laterais
    box(0.96, 0, 0.04, 1, 0.45, 0.97, 'wood'),
    box(0, 0, 1, 1, 0.97, 1, 'wood'), // topo
    box(0.04, 0.08, 0.92, 0.86, 0.71, 0.72, 'glass'), // prateleira
    box(0.04, 0.95, 0.92, 0.04, 0.45, 0.97, 'glass'), // portas de vidro
  ],
  balcao: counterBlocks(),
  'bancada-cooktop': [...counterBlocks(), box(0.22, 0.12, 0.56, 0.68, 1, 1.015, 'dark')],
  'torre-quente': [
    box(0, 0, 1, 0.97, 0, 1, 'wood'),
    box(0.1, 0.97, 0.8, 0.03, 0.33, 0.58, 'dark'), // forno
    box(0.1, 0.97, 0.8, 0.03, 0.62, 0.75, 'dark'), // micro-ondas
  ],
  // Fica sobre a bancada: de 90 cm (3 × 30 cm) a 1,20 m.
  'micro-ondas': [
    box(0, 0, 1, 0.97, 3, 4, 'white'),
    box(0.06, 0.97, 0.62, 0.03, 3.12, 3.88, 'dark'),
  ],
  // Pendurado: de 1,50 m a 2,20 m (700 mm de altura).
  'armario-aereo': [box(0, 0, 1, 1, 1500 / 700, 2200 / 700, 'wood')],
  ilha: [box(0.02, 0, 0.96, 0.67, 0, 0.94, 'wood'), box(0, 0, 1, 1, 0.94, 1, 'dark')],
  banqueta: [
    round(0.5, 0.5, 0.5, 0.5, 0.92, 1, 'fabric'),
    round(0.5, 0.5, 0.07, 0.07, 0.03, 0.92, 'metal'),
    round(0.5, 0.5, 0.32, 0.32, 0, 0.03, 'metal'),
  ],
  'lava-loucas': [
    box(0, 0, 1, 0.97, 0, 1, 'white'),
    box(0.04, 0.97, 0.92, 0.03, 0.08, 0.9, 'metal'),
  ],
  'geladeira-duplex': [
    box(0, 0, 1, 0.97, 0, 1, 'metal'),
    box(0.495, 0.97, 0.01, 0.03, 0, 1, 'dark'), // vão entre as portas
    box(0.42, 0.97, 0.02, 0.03, 0.35, 0.75, 'dark'), // puxadores
    box(0.56, 0.97, 0.02, 0.03, 0.35, 0.75, 'dark'),
  ],
  'cama-king': bed(2),
  beliche: [
    // Colunas nos cantos (altura toda) e duas camas: de baixo a 20 cm, de cima a 1,10 m.
    box(0, 0, 0.05, 0.03, 0, 1, 'wood'),
    box(0.95, 0, 0.05, 0.03, 0, 1, 'wood'),
    box(0, 0.97, 0.05, 0.03, 0, 1, 'wood'),
    box(0.95, 0.97, 0.05, 0.03, 0, 1, 'wood'),
    box(0, 0.03, 1, 0.94, 0.08, 0.14, 'wood'),
    box(0.02, 0.04, 0.96, 0.92, 0.14, 0.25, 'cushion'),
    box(0, 0.03, 1, 0.94, 0.6, 0.66, 'wood'),
    box(0.02, 0.04, 0.96, 0.92, 0.66, 0.77, 'cushion'),
    box(0.97, 0.03, 0.03, 0.45, 0.77, 0.95, 'wood'), // grade da cama de cima
    box(0.9, 0.5, 0.02, 0.28, 0.14, 0.66, 'metal'), // escada
  ],
  berco: [
    box(0, 0, 0.06, 0.04, 0, 1, 'white'),
    box(0.94, 0, 0.06, 0.04, 0, 1, 'white'),
    box(0, 0.96, 0.06, 0.04, 0, 1, 'white'),
    box(0.94, 0.96, 0.06, 0.04, 0, 1, 'white'),
    box(0.02, 0.02, 0.96, 0.96, 0.3, 0.34, 'white'), // estrado
    box(0.06, 0.05, 0.88, 0.9, 0.34, 0.47, 'cushion'), // colchão
    box(0, 0, 1, 0.02, 0.34, 1, 'white'), // cabeceiras
    box(0, 0.98, 1, 0.02, 0.34, 1, 'white'),
    box(0, 0.04, 0.02, 0.92, 0.47, 0.95, 'glass'), // grades (vazadas)
    box(0.98, 0.04, 0.02, 0.92, 0.47, 0.95, 'glass'),
  ],
  comoda: [
    box(0, 0, 1, 1, 0.08, 1, 'wood'),
    ...legs(0.03, 0.05, 0.94, 0.9, 0.08, 0.04),
    box(0.02, 0.99, 0.96, 0.01, 0.38, 0.39, 'dark'), // vãos das gavetas
    box(0.02, 0.99, 0.96, 0.01, 0.68, 0.69, 'dark'),
  ],
  penteadeira: [
    box(0, 0, 1, 1, 0.95, 1, 'wood'),
    box(0, 0, 0.3, 1, 0.55, 0.95, 'wood'), // gaveteiro
    ...legs(0.02, 0.02, 0.96, 0.96, 0.95, 0.04),
    box(0.18, 0, 0.64, 0.04, 1, 2.1, 'wood'), // moldura do espelho
    box(0.2, 0.04, 0.6, 0.01, 1.04, 2.06, 'glass'),
  ],
  escrivaninha: [
    box(0, 0, 1, 1, 0.95, 1, 'wood'),
    box(0.65, 0, 0.35, 1, 0.55, 0.95, 'wood'), // gaveteiro
    ...legs(0.02, 0.02, 0.96, 0.96, 0.95, 0.04),
  ],
  recamier: [box(0, 0, 1, 1, 0.15, 1, 'fabric'), ...legs(0.03, 0.05, 0.94, 0.9, 0.15, 0.04)],
  'guarda-roupa-2': [
    box(0, 0, 1, 0.98, 0, 1, 'wood'),
    box(0.495, 0.98, 0.01, 0.02, 0.02, 0.98, 'dark'), // vão entre as portas
  ],
  'sofa-canto': [
    box(0, 0, 1, 0.118, 0, 1, 'fabric'), // encostos
    box(0, 0.118, 0.083, 0.882, 0, 1, 'fabric'),
    box(0.083, 0.118, 0.834, 0.412, 0, 0.42, 'fabric'), // bases
    box(0.083, 0.53, 0.292, 0.352, 0, 0.42, 'fabric'),
    box(0.917, 0.06, 0.083, 0.47, 0, 0.68, 'fabric'), // braços
    box(0, 0.882, 0.375, 0.118, 0, 0.68, 'fabric'),
    box(0.093, 0.128, 0.272, 0.392, 0.42, 0.52, 'cushion'),
    box(0.385, 0.128, 0.251, 0.392, 0.42, 0.52, 'cushion'),
    box(0.656, 0.128, 0.251, 0.392, 0.42, 0.52, 'cushion'),
    box(0.093, 0.54, 0.272, 0.332, 0.42, 0.52, 'cushion'),
  ],
  'sofa-chaise': [
    box(0, 0, 1, 0.12, 0, 1, 'fabric'), // encosto
    box(0.077, 0.12, 0.846, 0.4425, 0, 0.42, 'fabric'),
    box(0.692, 0.5625, 0.231, 0.4375, 0, 0.42, 'fabric'), // chaise
    box(0, 0.05, 0.077, 0.5125, 0, 0.68, 'fabric'), // braços
    box(0.923, 0.05, 0.077, 0.95, 0, 0.68, 'fabric'),
    box(0.087, 0.13, 0.288, 0.42, 0.42, 0.52, 'cushion'),
    box(0.395, 0.13, 0.287, 0.42, 0.42, 0.52, 'cushion'),
    box(0.702, 0.13, 0.211, 0.86, 0.42, 0.52, 'cushion'),
  ],
  pufe: [round(0.5, 0.5, 0.5, 0.5, 0, 1, 'fabric')],
  'mesa-lateral': [
    round(0.5, 0.5, 0.5, 0.5, 0.93, 1, 'wood'),
    round(0.5, 0.5, 0.06, 0.06, 0.04, 0.93, 'metal'),
    round(0.5, 0.5, 0.3, 0.3, 0, 0.04, 'metal'),
  ],
  'painel-tv': [
    box(0, 0, 1, 0.1, 0, 1, 'wood'), // painel na parede
    box(0, 0.1, 1, 0.9, 0.2, 0.28, 'wood'), // bancada suspensa (40 a 56 cm)
    box(0.2, 0.1, 0.6, 0.06, 0.48, 0.85, 'dark'), // TV de 1,08 m de largura
  ],
  lareira: [
    box(0, 0, 1, 0.97, 0, 1, 'white'),
    box(0.25, 0.97, 0.5, 0.03, 0.08, 0.55, 'dark'), // boca da lareira
    box(0, 0.9, 1, 0.1, 0.94, 1, 'wood'), // console (prateleira de cima)
  ],
  'mesa-reuniao-8': diningBlocks(DINING_SETS['mesa-reuniao-8']),
  'mesa-l': [
    box(0, 0, 1, 0.43, 0.95, 1, 'wood'),
    box(0, 0.43, 0.375, 0.57, 0.95, 1, 'wood'),
    box(0.01, 0.01, 0.025, 0.03, 0, 0.95, 'metal'),
    box(0.965, 0.01, 0.025, 0.03, 0, 0.95, 'metal'),
    box(0.965, 0.39, 0.025, 0.03, 0, 0.95, 'metal'),
    box(0.01, 0.96, 0.025, 0.03, 0, 0.95, 'metal'),
    box(0.34, 0.96, 0.025, 0.03, 0, 0.95, 'metal'),
  ],
  'estante-livros': [
    box(0, 0, 1, 0.06, 0, 1, 'wood'), // fundo
    box(0, 0, 0.03, 1, 0, 1, 'wood'), // laterais
    box(0.97, 0, 0.03, 1, 0, 1, 'wood'),
    box(0.485, 0, 0.03, 1, 0, 1, 'wood'), // divisória
    ...[0, 0.2, 0.4, 0.6, 0.8].map((z) => box(0, 0, 1, 1, z, z + 0.02, 'wood')),
    box(0, 0, 1, 1, 0.98, 1, 'wood'), // topo
    box(0.06, 0.1, 0.35, 0.75, 0.42, 0.56, 'dark'), // livros
    box(0.55, 0.1, 0.28, 0.75, 0.62, 0.75, 'dark'),
    box(0.06, 0.1, 0.4, 0.75, 0.82, 0.95, 'dark'),
  ],
  arquivo: [
    box(0, 0, 1, 0.99, 0, 1, 'metal'),
    ...[0.25, 0.5, 0.75].map((z) => box(0.02, 0.99, 0.96, 0.01, z, z + 0.01, 'dark')),
  ],
  'cadeira-giratoria': [
    round(0.5, 0.55, 0.45, 0.42, 0, 0.05, 'metal'), // base de rodízios
    round(0.5, 0.55, 0.04, 0.04, 0.05, 0.4, 'metal'), // coluna
    box(0.15, 0.25, 0.7, 0.62, 0.4, 0.46, 'fabric'), // assento (50 cm)
    box(0.18, 0.08, 0.64, 0.15, 0.46, 1, 'fabric'), // encosto
  ],
  'armario-escritorio': [
    box(0, 0, 1, 0.98, 0, 1, 'wood'),
    box(0.495, 0.98, 0.01, 0.02, 0.02, 0.98, 'dark'),
  ],
  churrasqueira: [
    box(0, 0, 1, 1, 0, 0.45, 'white'), // base (bancada a 90 cm)
    box(0, 0, 1, 0.15, 0.45, 0.7, 'white'), // fundo e laterais da boca
    box(0, 0, 0.12, 1, 0.45, 0.7, 'white'),
    box(0.88, 0, 0.12, 1, 0.45, 0.7, 'white'),
    box(0.12, 0.15, 0.76, 0.75, 0.5, 0.51, 'metal'), // grelha
    box(0, 0, 1, 0.85, 0.7, 0.85, 'white'), // coifa
    box(0.3, 0, 0.4, 0.4, 0.85, 1, 'white'), // chaminé
  ],
  'mesa-jardim': diningBlocks(DINING_SETS['mesa-jardim']),
  espreguicadeira: [
    ...legs(0.02, 0.02, 0.96, 0.96, 0.25, 0.06),
    box(0, 0, 1, 1, 0.25, 0.3, 'wood'),
    box(0.03, 0.36, 0.94, 0.62, 0.3, 0.4, 'fabric'),
    // Encosto inclinado, em degraus.
    box(0.03, 0.25, 0.94, 0.11, 0.3, 0.6, 'fabric'),
    box(0.03, 0.13, 0.94, 0.12, 0.3, 0.8, 'fabric'),
    box(0.03, 0.02, 0.94, 0.11, 0.3, 1, 'fabric'),
  ],
  piscina: [
    box(0, 0, 1, 0.03, 0, 1, 'white'), // borda
    box(0, 0.97, 1, 0.03, 0, 1, 'white'),
    box(0, 0.03, 0.06, 0.94, 0, 1, 'white'),
    box(0.94, 0.03, 0.06, 0.94, 0, 1, 'white'),
    box(0.06, 0.03, 0.88, 0.94, 0, 0.6, 'water'),
  ],
  'guarda-sol': [
    round(0.5, 0.5, 0.1, 0.1, 0, 0.02, 'dark'),
    round(0.5, 0.5, 0.012, 0.012, 0.02, 0.97, 'metal'),
    round(0.5, 0.5, 0.5, 0.5, 0.88, 0.92, 'fabric'),
    round(0.5, 0.5, 0.3, 0.3, 0.92, 0.97, 'fabric'),
  ],
  'banco-jardim': [
    box(0, 0.15, 1, 0.85, 0.52, 0.56, 'wood'),
    box(0, 0, 1, 0.1, 0.56, 1, 'wood'),
    box(0.05, 0.1, 0.04, 0.85, 0, 0.56, 'metal'),
    box(0.91, 0.1, 0.04, 0.85, 0, 0.56, 'metal'),
  ],
  tapete: [box(0, 0, 1, 1, 0, 1, 'fabric')],
  'tapete-redondo': [round(0.5, 0.5, 0.5, 0.5, 0, 1, 'fabric')],
  'luminaria-piso': [
    round(0.5, 0.5, 0.35, 0.35, 0, 0.015, 'metal'),
    round(0.5, 0.5, 0.03, 0.03, 0.015, 0.82, 'metal'),
    round(0.5, 0.5, 0.5, 0.5, 0.82, 1, 'white'), // cúpula
  ],
  // Pendurado: de 1,30 m a 1,90 m (600 mm de altura).
  quadro: [
    box(0, 0, 1, 0.5, 1300 / 600, 1900 / 600, 'wood'),
    box(0.05, 0.5, 0.9, 0.5, 1330 / 600, 1870 / 600, 'white'),
  ],
  'espelho-chao': [box(0, 0, 1, 0.6, 0, 1, 'wood'), box(0.05, 0.6, 0.9, 0.4, 0.03, 0.97, 'glass')],
  cortina: [
    box(0, 0, 1, 0.15, 0.98, 1, 'metal'), // varão
    // Pregas: faixas que alternam para a frente e para trás.
    ...Array.from({ length: 10 }, (_, i) =>
      box(i / 10, i % 2 === 0 ? 0.2 : 0.5, 0.1, 0.4, 0.01, 0.98, 'fabric'),
    ),
  ],
  'planta-pequena': [
    round(0.5, 0.5, 0.3, 0.3, 0, 0.45, 'white'), // vaso
    round(0.5, 0.5, 0.5, 0.5, 0.45, 0.85, 'plant'),
    round(0.5, 0.5, 0.3, 0.3, 0.85, 1, 'plant'),
  ],
  'planta-grande': [
    round(0.5, 0.5, 0.22, 0.22, 0, 0.28, 'white'),
    round(0.5, 0.5, 0.03, 0.03, 0.28, 0.4, 'door'),
    round(0.5, 0.5, 0.5, 0.5, 0.4, 0.8, 'plant'),
    round(0.5, 0.5, 0.35, 0.35, 0.8, 1, 'plant'),
  ],
  'palmeira-vaso': [
    round(0.5, 0.5, 0.22, 0.22, 0, 0.22, 'white'),
    round(0.5, 0.5, 0.04, 0.04, 0.22, 0.6, 'door'),
    round(0.5, 0.5, 0.5, 0.5, 0.55, 0.75, 'plant'),
    round(0.5, 0.5, 0.35, 0.35, 0.75, 0.9, 'plant'),
    round(0.5, 0.5, 0.18, 0.18, 0.9, 1, 'plant'),
  ],
  arvore: [
    round(0.5, 0.5, 0.05, 0.05, 0, 0.45, 'door'), // tronco
    // Copa: fatias de uma esfera achatada (de 1,50 m a 5 m).
    ...(
      [
        [0.3, 0.3, 0.4],
        [0.42, 0.4, 0.5],
        [0.49, 0.5, 0.65],
        [0.47, 0.65, 0.78],
        [0.38, 0.78, 0.9],
        [0.22, 0.9, 1],
      ] as const satisfies readonly (readonly [number, number, number])[]
    ).map(([r, z0, z1]) => round(0.5, 0.5, r, r, z0, z1, 'plant')),
  ],
  arbusto: [
    round(0.5, 0.5, 0.42, 0.42, 0, 0.2, 'plant'),
    round(0.5, 0.5, 0.5, 0.5, 0.2, 0.6, 'plant'),
    round(0.5, 0.5, 0.4, 0.4, 0.6, 0.85, 'plant'),
    round(0.5, 0.5, 0.22, 0.22, 0.85, 1, 'plant'),
  ],
  floreira: [
    box(0, 0, 1, 1, 0, 0.6, 'white'),
    round(0.2, 0.5, 0.15, 0.4, 0.6, 1, 'plant'),
    round(0.5, 0.5, 0.15, 0.4, 0.6, 1, 'plant'),
    round(0.8, 0.5, 0.15, 0.4, 0.6, 1, 'plant'),
  ],
  carro: carBlocks(0.42),
  'carro-suv': carBlocks(0.48),
  moto: [
    box(0.43, 0, 0.14, 0.3, 0, 0.55, 'dark'), // rodas
    box(0.43, 0.7, 0.14, 0.3, 0, 0.55, 'dark'),
    box(0.32, 0.22, 0.36, 0.5, 0.3, 0.7, 'white'), // tanque e motor
    box(0.34, 0.2, 0.32, 0.32, 0.7, 0.78, 'dark'), // banco
    box(0.46, 0.72, 0.08, 0.06, 0.3, 0.92, 'metal'), // garfo
    box(0.05, 0.76, 0.9, 0.03, 0.9, 0.95, 'metal'), // guidão
  ],
  bicicleta: [
    box(0.47, 0, 0.06, 0.4, 0, 0.7, 'dark'),
    box(0.47, 0.6, 0.06, 0.4, 0, 0.7, 'dark'),
    box(0.47, 0.25, 0.06, 0.5, 0.45, 0.52, 'white'), // quadro
    box(0.48, 0.3, 0.04, 0.04, 0.5, 0.82, 'metal'),
    box(0.4, 0.28, 0.2, 0.1, 0.82, 0.87, 'dark'), // selim
    box(0.48, 0.72, 0.04, 0.04, 0.4, 0.9, 'metal'),
    box(0, 0.72, 1, 0.03, 0.9, 0.95, 'metal'), // guidão
  ],
  vaga: [
    box(0, 0, 0.04, 1, 0, 1, 'white'),
    box(0.96, 0, 0.04, 1, 0, 1, 'white'),
    box(0.04, 0, 0.92, 0.02, 0, 1, 'white'),
  ],
  'bancada-ferramentas': [
    box(0, 0, 1, 1, 0.94, 1, 'wood'),
    box(0.02, 0.05, 0.96, 0.9, 0.15, 0.19, 'wood'), // prateleira de baixo
    ...legs(0.02, 0.04, 0.96, 0.92, 0.94, 0.04),
    box(0, 0, 1, 0.07, 1, 2, 'wood'), // painel de ferramentas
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
  'gabinete-cuba': [
    box(0, 0, 1, 0.96, 0.08, 0.92, 'wood'),
    box(0, 0, 1, 1, 0.92, 1, 'white'), // tampo com a cuba
  ],
  'bancada-2-cubas': [box(0, 0, 1, 0.96, 0.08, 0.92, 'wood'), box(0, 0, 1, 1, 0.92, 1, 'white')],
  bide: [
    round(0.5, 0.56, 0.3, 0.3, 0, 0.9, 'white'),
    round(0.5, 0.56, 0.48, 0.42, 0.9, 1, 'white'),
  ],
  'box-retangular': [
    box(0, 0, 1, 1, 0, 0.03, 'white'),
    box(0, 0.98, 1, 0.02, 0.03, 1, 'glass'),
    box(0.98, 0, 0.02, 0.98, 0.03, 1, 'glass'),
  ],
  // Sobre a pia: de 1,20 m a 1,90 m (700 mm de altura).
  'armario-espelho': [
    box(0, 0, 1, 0.9, 1200 / 700, 1900 / 700, 'wood'),
    box(0.02, 0.9, 0.96, 0.1, 1220 / 700, 1880 / 700, 'glass'),
  ],
  'banheira-oval': [round(0.5, 0.5, 0.5, 0.5, 0, 1, 'white')],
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
 * Material que a cor escolhida pelo usuário substitui: tecido, senão madeira, senão branco, senão
 * folhagem (sofá → tecido; cama e mesa → madeira; geladeira, louças, vasos e carro → branco;
 * árvore e arbusto → folhagem). Caules e troncos usam `door` (marrom) para não roubar a cor do vaso.
 */
export function mainMaterial(blocks: readonly Block[]): SceneMaterial | null {
  const used = new Set(blocks.map((b) => b.material));
  return (['fabric', 'wood', 'white', 'plant'] as const).find((m) => used.has(m)) ?? null;
}

/** Ids com receita própria (para os testes conferirem o catálogo inteiro). */
export function hasRecipe(catalogId: string): boolean {
  return catalogId in RECIPES;
}
