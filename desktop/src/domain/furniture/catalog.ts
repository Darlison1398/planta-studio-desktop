/*
 * Catálogo embutido de móveis (docs/furniture.md). Desenhos originais, feitos de formas simples
 * numa caixa normalizada: x de 0 a 1 na largura, y de 0 a 1 na profundidade, com as COSTAS em
 * y = 0 (o lado que encosta na parede). Escalam para as medidas reais de cada móvel.
 */

export type SymbolShape =
  /** Retângulo; `r` = raio dos cantos como fração do menor lado. `accent`: cheio, na cor do traço. */
  | { t: 'rect'; x: number; y: number; w: number; h: number; r?: number; accent?: boolean }
  | { t: 'ellipse'; cx: number; cy: number; rx: number; ry: number; accent?: boolean }
  /** Linha aberta: pares x, y. */
  | { t: 'line'; pts: number[] };

export type FurnitureCategory =
  'Sala' | 'Quarto' | 'Cozinha' | 'Banheiro' | 'Área de serviço' | 'Escritório';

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
}

export const CATEGORIES: FurnitureCategory[] = [
  'Sala',
  'Quarto',
  'Cozinha',
  'Banheiro',
  'Área de serviço',
  'Escritório',
];

const box = (r = 0.04): SymbolShape => ({ t: 'rect', x: 0, y: 0, w: 1, h: 1, r });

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
    category: 'Cozinha',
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
