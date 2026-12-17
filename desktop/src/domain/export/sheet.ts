import type { Rect } from '../geometry/bounds';
import type { ProjectDocument } from '../model/document';
import type { SavedView } from '../model/views';
import { polygonArea } from '../rooms/polygon';
import { roomPolygon } from '../rooms/rooms';
import { formatArea } from '../units/area';
import { contentBounds } from './layout';

/*
 * Prancha em PDF (docs/sheet.md): folha A4/A3 com a planta em escala real, carimbo, quadro de
 * áreas e escala gráfica. Tudo aqui é em mm do papel (origem no canto superior esquerdo); a
 * diagramação sai como uma lista de desenhos que vira o PDF e também a prévia do diálogo.
 */

export type PaperSize = 'A4' | 'A3';
export type Orientation = 'landscape' | 'portrait';
/** Denominador da escala (50 = 1:50) ou a maior que couber. */
export type SheetScale = number | 'auto';

export interface SheetOptions {
  paper: PaperSize;
  orientation: Orientation;
  scale: SheetScale;
  dimensions: boolean;
  roomLabels: boolean;
  images: boolean;
  areaTable: boolean;
  /** Vistas 3D salvas que NÃO entram (as novas entram por padrão). */
  excludedViews: string[];
  /** Fundo das páginas de vista 3D (claro gasta menos tinta). */
  viewBackdrop: 'light' | 'dark';
}

export const DEFAULT_SHEET_OPTIONS: SheetOptions = {
  paper: 'A4',
  orientation: 'landscape',
  scale: 'auto',
  dimensions: true,
  roomLabels: true,
  images: false,
  areaTable: true,
  excludedViews: [],
  viewBackdrop: 'light',
};

/** Folha deitada (largura × altura, mm). */
export const PAPER_MM: Record<PaperSize, { width: number; height: number }> = {
  A4: { width: 297, height: 210 },
  A3: { width: 420, height: 297 },
};

/** Escalas que o usuário escolhe na lista. */
export const SHEET_SCALES = [20, 25, 50, 75, 100, 200] as const;
/** Escalas tentadas no modo automático, da maior (mais detalhe) para a menor. */
export const AUTO_SCALES = [20, 25, 50, 75, 100, 125, 150, 200, 250, 500] as const;

/** Resolução da planta no PDF (pontos por polegada). */
export const SHEET_DPI = 300;
/**
 * Resolução da cena desenhada antes de ampliar. Textos e traços da planta têm tamanho fixo em
 * px nessa cena: a 96 por polegada, 11 px saem com ~2,9 mm no papel, em qualquer escala.
 */
export const SHEET_BASE_DPI = 96;

const MARGIN = 10;
const SIDE = 70;
const STAMP_H = 52;
const STRIP_H = 56;
const GAP = 5;

export interface SheetLayout {
  page: { width: number; height: number };
  frame: Rect;
  /** Onde a planta é desenhada. */
  drawing: Rect;
  stamp: Rect;
  /** Quadro de áreas (null se desligado). */
  table: Rect | null;
}

export function sheetLayout(options: Pick<SheetOptions, 'paper' | 'orientation' | 'areaTable'>) {
  const p = PAPER_MM[options.paper];
  const page = options.orientation === 'landscape' ? p : { width: p.height, height: p.width };
  const frame = {
    x: MARGIN,
    y: MARGIN,
    width: page.width - 2 * MARGIN,
    height: page.height - 2 * MARGIN,
  };
  const right = frame.x + frame.width;
  const bottom = frame.y + frame.height;
  if (options.orientation === 'landscape') {
    // Coluna à direita: quadro de áreas em cima, carimbo embaixo.
    const colX = right - SIDE;
    return {
      page,
      frame,
      drawing: inset({ x: frame.x, y: frame.y, width: colX - frame.x, height: frame.height }),
      stamp: { x: colX, y: bottom - STAMP_H, width: SIDE, height: STAMP_H },
      table: options.areaTable
        ? { x: colX, y: frame.y, width: SIDE, height: frame.height - STAMP_H }
        : null,
    } satisfies SheetLayout;
  }
  // Faixa embaixo: quadro de áreas à esquerda, carimbo à direita.
  const stripY = bottom - STRIP_H;
  return {
    page,
    frame,
    drawing: inset({ x: frame.x, y: frame.y, width: frame.width, height: stripY - frame.y }),
    stamp: { x: right - SIDE, y: stripY, width: SIDE, height: STRIP_H },
    table: options.areaTable
      ? { x: frame.x, y: stripY, width: frame.width - SIDE, height: STRIP_H }
      : null,
  } satisfies SheetLayout;
}

function inset(r: Rect): Rect {
  return { x: r.x + GAP, y: r.y + GAP, width: r.width - 2 * GAP, height: r.height - 2 * GAP };
}

/** O desenho (mm reais) cabe na área (mm de papel) nessa escala? */
export function fitsAt(content: Rect, area: Rect, scale: number): boolean {
  return content.width / scale <= area.width && content.height / scale <= area.height;
}

/** Maior escala (menor denominador) que cabe; null se nem 1:500 cabe. */
export function autoScale(content: Rect, area: Rect): number | null {
  return AUTO_SCALES.find((s) => fitsAt(content, area, s)) ?? null;
}

export type SheetPlan =
  | { ok: true; layout: SheetLayout; scale: number; area: Rect }
  | { ok: false; reason: 'empty' | 'too-big'; suggestion: number | null; layout: SheetLayout };

/**
 * Resolve a prancha: diagramação, escala e o trecho do desenho (mm reais) que preenche a área
 * da planta, centrado no conteúdo.
 */
export function planSheet(doc: ProjectDocument, options: SheetOptions): SheetPlan {
  const layout = sheetLayout(options);
  const content = contentBounds(doc, options);
  if (!content) return { ok: false, reason: 'empty', suggestion: null, layout };
  const auto = autoScale(content, layout.drawing);
  const scale = options.scale === 'auto' ? auto : options.scale;
  if (scale === null || !fitsAt(content, layout.drawing, scale)) {
    return { ok: false, reason: 'too-big', suggestion: auto, layout };
  }
  const cx = content.x + content.width / 2;
  const cy = content.y + content.height / 2;
  const w = layout.drawing.width * scale;
  const h = layout.drawing.height * scale;
  return { ok: true, layout, scale, area: { x: cx - w / 2, y: cy - h / 2, width: w, height: h } };
}

export interface RoomArea {
  name: string;
  areaMm2: number;
}

/** Ambientes visíveis (em camadas visíveis), na ordem das camadas, com a área útil. */
export function roomAreas(doc: ProjectDocument): RoomArea[] {
  const out: RoomArea[] = [];
  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    for (const id of layer.elementIds) {
      const el = doc.elements[id];
      if (el?.type !== 'room' || !el.visible) continue;
      const areaMm2 = polygonArea(roomPolygon(doc, el));
      if (areaMm2 > 0) out.push({ name: el.name, areaMm2 });
    }
  }
  return out;
}

/* ---------- Desenhos da folha ---------- */

export type SheetOp =
  | {
      kind: 'rect';
      x: number;
      y: number;
      width: number;
      height: number;
      stroke?: number;
      fill?: string;
    }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; width: number }
  | {
      kind: 'text';
      x: number;
      /** Linha de base. */
      y: number;
      text: string;
      sizePt: number;
      bold?: boolean;
      muted?: boolean;
      align?: 'left' | 'right';
    }
  /** Uma imagem: a planta ('plan') ou uma vista 3D (o id dela). */
  | { kind: 'image'; key: string; x: number; y: number; width: number; height: number };

export const SHEET_INK = '#000000';
export const SHEET_MUTED = '#555555';
const PT_MM = 25.4 / 72;
const THIN = 0.2;
const THICK = 0.5;

/** Corta o texto para caber (estimativa: largura média de 0,55 em de Helvetica). */
export function fitText(text: string, maxWidthMm: number, sizePt: number): string {
  const max = Math.max(1, Math.floor(maxWidthMm / (sizePt * PT_MM * 0.55)));
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

export interface SheetInfo {
  projectName: string;
  /** Data já formatada (dd/mm/aaaa). */
  date: string;
  rooms: RoomArea[];
  /** Total de páginas do PDF (planta + vistas). */
  pages: number;
}

/** Tudo o que vai na folha, na ordem de desenho. */
export function sheetOps(
  plan: Extract<SheetPlan, { ok: true }>,
  options: Pick<SheetOptions, 'paper'>,
  info: SheetInfo,
): SheetOp[] {
  const { layout, scale } = plan;
  const ops: SheetOp[] = [{ kind: 'image', key: 'plan', ...layout.drawing }];
  const f = layout.frame;
  ops.push({ kind: 'rect', ...f, stroke: THICK });
  if (layout.table) ops.push(...tableOps(layout.table, info.rooms));
  ops.push(...stampOps(layout.stamp, scale, options.paper, info));
  return ops;
}

function stampOps(r: Rect, scale: number, paper: PaperSize, info: SheetInfo): SheetOp[] {
  const ops: SheetOp[] = [{ kind: 'rect', ...r, stroke: THICK }];
  const pad = 3;
  const inner = r.width - 2 * pad;
  ops.push(
    {
      kind: 'text',
      x: r.x + pad,
      y: r.y + 7,
      text: fitText(info.projectName, inner, 11),
      sizePt: 11,
      bold: true,
    },
    { kind: 'text', x: r.x + pad, y: r.y + 12, text: 'Planta baixa', sizePt: 8, muted: true },
    { kind: 'line', x1: r.x, y1: r.y + 15, x2: r.x + r.width, y2: r.y + 15, width: THIN },
  );
  const total = info.rooms.reduce((s, room) => s + room.areaMm2, 0);
  const cells: [string, string][] = [
    ['Escala', `1:${String(scale)}`],
    ['Folha', paper],
    ['Data', info.date],
    ['Área útil', info.rooms.length ? formatArea(total) : '—'],
  ];
  const cellW = r.width / 2;
  cells.forEach(([label, value], i) => {
    const x = r.x + (i % 2) * cellW + pad;
    const y = r.y + 15 + Math.floor(i / 2) * 10;
    ops.push(
      { kind: 'text', x, y: y + 3.8, text: label.toUpperCase(), sizePt: 5.5, muted: true },
      { kind: 'text', x, y: y + 8.3, text: value, sizePt: 9, bold: i === 0 },
    );
  });
  ops.push(
    { kind: 'line', x1: r.x, y1: r.y + 35, x2: r.x + r.width, y2: r.y + 35, width: THIN },
    { kind: 'line', x1: r.x + cellW, y1: r.y + 15, x2: r.x + cellW, y2: r.y + 35, width: THIN },
  );
  ops.push(...scaleBarOps(r.x + pad, r.y + 40, inner - 8, scale));
  ops.push({
    kind: 'text',
    x: r.x + r.width - pad,
    y: r.y + r.height - 2,
    text: footer(1, info.pages),
    sizePt: 5,
    muted: true,
    align: 'right',
  });
  return ops;
}

function footer(page: number, pages: number): string {
  return pages > 1 ? `Página ${String(page)} de ${String(pages)} · Planta Studio` : 'Planta Studio';
}

/* ---------- Páginas das vistas 3D (7.5b) ---------- */

/** Resolução das imagens 3D no PDF (pontos por polegada). */
export const VIEW_DPI = 200;
const VIEW_STRIP_H = 14;

/** Vistas salvas que entram no PDF, na ordem do painel. */
export function sheetViews(doc: ProjectDocument, options: Pick<SheetOptions, 'excludedViews'>) {
  const excluded = new Set(options.excludedViews);
  return doc.views.filter((v) => !excluded.has(v.id));
}

/** Página de vista: a imagem ocupa a moldura; faixa embaixo com o nome. */
export function viewPageLayout(options: Pick<SheetOptions, 'paper' | 'orientation'>) {
  const { page, frame } = sheetLayout({ ...options, areaTable: false });
  const stripY = frame.y + frame.height - VIEW_STRIP_H;
  return {
    page,
    frame,
    image: inset({ x: frame.x, y: frame.y, width: frame.width, height: stripY - frame.y }),
    strip: { x: frame.x, y: stripY, width: frame.width, height: VIEW_STRIP_H },
  };
}

/** Tamanho (px) da imagem 3D de uma página de vista. */
export function viewImageSize(
  options: Pick<SheetOptions, 'paper' | 'orientation'>,
  dpi: number = VIEW_DPI,
) {
  const { image } = viewPageLayout(options);
  const px = (mm: number) => Math.max(1, Math.round((mm * dpi) / 25.4));
  return { widthPx: px(image.width), heightPx: px(image.height) };
}

export function viewPageOps(
  options: Pick<SheetOptions, 'paper' | 'orientation'>,
  view: Pick<SavedView, 'id' | 'name'>,
  page: number,
  info: Pick<SheetInfo, 'projectName' | 'date' | 'pages'>,
): SheetOp[] {
  const { frame, image, strip } = viewPageLayout(options);
  const pad = 4;
  const right = strip.x + strip.width - pad;
  const base = strip.y + 8.8;
  return [
    { kind: 'image', key: view.id, ...image },
    { kind: 'rect', ...frame, stroke: THICK },
    { kind: 'line', x1: strip.x, y1: strip.y, x2: right + pad, y2: strip.y, width: THIN },
    {
      kind: 'text',
      x: strip.x + pad,
      y: base,
      text: fitText(view.name, strip.width / 2 - pad, 11),
      sizePt: 11,
      bold: true,
    },
    {
      kind: 'text',
      x: right,
      y: base - 2,
      text: fitText(`${info.projectName} · Vista 3D · ${info.date}`, strip.width / 2 - pad, 8),
      sizePt: 8,
      align: 'right',
    },
    {
      kind: 'text',
      x: right,
      y: base + 2.6,
      text: footer(page, info.pages),
      sizePt: 5,
      muted: true,
      align: 'right',
    },
  ];
}

/** Passos possíveis de um segmento da escala gráfica (m). */
const BAR_STEPS_M = [0.25, 0.5, 1, 2, 5, 10, 20, 50];

/**
 * Escala gráfica: segmentos alternados preto/branco de um passo "redondo", com "0" e o total.
 * Serve para conferir a escala com uma régua na folha impressa.
 */
export function scaleBar(
  maxWidthMm: number,
  scale: number,
): { stepM: number; segments: number; segmentMm: number } {
  const mmPerM = 1000 / scale;
  const stepM = BAR_STEPS_M.find((s) => s * mmPerM >= 8) ?? 50;
  const segmentMm = stepM * mmPerM;
  const segments = Math.max(1, Math.min(5, Math.floor(maxWidthMm / segmentMm)));
  return { stepM, segments, segmentMm };
}

function scaleBarOps(x: number, y: number, maxWidth: number, scale: number): SheetOp[] {
  const { stepM, segments, segmentMm } = scaleBar(maxWidth, scale);
  const ops: SheetOp[] = [];
  const h = 1.6;
  for (let i = 0; i < segments; i++) {
    ops.push({
      kind: 'rect',
      x: x + i * segmentMm,
      y,
      width: segmentMm,
      height: h,
      stroke: THIN,
      ...(i % 2 === 0 ? { fill: SHEET_INK } : {}),
    });
  }
  const meters = (m: number) => `${m.toLocaleString('pt-BR')} m`;
  ops.push(
    { kind: 'text', x, y: y + h + 3.5, text: '0', sizePt: 6 },
    {
      kind: 'text',
      x: x + segments * segmentMm,
      y: y + h + 3.5,
      text: meters(stepM * segments),
      sizePt: 6,
      align: 'right',
    },
  );
  if (segments > 2) {
    ops.push({
      kind: 'text',
      x: x + segmentMm - 1,
      y: y + h + 3.5,
      text: meters(stepM),
      sizePt: 6,
    });
  }
  return ops;
}

const ROW_MM = 4.6;

function tableOps(r: Rect, rooms: RoomArea[]): SheetOp[] {
  const ops: SheetOp[] = [{ kind: 'rect', ...r, stroke: THICK }];
  const pad = 3;
  const right = r.x + r.width - pad;
  ops.push(
    { kind: 'text', x: r.x + pad, y: r.y + 6, text: 'QUADRO DE ÁREAS', sizePt: 7.5, bold: true },
    { kind: 'line', x1: r.x, y1: r.y + 8.5, x2: r.x + r.width, y2: r.y + 8.5, width: THIN },
  );
  if (!rooms.length) {
    ops.push({
      kind: 'text',
      x: r.x + pad,
      y: r.y + 13,
      text: 'Nenhum ambiente.',
      sizePt: 7.5,
      muted: true,
    });
    return ops;
  }
  // Cabem quantas linhas, deixando lugar para o total (e para "+ N ambientes" se faltar).
  const room = Math.floor((r.height - 8.5 - 2 - ROW_MM - 2) / ROW_MM);
  const shown = rooms.length <= room ? rooms : rooms.slice(0, Math.max(0, room - 1));
  const nameWidth = r.width - 2 * pad - 22;
  let y = r.y + 8.5 + ROW_MM;
  for (const item of shown) {
    ops.push(
      { kind: 'text', x: r.x + pad, y, text: fitText(item.name, nameWidth, 7.5), sizePt: 7.5 },
      { kind: 'text', x: right, y, text: formatArea(item.areaMm2), sizePt: 7.5, align: 'right' },
    );
    y += ROW_MM;
  }
  const rest = rooms.slice(shown.length);
  if (rest.length) {
    const restArea = rest.reduce((s, i) => s + i.areaMm2, 0);
    ops.push(
      {
        kind: 'text',
        x: r.x + pad,
        y,
        text: `+ ${String(rest.length)} ${rest.length === 1 ? 'ambiente' : 'ambientes'}`,
        sizePt: 7.5,
        muted: true,
      },
      {
        kind: 'text',
        x: right,
        y,
        text: formatArea(restArea),
        sizePt: 7.5,
        align: 'right',
        muted: true,
      },
    );
    y += ROW_MM;
  }
  const total = rooms.reduce((s, i) => s + i.areaMm2, 0);
  const lineY = y - ROW_MM + 1.6;
  ops.push(
    { kind: 'line', x1: r.x + pad, y1: lineY, x2: right, y2: lineY, width: THIN },
    { kind: 'text', x: r.x + pad, y: lineY + ROW_MM - 0.6, text: 'Total', sizePt: 7.5, bold: true },
    {
      kind: 'text',
      x: right,
      y: lineY + ROW_MM - 0.6,
      text: formatArea(total),
      sizePt: 7.5,
      bold: true,
      align: 'right',
    },
  );
  return ops;
}

/** Nome sugerido: "Projeto - Planta.pdf", sem caracteres problemáticos. */
export function sheetFileName(projectName: string): string {
  const stem = projectName.replace(/[\\/:*?"<>|\p{Cc}]/gu, '').trim() || 'planta';
  return `${stem} - Planta.pdf`;
}

/** Data no carimbo: dd/mm/aaaa. */
export function sheetDate(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(date.getDate())}/${two(date.getMonth() + 1)}/${String(date.getFullYear())}`;
}
