/*
 * Catálogo embutido de móveis (docs/furniture.md). Desenhos originais, feitos de formas simples
 * numa caixa normalizada: x de 0 a 1 na largura, y de 0 a 1 na profundidade, com as COSTAS em
 * y = 0 (o lado que encosta na parede). Escalam para as medidas reais de cada móvel.
 */

import { DINING_SETS, type DiningSet } from './dining';

export type SymbolShape =
  /** Retângulo; `r` = raio dos cantos como fração do menor lado. `accent`: cheio, na cor do traço. */
  | { t: 'rect'; x: number; y: number; w: number; h: number; r?: number; accent?: boolean }
  | { t: 'ellipse'; cx: number; cy: number; rx: number; ry: number; accent?: boolean }
  /** Linha aberta: pares x, y. */
  | { t: 'line'; pts: number[] };

export type FurnitureCategory =
  | 'Sala'
  | 'Sala de jantar'
  | 'Quarto'
  | 'Cozinha'
  | 'Banheiro'
  | 'Área de serviço'
  | 'Escritório'
  | 'Área externa'
  | 'Decoração'
  | 'Plantas'
  | 'Garagem';

export interface CatalogItem {
  id: string;
  name: string;
  category: FurnitureCategory;
  /** Medidas padrão (mm): largura × profundidade na planta, altura para o 3D. */
  widthMm: number;
  depthMm: number;
  tallMm: number;
  /** Encosta na parede (tem costas) — usado ao colocar e arrastar (tarefa 4.4b). */
  againstWall: boolean;
  /** Palavras extras para a busca. */
  keywords?: string[];
  shapes: SymbolShape[];
  /** Desenho só de linhas (ex.: vaga): o clique vale na caixa inteira, não só nas linhas. */
  hitWholeBox?: boolean;
}

export const CATEGORIES: FurnitureCategory[] = [
  'Sala',
  'Sala de jantar',
  'Quarto',
  'Cozinha',
  'Banheiro',
  'Área de serviço',
  'Escritório',
  'Área externa',
  'Decoração',
  'Plantas',
  'Garagem',
];

const box = (r = 0.04): SymbolShape => ({ t: 'rect', x: 0, y: 0, w: 1, h: 1, r });

/** Raios do centro até a borda de um círculo (folhas e varetas, vistas de cima). */
function spokes(n: number, r = 0.5, from = 0): SymbolShape[] {
  return Array.from({ length: n }, (_, i): SymbolShape => {
    const a = (2 * Math.PI * i) / n;
    return {
      t: 'line',
      pts: [
        0.5 + from * Math.cos(a),
        0.5 + from * Math.sin(a),
        0.5 + r * Math.cos(a),
        0.5 + r * Math.sin(a),
      ],
    };
  });
}

const circle = (r: number, accent = false): SymbolShape => ({
  t: 'ellipse',
  cx: 0.5,
  cy: 0.5,
  rx: r,
  ry: r,
  accent,
});

/** Carro visto de cima, traseira em y = 0: carroceria, teto, para-brisa, vigia e retrovisores. */
function car(): SymbolShape[] {
  return [
    { t: 'rect', x: 0.03, y: 0, w: 0.94, h: 1, r: 0.25 },
    { t: 'rect', x: 0.12, y: 0.3, w: 0.76, h: 0.34, r: 0.12 },
    { t: 'line', pts: [0.12, 0.64, 0.07, 0.77, 0.93, 0.77, 0.88, 0.64] },
    { t: 'line', pts: [0.12, 0.3, 0.08, 0.2, 0.92, 0.2, 0.88, 0.3] },
    { t: 'rect', x: 0, y: 0.66, w: 0.04, h: 0.04, accent: true },
    { t: 'rect', x: 0.96, y: 0.66, w: 0.04, h: 0.04, accent: true },
  ];
}

/** Mesa com cadeiras (dining.ts): cadeiras arredondadas em volta do tampo. */
function diningSymbol(set: DiningSet): SymbolShape[] {
  const { table } = set;
  return [
    ...set.chairs.map((c): SymbolShape => ({ t: 'rect', x: c.x, y: c.y, w: c.w, h: c.h, r: 0.2 })),
    table.round
      ? {
          t: 'ellipse',
          cx: table.x + table.w / 2,
          cy: table.y + table.h / 2,
          rx: table.w / 2,
          ry: table.h / 2,
        }
      : { t: 'rect', x: table.x, y: table.y, w: table.w, h: table.h, r: 0.04 },
  ];
}

function diningItem(
  id: keyof typeof DINING_SETS,
  name: string,
  keywords: string[],
  category: FurnitureCategory = 'Sala de jantar',
): CatalogItem {
  const set = DINING_SETS[id];
  return {
    id,
    name,
    category,
    widthMm: set.widthMm,
    depthMm: set.depthMm,
    tallMm: 750,
    againstWall: false,
    keywords: [...(category === 'Sala de jantar' ? ['jantar'] : []), 'cadeiras', ...keywords],
    shapes: diningSymbol(set),
  };
}

/** Bancada de cozinha vista de cima: tampo e a linha das portas na frente. */
const counter = (): SymbolShape[] => [
  box(0.02),
  { t: 'line', pts: [0, 0.9, 1, 0.9] },
  { t: 'line', pts: [0.5, 0.9, 0.5, 1] },
];

function sofa(seats: number): SymbolShape[] {
  const arm = 0.09;
  const inner = 1 - 2 * arm;
  const cushions: SymbolShape[] = Array.from({ length: seats }, (_, i) => ({
    t: 'rect',
    x: arm + (inner / seats) * i,
    y: 0.3,
    w: inner / seats,
    h: 0.66,
    r: 0.08,
  }));
  return [
    box(0.12),
    { t: 'rect', x: 0, y: 0, w: 1, h: 0.3, r: 0.2 },
    { t: 'rect', x: 0, y: 0.08, w: arm, h: 0.92, r: 0.3 },
    { t: 'rect', x: 1 - arm, y: 0.08, w: arm, h: 0.92, r: 0.3 },
    ...cushions,
  ];
}

function bed(pillows: number): SymbolShape[] {
  const gap = 0.06;
  const w = (1 - gap * (pillows + 1)) / pillows;
  return [
    box(0.03),
    { t: 'rect', x: 0, y: 0, w: 1, h: 0.04, accent: true },
    ...Array.from({ length: pillows }, (_, i): SymbolShape => ({
      t: 'rect',
      x: gap + i * (w + gap),
      y: 0.06,
      w,
      h: 0.12,
      r: 0.3,
    })),
    { t: 'line', pts: [0, 0.3, 1, 0.3] },
    { t: 'line', pts: [0, 0.3, 0.12, 0.38, 1, 0.38] },
  ];
}

export const CATALOG: CatalogItem[] = [
  // Sala
  {
    id: 'sofa-2',
    name: 'Sofá 2 lugares',
    category: 'Sala',
    widthMm: 1600,
    depthMm: 850,
    tallMm: 850,
    againstWall: true,
    shapes: sofa(2),
  },
  {
    id: 'sofa-3',
    name: 'Sofá 3 lugares',
    category: 'Sala',
    widthMm: 2100,
    depthMm: 850,
    tallMm: 850,
    againstWall: true,
    shapes: sofa(3),
  },
  {
    id: 'poltrona',
    name: 'Poltrona',
    category: 'Sala',
    widthMm: 800,
    depthMm: 800,
    tallMm: 850,
    againstWall: false,
    shapes: sofa(1),
  },
  {
    id: 'mesa-centro',
    name: 'Mesa de centro',
    category: 'Sala',
    widthMm: 1000,
    depthMm: 600,
    tallMm: 400,
    againstWall: false,
    shapes: [box(0.1), { t: 'rect', x: 0.06, y: 0.1, w: 0.88, h: 0.8, r: 0.08 }],
  },
  {
    id: 'rack-tv',
    name: 'Rack com TV',
    category: 'Sala',
    widthMm: 1800,
    depthMm: 450,
    tallMm: 550,
    againstWall: true,
    keywords: ['televisão', 'estante'],
    shapes: [
      box(0.02),
      { t: 'rect', x: 0.2, y: 0.08, w: 0.6, h: 0.16, accent: true },
      { t: 'line', pts: [0.33, 0.24, 0.33, 1] },
      { t: 'line', pts: [0.67, 0.24, 0.67, 1] },
    ],
  },
  {
    id: 'sofa-canto',
    name: 'Sofá de canto (L)',
    category: 'Sala',
    widthMm: 2400,
    depthMm: 1700,
    tallMm: 850,
    againstWall: true,
    keywords: ['estofado', 'em l', 'canto'],
    shapes: [
      { t: 'rect', x: 0, y: 0, w: 1, h: 0.53, r: 0.04 },
      { t: 'rect', x: 0, y: 0.53, w: 0.375, h: 0.47, r: 0.04 },
      { t: 'rect', x: 0, y: 0, w: 1, h: 0.118 },
      { t: 'rect', x: 0, y: 0.118, w: 0.083, h: 0.882 },
      { t: 'rect', x: 0.917, y: 0.118, w: 0.083, h: 0.412 },
      { t: 'rect', x: 0.083, y: 0.882, w: 0.292, h: 0.118 },
      { t: 'line', pts: [0.375, 0.118, 0.375, 0.53] },
      { t: 'line', pts: [0.646, 0.118, 0.646, 0.53] },
    ],
  },
  {
    id: 'sofa-chaise',
    name: 'Sofá com chaise',
    category: 'Sala',
    widthMm: 2600,
    depthMm: 1600,
    tallMm: 850,
    againstWall: true,
    keywords: ['estofado', 'retrátil'],
    shapes: [
      { t: 'rect', x: 0, y: 0, w: 1, h: 0.5625, r: 0.04 },
      { t: 'rect', x: 0.692, y: 0.5625, w: 0.308, h: 0.4375, r: 0.04 },
      { t: 'rect', x: 0, y: 0, w: 1, h: 0.12 },
      { t: 'rect', x: 0, y: 0.12, w: 0.077, h: 0.4425 },
      { t: 'rect', x: 0.923, y: 0.12, w: 0.077, h: 0.88 },
      { t: 'line', pts: [0.385, 0.12, 0.385, 0.5625] },
      { t: 'line', pts: [0.692, 0.12, 0.692, 0.5625] },
    ],
  },
  {
    id: 'pufe',
    name: 'Pufe',
    category: 'Sala',
    widthMm: 500,
    depthMm: 500,
    tallMm: 420,
    againstWall: false,
    keywords: ['puff', 'banco'],
    shapes: [
      { t: 'ellipse', cx: 0.5, cy: 0.5, rx: 0.5, ry: 0.5 },
      { t: 'ellipse', cx: 0.5, cy: 0.5, rx: 0.36, ry: 0.36 },
    ],
  },
  {
    id: 'mesa-lateral',
    name: 'Mesa lateral',
    category: 'Sala',
    widthMm: 500,
    depthMm: 500,
    tallMm: 550,
    againstWall: false,
    keywords: ['mesinha', 'apoio', 'canto'],
    shapes: [
      { t: 'ellipse', cx: 0.5, cy: 0.5, rx: 0.5, ry: 0.5 },
      { t: 'ellipse', cx: 0.5, cy: 0.5, rx: 0.08, ry: 0.08, accent: true },
    ],
  },
  {
    id: 'painel-tv',
    name: 'Painel com TV',
    category: 'Sala',
    widthMm: 1800,
    depthMm: 400,
    tallMm: 2000,
    againstWall: true,
    keywords: ['televisão', 'home', 'suspenso', 'rack'],
    shapes: [
      box(0.02),
      { t: 'line', pts: [0, 0.1, 1, 0.1] },
      { t: 'rect', x: 0.2, y: 0.1, w: 0.6, h: 0.08, accent: true },
    ],
  },
  {
    id: 'lareira',
    name: 'Lareira',
    category: 'Sala',
    widthMm: 1200,
    depthMm: 500,
    tallMm: 1100,
    againstWall: true,
    keywords: ['fogo', 'calefação'],
    shapes: [box(0.02), { t: 'rect', x: 0.25, y: 0.3, w: 0.5, h: 0.7, accent: true }],
  },
  // Quarto
  {
    id: 'cama-casal',
    name: 'Cama de casal',
    category: 'Quarto',
    widthMm: 1380,
    depthMm: 1880,
    tallMm: 500,
    againstWall: true,
    keywords: ['dupla'],
    shapes: bed(2),
  },
  {
    id: 'cama-queen',
    name: 'Cama queen',
    category: 'Quarto',
    widthMm: 1580,
    depthMm: 1980,
    tallMm: 500,
    againstWall: true,
    keywords: ['casal'],
    shapes: bed(2),
  },
  {
    id: 'cama-solteiro',
    name: 'Cama de solteiro',
    category: 'Quarto',
    widthMm: 880,
    depthMm: 1880,
    tallMm: 500,
    againstWall: true,
    shapes: bed(1),
  },
  {
    id: 'criado-mudo',
    name: 'Criado-mudo',
    category: 'Quarto',
    widthMm: 450,
    depthMm: 400,
    tallMm: 550,
    againstWall: true,
    keywords: ['mesa de cabeceira'],
    shapes: [box(0.06), { t: 'ellipse', cx: 0.5, cy: 0.45, rx: 0.22, ry: 0.25 }],
  },
  {
    id: 'guarda-roupa',
    name: 'Guarda-roupa',
    category: 'Quarto',
    widthMm: 1800,
    depthMm: 600,
    tallMm: 2200,
    againstWall: true,
    keywords: ['armário'],
    shapes: [
      box(0.01),
      { t: 'line', pts: [0.02, 0.5, 0.98, 0.5] },
      { t: 'line', pts: [0.333, 0, 0.333, 1] },
      { t: 'line', pts: [0.667, 0, 0.667, 1] },
      { t: 'line', pts: [0.02, 0.97, 0.98, 0.97] },
    ],
  },
  {
    id: 'cama-king',
    name: 'Cama king',
    category: 'Quarto',
    widthMm: 1930,
    depthMm: 2030,
    tallMm: 500,
    againstWall: true,
    keywords: ['casal', 'grande'],
    shapes: bed(2),
  },
  {
    id: 'beliche',
    name: 'Beliche',
    category: 'Quarto',
    widthMm: 880,
    depthMm: 1880,
    tallMm: 1600,
    againstWall: true,
    keywords: ['solteiro', 'criança', 'infantil'],
    shapes: [
      ...bed(1),
      // Escada na lateral.
      { t: 'line', pts: [0.9, 0.5, 0.9, 0.78] },
      { t: 'line', pts: [0.9, 0.57, 0.98, 0.57] },
      { t: 'line', pts: [0.9, 0.64, 0.98, 0.64] },
      { t: 'line', pts: [0.9, 0.71, 0.98, 0.71] },
    ],
  },
  {
    id: 'berco',
    name: 'Berço',
    category: 'Quarto',
    widthMm: 700,
    depthMm: 1300,
    tallMm: 950,
    againstWall: true,
    keywords: ['bebê', 'criança', 'infantil'],
    shapes: [
      box(0.04),
      { t: 'rect', x: 0.08, y: 0.05, w: 0.84, h: 0.9, r: 0.06 },
      { t: 'rect', x: 0.2, y: 0.09, w: 0.6, h: 0.12, r: 0.3 },
    ],
  },
  {
    id: 'comoda',
    name: 'Cômoda',
    category: 'Quarto',
    widthMm: 1000,
    depthMm: 500,
    tallMm: 900,
    againstWall: true,
    keywords: ['gaveteiro', 'gavetas'],
    shapes: [box(0.03), { t: 'line', pts: [0.02, 0.9, 0.98, 0.9] }],
  },
  {
    id: 'penteadeira',
    name: 'Penteadeira',
    category: 'Quarto',
    widthMm: 1000,
    depthMm: 450,
    tallMm: 750,
    againstWall: true,
    keywords: ['espelho', 'maquiagem'],
    shapes: [
      box(0.03),
      { t: 'rect', x: 0.2, y: 0, w: 0.6, h: 0.06, accent: true },
      { t: 'line', pts: [0.3, 0.06, 0.3, 1] },
    ],
  },
  {
    id: 'escrivaninha',
    name: 'Escrivaninha',
    category: 'Quarto',
    widthMm: 900,
    depthMm: 450,
    tallMm: 750,
    againstWall: true,
    keywords: ['mesa de estudo', 'estudo', 'computador'],
    shapes: [box(0.02), { t: 'line', pts: [0.65, 0, 0.65, 1] }],
  },
  {
    id: 'recamier',
    name: 'Recamier (pé de cama)',
    category: 'Quarto',
    widthMm: 1300,
    depthMm: 450,
    tallMm: 450,
    againstWall: false,
    keywords: ['baú', 'banco', 'puff'],
    shapes: [box(0.15), { t: 'rect', x: 0.04, y: 0.12, w: 0.92, h: 0.76, r: 0.2 }],
  },
  {
    id: 'guarda-roupa-2',
    name: 'Guarda-roupa 2 portas',
    category: 'Quarto',
    widthMm: 1000,
    depthMm: 550,
    tallMm: 2000,
    againstWall: true,
    keywords: ['armário', 'solteiro', 'pequeno'],
    shapes: [
      box(0.01),
      { t: 'line', pts: [0.02, 0.5, 0.98, 0.5] },
      { t: 'line', pts: [0.5, 0, 0.5, 1] },
      { t: 'line', pts: [0.02, 0.97, 0.98, 0.97] },
    ],
  },
  // Cozinha
  {
    id: 'fogao-4',
    name: 'Fogão 4 bocas',
    category: 'Cozinha',
    widthMm: 600,
    depthMm: 600,
    tallMm: 850,
    againstWall: true,
    keywords: ['cooktop'],
    shapes: [
      box(0.04),
      { t: 'ellipse', cx: 0.28, cy: 0.27, rx: 0.15, ry: 0.15 },
      { t: 'ellipse', cx: 0.72, cy: 0.27, rx: 0.15, ry: 0.15 },
      { t: 'ellipse', cx: 0.28, cy: 0.65, rx: 0.15, ry: 0.15 },
      { t: 'ellipse', cx: 0.72, cy: 0.65, rx: 0.15, ry: 0.15 },
      { t: 'line', pts: [0, 0.88, 1, 0.88] },
    ],
  },
  {
    id: 'geladeira',
    name: 'Geladeira',
    category: 'Cozinha',
    widthMm: 700,
    depthMm: 700,
    tallMm: 1800,
    againstWall: true,
    keywords: ['refrigerador'],
    shapes: [
      box(0.04),
      { t: 'line', pts: [0, 0.86, 1, 0.86] },
      { t: 'line', pts: [0.12, 0.93, 0.4, 0.93] },
    ],
  },
  {
    id: 'pia-cuba',
    name: 'Pia com cuba',
    category: 'Cozinha',
    widthMm: 1200,
    depthMm: 600,
    tallMm: 900,
    againstWall: true,
    keywords: ['bancada'],
    shapes: [
      box(0.02),
      { t: 'rect', x: 0.55, y: 0.18, w: 0.36, h: 0.64, r: 0.12 },
      { t: 'ellipse', cx: 0.73, cy: 0.1, rx: 0.025, ry: 0.05, accent: true },
    ],
  },
  {
    id: 'mesa-4',
    name: 'Mesa 4 lugares',
    category: 'Sala de jantar',
    widthMm: 1200,
    depthMm: 1500,
    tallMm: 750,
    againstWall: false,
    keywords: ['jantar', 'cadeiras'],
    shapes: [
      { t: 'rect', x: 0.2, y: 0, w: 0.25, h: 0.18, r: 0.2 },
      { t: 'rect', x: 0.55, y: 0, w: 0.25, h: 0.18, r: 0.2 },
      { t: 'rect', x: 0.2, y: 0.82, w: 0.25, h: 0.18, r: 0.2 },
      { t: 'rect', x: 0.55, y: 0.82, w: 0.25, h: 0.18, r: 0.2 },
      { t: 'rect', x: 0, y: 0.23, w: 1, h: 0.54, r: 0.04 },
    ],
  },
  // Sala de jantar
  diningItem('mesa-2', 'Mesa 2 lugares', ['quadrada', 'pequena']),
  diningItem('mesa-6', 'Mesa 6 lugares', ['retangular']),
  diningItem('mesa-8', 'Mesa 8 lugares', ['retangular', 'grande', 'cabeceira']),
  diningItem('mesa-redonda-4', 'Mesa redonda 4 lugares', ['redonda', 'circular']),
  {
    id: 'aparador',
    name: 'Aparador',
    category: 'Sala de jantar',
    widthMm: 1400,
    depthMm: 400,
    tallMm: 850,
    againstWall: true,
    keywords: ['console'],
    shapes: [box(0.03), { t: 'line', pts: [0.03, 0.82, 0.97, 0.82] }],
  },
  {
    id: 'buffet',
    name: 'Buffet',
    category: 'Sala de jantar',
    widthMm: 1800,
    depthMm: 500,
    tallMm: 900,
    againstWall: true,
    keywords: ['balcão', 'armário', 'bufê'],
    shapes: [
      box(0.03),
      { t: 'line', pts: [0, 0.88, 1, 0.88] },
      { t: 'line', pts: [0.333, 0.88, 0.333, 1] },
      { t: 'line', pts: [0.667, 0.88, 0.667, 1] },
    ],
  },
  {
    id: 'cristaleira',
    name: 'Cristaleira',
    category: 'Sala de jantar',
    widthMm: 1000,
    depthMm: 450,
    tallMm: 1900,
    againstWall: true,
    keywords: ['louças', 'vidro', 'estante'],
    shapes: [
      box(0.03),
      { t: 'line', pts: [0, 0.86, 1, 0.86] },
      { t: 'line', pts: [0.5, 0.86, 0.5, 1] },
    ],
  },
  // Cozinha (mais)
  {
    id: 'balcao',
    name: 'Balcão (gabinete)',
    category: 'Cozinha',
    widthMm: 1200,
    depthMm: 600,
    tallMm: 900,
    againstWall: true,
    keywords: ['bancada', 'armário', 'gabinete'],
    shapes: counter(),
  },
  {
    id: 'bancada-cooktop',
    name: 'Bancada com cooktop',
    category: 'Cozinha',
    widthMm: 1200,
    depthMm: 600,
    tallMm: 900,
    againstWall: true,
    keywords: ['fogão', 'cooktop', '5 bocas'],
    shapes: [
      ...counter(),
      { t: 'rect', x: 0.22, y: 0.12, w: 0.56, h: 0.68, r: 0.06 },
      { t: 'ellipse', cx: 0.33, cy: 0.3, rx: 0.06, ry: 0.11 },
      { t: 'ellipse', cx: 0.67, cy: 0.3, rx: 0.06, ry: 0.11 },
      { t: 'ellipse', cx: 0.5, cy: 0.46, rx: 0.08, ry: 0.14 },
      { t: 'ellipse', cx: 0.33, cy: 0.62, rx: 0.06, ry: 0.11 },
      { t: 'ellipse', cx: 0.67, cy: 0.62, rx: 0.06, ry: 0.11 },
    ],
  },
  {
    id: 'torre-quente',
    name: 'Torre quente (forno e micro-ondas)',
    category: 'Cozinha',
    widthMm: 700,
    depthMm: 600,
    tallMm: 2200,
    againstWall: true,
    keywords: ['forno', 'embutido', 'micro-ondas', 'armário'],
    shapes: [
      box(0.03),
      { t: 'line', pts: [0, 0.9, 1, 0.9] },
      { t: 'line', pts: [0, 0, 1, 0.9] },
      { t: 'line', pts: [1, 0, 0, 0.9] },
    ],
  },
  {
    id: 'micro-ondas',
    name: 'Micro-ondas (sobre bancada)',
    category: 'Cozinha',
    widthMm: 500,
    depthMm: 400,
    tallMm: 300,
    againstWall: true,
    keywords: ['microondas'],
    shapes: [box(0.06), { t: 'rect', x: 0.08, y: 0.84, w: 0.6, h: 0.1, accent: true }],
  },
  {
    id: 'armario-aereo',
    name: 'Armário aéreo',
    category: 'Cozinha',
    widthMm: 1200,
    depthMm: 350,
    tallMm: 700,
    againstWall: true,
    keywords: ['suspenso', 'alto', 'parede'],
    // Cruz: convenção para o que fica acima da altura do corte da planta.
    shapes: [box(0.02), { t: 'line', pts: [0, 0, 1, 1] }, { t: 'line', pts: [1, 0, 0, 1] }],
  },
  {
    id: 'ilha',
    name: 'Ilha de cozinha',
    category: 'Cozinha',
    widthMm: 1800,
    depthMm: 900,
    tallMm: 900,
    againstWall: false,
    keywords: ['bancada', 'península', 'balcão'],
    shapes: [box(0.03), { t: 'line', pts: [0.02, 0.67, 0.98, 0.67] }],
  },
  {
    id: 'banqueta',
    name: 'Banqueta',
    category: 'Cozinha',
    widthMm: 400,
    depthMm: 400,
    tallMm: 750,
    againstWall: false,
    keywords: ['banco', 'alto', 'bar'],
    shapes: [
      { t: 'ellipse', cx: 0.5, cy: 0.5, rx: 0.5, ry: 0.5 },
      { t: 'ellipse', cx: 0.5, cy: 0.5, rx: 0.3, ry: 0.3 },
    ],
  },
  {
    id: 'lava-loucas',
    name: 'Lava-louças',
    category: 'Cozinha',
    widthMm: 600,
    depthMm: 600,
    tallMm: 850,
    againstWall: true,
    keywords: ['lava louças', 'máquina'],
    shapes: [box(0.04), { t: 'line', pts: [0, 0.9, 1, 0.9] }],
  },
  {
    id: 'geladeira-duplex',
    name: 'Geladeira duplex (inox)',
    category: 'Cozinha',
    widthMm: 900,
    depthMm: 750,
    tallMm: 1850,
    againstWall: true,
    keywords: ['refrigerador', 'side by side', 'inverse', 'french door'],
    shapes: [
      box(0.04),
      { t: 'line', pts: [0, 0.86, 1, 0.86] },
      { t: 'line', pts: [0.5, 0.86, 0.5, 1] },
    ],
  },
  // Banheiro
  {
    id: 'vaso',
    name: 'Vaso sanitário',
    category: 'Banheiro',
    widthMm: 380,
    depthMm: 650,
    tallMm: 400,
    againstWall: true,
    keywords: ['bacia', 'privada'],
    shapes: [
      { t: 'rect', x: 0.05, y: 0, w: 0.9, h: 0.3, r: 0.15 },
      { t: 'ellipse', cx: 0.5, cy: 0.62, rx: 0.46, ry: 0.37 },
      { t: 'ellipse', cx: 0.5, cy: 0.64, rx: 0.3, ry: 0.25 },
    ],
  },
  {
    id: 'lavatorio',
    name: 'Lavatório',
    category: 'Banheiro',
    widthMm: 500,
    depthMm: 450,
    tallMm: 850,
    againstWall: true,
    keywords: ['pia', 'cuba'],
    shapes: [
      box(0.2),
      { t: 'ellipse', cx: 0.5, cy: 0.55, rx: 0.36, ry: 0.32 },
      { t: 'ellipse', cx: 0.5, cy: 0.12, rx: 0.05, ry: 0.06, accent: true },
    ],
  },
  {
    id: 'box-chuveiro',
    name: 'Box com chuveiro',
    category: 'Banheiro',
    widthMm: 900,
    depthMm: 900,
    tallMm: 2100,
    againstWall: true,
    keywords: ['ducha'],
    shapes: [
      box(0),
      { t: 'line', pts: [0, 0, 1, 1] },
      { t: 'line', pts: [1, 0, 0, 1] },
      { t: 'ellipse', cx: 0.5, cy: 0.5, rx: 0.06, ry: 0.06, accent: true },
    ],
  },
  {
    id: 'banheira',
    name: 'Banheira',
    category: 'Banheiro',
    widthMm: 1700,
    depthMm: 700,
    tallMm: 550,
    againstWall: true,
    shapes: [
      box(0.06),
      { t: 'rect', x: 0.05, y: 0.12, w: 0.9, h: 0.76, r: 0.45 },
      { t: 'ellipse', cx: 0.12, cy: 0.5, rx: 0.02, ry: 0.05, accent: true },
    ],
  },
  {
    id: 'gabinete-cuba',
    name: 'Gabinete com cuba',
    category: 'Banheiro',
    widthMm: 800,
    depthMm: 450,
    tallMm: 850,
    againstWall: true,
    keywords: ['pia', 'cuba', 'bancada', 'armário'],
    shapes: [
      box(0.04),
      { t: 'rect', x: 0.25, y: 0.22, w: 0.5, h: 0.62, r: 0.3 },
      { t: 'ellipse', cx: 0.5, cy: 0.11, rx: 0.03, ry: 0.06, accent: true },
    ],
  },
  {
    id: 'bancada-2-cubas',
    name: 'Bancada com 2 cubas',
    category: 'Banheiro',
    widthMm: 1400,
    depthMm: 500,
    tallMm: 850,
    againstWall: true,
    keywords: ['pia', 'cuba', 'dupla', 'casal'],
    shapes: [
      box(0.04),
      { t: 'rect', x: 0.12, y: 0.22, w: 0.28, h: 0.6, r: 0.3 },
      { t: 'rect', x: 0.6, y: 0.22, w: 0.28, h: 0.6, r: 0.3 },
      { t: 'ellipse', cx: 0.26, cy: 0.11, rx: 0.018, ry: 0.06, accent: true },
      { t: 'ellipse', cx: 0.74, cy: 0.11, rx: 0.018, ry: 0.06, accent: true },
    ],
  },
  {
    id: 'bide',
    name: 'Bidê',
    category: 'Banheiro',
    widthMm: 380,
    depthMm: 550,
    tallMm: 400,
    againstWall: true,
    keywords: ['bide'],
    shapes: [
      { t: 'rect', x: 0.1, y: 0, w: 0.8, h: 0.14, r: 0.3 },
      { t: 'ellipse', cx: 0.5, cy: 0.56, rx: 0.48, ry: 0.42 },
      { t: 'ellipse', cx: 0.5, cy: 0.58, rx: 0.3, ry: 0.28 },
      { t: 'ellipse', cx: 0.5, cy: 0.22, rx: 0.05, ry: 0.04, accent: true },
    ],
  },
  {
    id: 'box-retangular',
    name: 'Box retangular',
    category: 'Banheiro',
    widthMm: 1200,
    depthMm: 800,
    tallMm: 2100,
    againstWall: true,
    keywords: ['chuveiro', 'ducha', 'grande'],
    shapes: [
      box(0),
      { t: 'line', pts: [0, 0, 1, 1] },
      { t: 'line', pts: [1, 0, 0, 1] },
      { t: 'ellipse', cx: 0.5, cy: 0.5, rx: 0.04, ry: 0.06, accent: true },
    ],
  },
  {
    id: 'armario-espelho',
    name: 'Armário com espelho',
    category: 'Banheiro',
    widthMm: 600,
    depthMm: 150,
    tallMm: 700,
    againstWall: true,
    keywords: ['espelheira', 'espelho', 'aéreo'],
    // Cruz: fica acima da altura do corte da planta (como o armário aéreo).
    shapes: [box(0.02), { t: 'line', pts: [0, 0, 1, 1] }, { t: 'line', pts: [1, 0, 0, 1] }],
  },
  {
    id: 'banheira-oval',
    name: 'Banheira de imersão (oval)',
    category: 'Banheiro',
    widthMm: 1600,
    depthMm: 750,
    tallMm: 600,
    againstWall: false,
    keywords: ['ofurô', 'solta', 'freestanding'],
    shapes: [
      { t: 'ellipse', cx: 0.5, cy: 0.5, rx: 0.5, ry: 0.5 },
      { t: 'ellipse', cx: 0.5, cy: 0.5, rx: 0.44, ry: 0.38 },
      { t: 'ellipse', cx: 0.82, cy: 0.5, rx: 0.02, ry: 0.04, accent: true },
    ],
  },
  // Área de serviço
  {
    id: 'tanque',
    name: 'Tanque',
    category: 'Área de serviço',
    widthMm: 600,
    depthMm: 550,
    tallMm: 850,
    againstWall: true,
    shapes: [
      box(0.04),
      { t: 'rect', x: 0.1, y: 0.15, w: 0.8, h: 0.4, r: 0.1 },
      { t: 'line', pts: [0.15, 0.68, 0.85, 0.68] },
      { t: 'line', pts: [0.15, 0.78, 0.85, 0.78] },
      { t: 'line', pts: [0.15, 0.88, 0.85, 0.88] },
    ],
  },
  {
    id: 'maquina-lavar',
    name: 'Máquina de lavar',
    category: 'Área de serviço',
    widthMm: 600,
    depthMm: 650,
    tallMm: 850,
    againstWall: true,
    keywords: ['lavadora', 'roupa'],
    shapes: [
      box(0.04),
      { t: 'line', pts: [0, 0.18, 1, 0.18] },
      { t: 'ellipse', cx: 0.5, cy: 0.58, rx: 0.32, ry: 0.3 },
    ],
  },
  // Escritório
  {
    id: 'mesa-trabalho',
    name: 'Mesa de trabalho',
    category: 'Escritório',
    widthMm: 1200,
    depthMm: 600,
    tallMm: 750,
    againstWall: true,
    keywords: ['escrivaninha'],
    shapes: [box(0.02), { t: 'rect', x: 0.35, y: 0.08, w: 0.3, h: 0.08, accent: true }],
  },
  {
    id: 'cadeira',
    name: 'Cadeira',
    category: 'Escritório',
    widthMm: 500,
    depthMm: 500,
    tallMm: 900,
    againstWall: false,
    shapes: [
      { t: 'rect', x: 0.08, y: 0.18, w: 0.84, h: 0.78, r: 0.15 },
      { t: 'rect', x: 0.05, y: 0, w: 0.9, h: 0.16, r: 0.4 },
    ],
  },
  diningItem(
    'mesa-reuniao-8',
    'Mesa de reunião 8 lugares',
    ['reunião', 'sala de reunião'],
    'Escritório',
  ),
  {
    id: 'mesa-l',
    name: 'Mesa em L',
    category: 'Escritório',
    widthMm: 1600,
    depthMm: 1400,
    tallMm: 750,
    againstWall: true,
    keywords: ['escrivaninha', 'canto', 'home office'],
    shapes: [
      { t: 'rect', x: 0, y: 0, w: 1, h: 0.43, r: 0.02 },
      { t: 'rect', x: 0, y: 0.43, w: 0.375, h: 0.57, r: 0.02 },
    ],
  },
  {
    id: 'estante-livros',
    name: 'Estante de livros',
    category: 'Escritório',
    widthMm: 1000,
    depthMm: 350,
    tallMm: 2000,
    againstWall: true,
    keywords: ['livros', 'prateleiras', 'biblioteca', 'sala'],
    shapes: [
      box(0.02),
      { t: 'line', pts: [0.5, 0, 0.5, 1] },
      { t: 'line', pts: [0.02, 0.15, 0.98, 0.15] },
    ],
  },
  {
    id: 'arquivo',
    name: 'Arquivo (4 gavetas)',
    category: 'Escritório',
    widthMm: 470,
    depthMm: 600,
    tallMm: 1300,
    againstWall: true,
    keywords: ['gaveteiro', 'pastas', 'aço'],
    shapes: [box(0.03), { t: 'line', pts: [0.02, 0.93, 0.98, 0.93] }],
  },
  {
    id: 'cadeira-giratoria',
    name: 'Cadeira giratória',
    category: 'Escritório',
    widthMm: 650,
    depthMm: 650,
    tallMm: 1100,
    againstWall: false,
    keywords: ['cadeira de escritório', 'presidente', 'rodinhas'],
    shapes: [
      { t: 'ellipse', cx: 0.5, cy: 0.55, rx: 0.48, ry: 0.44 },
      { t: 'rect', x: 0.15, y: 0.25, w: 0.7, h: 0.62, r: 0.25 },
      { t: 'rect', x: 0.18, y: 0.08, w: 0.64, h: 0.15, r: 0.4 },
    ],
  },
  {
    id: 'armario-escritorio',
    name: 'Armário alto (2 portas)',
    category: 'Escritório',
    widthMm: 900,
    depthMm: 450,
    tallMm: 1600,
    againstWall: true,
    keywords: ['armário', 'pastas', 'arquivo'],
    shapes: [
      box(0.02),
      { t: 'line', pts: [0.02, 0.93, 0.98, 0.93] },
      { t: 'line', pts: [0.5, 0.93, 0.5, 1] },
    ],
  },
  // Área externa
  {
    id: 'churrasqueira',
    name: 'Churrasqueira',
    category: 'Área externa',
    widthMm: 1000,
    depthMm: 600,
    tallMm: 2000,
    againstWall: true,
    keywords: ['grelha', 'gourmet', 'varanda'],
    shapes: [
      box(0.02),
      { t: 'rect', x: 0.12, y: 0.15, w: 0.76, h: 0.6 },
      { t: 'line', pts: [0.12, 0.3, 0.88, 0.3] },
      { t: 'line', pts: [0.12, 0.45, 0.88, 0.45] },
      { t: 'line', pts: [0.12, 0.6, 0.88, 0.6] },
    ],
  },
  diningItem(
    'mesa-jardim',
    'Mesa de jardim (redonda)',
    ['jardim', 'varanda', 'quintal'],
    'Área externa',
  ),
  {
    id: 'espreguicadeira',
    name: 'Espreguiçadeira',
    category: 'Área externa',
    widthMm: 700,
    depthMm: 1900,
    tallMm: 800,
    againstWall: false,
    keywords: ['piscina', 'sol', 'deitar'],
    shapes: [
      { t: 'rect', x: 0, y: 0, w: 1, h: 1, r: 0.1 },
      { t: 'rect', x: 0.05, y: 0.02, w: 0.9, h: 0.31, r: 0.1 },
      { t: 'line', pts: [0.05, 0.35, 0.95, 0.35] },
    ],
  },
  {
    id: 'piscina',
    name: 'Piscina retangular',
    category: 'Área externa',
    widthMm: 3000,
    depthMm: 6000,
    tallMm: 100,
    againstWall: false,
    keywords: ['água', 'lazer'],
    shapes: [
      box(0),
      { t: 'rect', x: 0.06, y: 0.03, w: 0.88, h: 0.94 },
      // Escada de degraus num canto.
      { t: 'line', pts: [0.06, 0.1, 0.35, 0.1] },
      { t: 'line', pts: [0.06, 0.17, 0.35, 0.17] },
      { t: 'line', pts: [0.35, 0.03, 0.35, 0.17] },
    ],
  },
  {
    id: 'guarda-sol',
    name: 'Guarda-sol',
    category: 'Área externa',
    widthMm: 2500,
    depthMm: 2500,
    tallMm: 2400,
    againstWall: false,
    keywords: ['ombrelone', 'sombra'],
    shapes: [circle(0.5), ...spokes(8), circle(0.03, true)],
  },
  {
    id: 'banco-jardim',
    name: 'Banco de jardim',
    category: 'Área externa',
    widthMm: 1500,
    depthMm: 600,
    tallMm: 800,
    againstWall: false,
    keywords: ['banco', 'praça', 'quintal'],
    shapes: [
      box(0.08),
      { t: 'rect', x: 0, y: 0, w: 1, h: 0.16, r: 0.3 },
      { t: 'line', pts: [0.02, 0.45, 0.98, 0.45] },
      { t: 'line', pts: [0.02, 0.72, 0.98, 0.72] },
    ],
  },
  // Decoração
  {
    id: 'tapete',
    name: 'Tapete retangular',
    category: 'Decoração',
    widthMm: 2000,
    depthMm: 3000,
    tallMm: 10,
    againstWall: false,
    keywords: ['carpete', 'passadeira'],
    shapes: [box(0.01), { t: 'rect', x: 0.04, y: 0.03, w: 0.92, h: 0.94 }],
  },
  {
    id: 'tapete-redondo',
    name: 'Tapete redondo',
    category: 'Decoração',
    widthMm: 2000,
    depthMm: 2000,
    tallMm: 10,
    againstWall: false,
    keywords: ['carpete'],
    shapes: [circle(0.5), circle(0.45)],
  },
  {
    id: 'luminaria-piso',
    name: 'Luminária de piso',
    category: 'Decoração',
    widthMm: 400,
    depthMm: 400,
    tallMm: 1700,
    againstWall: false,
    keywords: ['abajur', 'luz', 'coluna'],
    shapes: [circle(0.5), circle(0.12, true)],
  },
  {
    id: 'quadro',
    name: 'Quadro',
    category: 'Decoração',
    widthMm: 800,
    depthMm: 40,
    tallMm: 600,
    againstWall: true,
    keywords: ['pintura', 'arte', 'parede'],
    shapes: [{ t: 'rect', x: 0, y: 0, w: 1, h: 1, accent: true }],
  },
  {
    id: 'espelho-chao',
    name: 'Espelho de chão',
    category: 'Decoração',
    widthMm: 600,
    depthMm: 60,
    tallMm: 1700,
    againstWall: true,
    keywords: ['espelho', 'corpo inteiro'],
    shapes: [box(0), { t: 'line', pts: [0.06, 0.5, 0.94, 0.5] }],
  },
  {
    id: 'cortina',
    name: 'Cortina',
    category: 'Decoração',
    widthMm: 2000,
    depthMm: 150,
    tallMm: 2600,
    againstWall: true,
    keywords: ['persiana', 'janela', 'blackout'],
    shapes: [
      {
        t: 'line',
        pts: Array.from({ length: 21 }, (_, i) => [i / 20, i % 2 === 0 ? 0.25 : 0.85]).flat(),
      },
    ],
  },
  // Plantas
  {
    id: 'planta-pequena',
    name: 'Planta pequena (vaso)',
    category: 'Plantas',
    widthMm: 400,
    depthMm: 400,
    tallMm: 600,
    againstWall: false,
    keywords: ['vaso', 'verde', 'folhagem'],
    shapes: [circle(0.5), ...spokes(6, 0.45, 0.08), circle(0.06, true)],
  },
  {
    id: 'planta-grande',
    name: 'Planta grande (costela-de-adão)',
    category: 'Plantas',
    widthMm: 800,
    depthMm: 800,
    tallMm: 1400,
    againstWall: false,
    keywords: ['vaso', 'verde', 'folhagem', 'monstera'],
    shapes: [
      circle(0.5),
      ...[0, 1, 2, 3, 4].map((i): SymbolShape => {
        const a = (2 * Math.PI * i) / 5;
        return {
          t: 'ellipse',
          cx: 0.5 + 0.25 * Math.cos(a),
          cy: 0.5 + 0.25 * Math.sin(a),
          rx: 0.16,
          ry: 0.16,
        };
      }),
      circle(0.06, true),
    ],
  },
  {
    id: 'palmeira-vaso',
    name: 'Palmeira em vaso',
    category: 'Plantas',
    widthMm: 900,
    depthMm: 900,
    tallMm: 1800,
    againstWall: false,
    keywords: ['areca', 'vaso', 'verde'],
    shapes: [circle(0.5), ...spokes(10, 0.48, 0.05), circle(0.05, true)],
  },
  {
    id: 'arvore',
    name: 'Árvore',
    category: 'Plantas',
    widthMm: 3000,
    depthMm: 3000,
    tallMm: 5000,
    againstWall: false,
    keywords: ['jardim', 'quintal', 'sombra', 'copa'],
    shapes: [circle(0.5), circle(0.36), ...spokes(6, 0.36, 0.06), circle(0.04, true)],
  },
  {
    id: 'arbusto',
    name: 'Arbusto',
    category: 'Plantas',
    widthMm: 1000,
    depthMm: 1000,
    tallMm: 900,
    againstWall: false,
    keywords: ['jardim', 'cerca viva', 'moita'],
    shapes: [circle(0.5), circle(0.32)],
  },
  {
    id: 'floreira',
    name: 'Floreira (jardineira)',
    category: 'Plantas',
    widthMm: 1000,
    depthMm: 400,
    tallMm: 500,
    againstWall: true,
    keywords: ['flores', 'vaso', 'canteiro'],
    shapes: [
      box(0.04),
      { t: 'ellipse', cx: 0.2, cy: 0.5, rx: 0.12, ry: 0.3 },
      { t: 'ellipse', cx: 0.5, cy: 0.5, rx: 0.12, ry: 0.3 },
      { t: 'ellipse', cx: 0.8, cy: 0.5, rx: 0.12, ry: 0.3 },
    ],
  },
  // Garagem
  {
    id: 'carro',
    name: 'Carro (sedã)',
    category: 'Garagem',
    widthMm: 1800,
    depthMm: 4500,
    tallMm: 1450,
    againstWall: false,
    keywords: ['automóvel', 'veículo', 'sedan'],
    shapes: car(),
  },
  {
    id: 'carro-suv',
    name: 'Carro (SUV)',
    category: 'Garagem',
    widthMm: 1900,
    depthMm: 4700,
    tallMm: 1700,
    againstWall: false,
    keywords: ['automóvel', 'veículo', 'caminhonete'],
    shapes: car(),
  },
  {
    id: 'moto',
    name: 'Moto',
    category: 'Garagem',
    widthMm: 800,
    depthMm: 2100,
    tallMm: 1100,
    againstWall: false,
    keywords: ['motocicleta', 'veículo'],
    shapes: [
      { t: 'rect', x: 0.42, y: 0, w: 0.16, h: 1, r: 0.5 },
      { t: 'ellipse', cx: 0.5, cy: 0.48, rx: 0.22, ry: 0.25 },
      { t: 'line', pts: [0.05, 0.78, 0.95, 0.78] },
    ],
  },
  {
    id: 'bicicleta',
    name: 'Bicicleta',
    category: 'Garagem',
    widthMm: 600,
    depthMm: 1750,
    tallMm: 1000,
    againstWall: false,
    keywords: ['bike'],
    shapes: [
      { t: 'line', pts: [0.5, 0, 0.5, 1] },
      { t: 'line', pts: [0, 0.73, 1, 0.73] },
      { t: 'rect', x: 0.4, y: 0.28, w: 0.2, h: 0.1, r: 0.4 },
    ],
  },
  {
    id: 'vaga',
    name: 'Vaga de garagem',
    category: 'Garagem',
    widthMm: 2500,
    depthMm: 5000,
    tallMm: 10,
    againstWall: false,
    keywords: ['estacionamento', 'demarcação'],
    hitWholeBox: true,
    // Faixas pintadas no chão; a frente (y = 1) fica aberta.
    shapes: [{ t: 'line', pts: [0, 1, 0, 0, 1, 0, 1, 1] }],
  },
  {
    id: 'bancada-ferramentas',
    name: 'Bancada de ferramentas',
    category: 'Garagem',
    widthMm: 1500,
    depthMm: 600,
    tallMm: 900,
    againstWall: true,
    keywords: ['oficina', 'marcenaria', 'ferramentas'],
    shapes: [box(0.02), { t: 'rect', x: 0, y: 0, w: 1, h: 0.07, accent: true }],
  },
];

const byId = new Map(CATALOG.map((item) => [item.id, item]));

export function catalogItem(id: string): CatalogItem | undefined {
  return byId.get(id);
}

const normalize = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Itens cujo nome, categoria ou palavras-chave contêm a busca (sem acento, sem caixa). */
export function searchCatalog(query: string): CatalogItem[] {
  const q = normalize(query.trim());
  if (!q) return CATALOG;
  return CATALOG.filter((item) =>
    [item.name, item.category, ...(item.keywords ?? [])].some((t) => normalize(t).includes(q)),
  );
}
