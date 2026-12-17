import {
  PDFDocument,
  rgb,
  StandardFonts,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from 'pdf-lib';
import { renderViewImages } from '@/features/view3d/renderViews';
import type { ProjectDocument } from '@/domain/model/document';
import {
  planSheet,
  SHEET_BASE_DPI,
  SHEET_DPI,
  SHEET_INK,
  SHEET_MUTED,
  sheetOps,
  sheetViews,
  viewImageSize,
  viewPageOps,
  type SheetInfo,
  type SheetOp,
  type SheetOptions,
  type SheetPlan,
} from '@/domain/export/sheet';
import { renderArea, type RenderedImage } from '@/features/export/renderPlan';

const MM_PT = 72 / 25.4;
const ORIENTATION = { landscape: 'deitada', portrait: 'em pé' } as const;

export class SheetError extends Error {}

/** Por que a prancha não sai, em texto para o usuário; null se sai. */
export function sheetProblem(plan: SheetPlan, options: SheetOptions): string | null {
  if (plan.ok) return null;
  if (plan.reason === 'empty') return 'O desenho está vazio (ou só tem camadas ocultas).';
  const sheet = `${options.paper} ${ORIENTATION[options.orientation]}`;
  const head =
    options.scale === 'auto'
      ? `O desenho não cabe numa ${sheet} nem em 1:500.`
      : `Em 1:${String(options.scale)} o desenho não cabe numa ${sheet}.`;
  return plan.suggestion ? `${head} Cabe em 1:${String(plan.suggestion)}.` : head;
}

/** A planta no trecho e na escala da prancha, em `dpi` (texto e traços em tamanho de papel). */
export function renderSheetPlan(
  doc: ProjectDocument,
  plan: Extract<SheetPlan, { ok: true }>,
  options: SheetOptions,
  dpi: number,
): Promise<RenderedImage> {
  const basePxPerMm = SHEET_BASE_DPI / 25.4;
  const { drawing } = plan.layout;
  const baseWidth = Math.max(1, Math.round(drawing.width * basePxPerMm));
  const baseHeight = Math.max(1, Math.round(drawing.height * basePxPerMm));
  const pixelRatio = dpi / SHEET_BASE_DPI;
  return renderArea(
    doc,
    plan.area,
    {
      baseWidth,
      baseHeight,
      scale: basePxPerMm / plan.scale,
      pixelRatio,
      widthPx: Math.round(baseWidth * pixelRatio),
      heightPx: Math.round(baseHeight * pixelRatio),
    },
    {
      format: 'png',
      theme: 'print',
      grid: false,
      images: options.images,
      dimensions: options.dimensions,
      roomLabels: options.roomLabels,
    },
  );
}

function hexColor(hex: string) {
  const n = Number.parseInt(hex.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** As fontes padrão do PDF só têm o alfabeto latino (WinAnsi): o resto vira "?". */
const charsets = new WeakMap<PDFFont, Set<number>>();
function encodable(font: PDFFont, text: string): string {
  let set = charsets.get(font);
  if (!set) {
    set = new Set(font.getCharacterSet());
    charsets.set(font, set);
  }
  const known = set;
  return text.replace(/./gsu, (c) => (known.has(c.codePointAt(0) ?? 0) ? c : '?'));
}

function drawOp(
  page: PDFPage,
  op: SheetOp,
  fonts: { regular: PDFFont; bold: PDFFont },
  images: ReadonlyMap<string, PDFImage>,
) {
  const H = page.getHeight();
  const X = (mm: number) => mm * MM_PT;
  const Y = (mm: number) => H - mm * MM_PT;
  switch (op.kind) {
    case 'image': {
      const image = images.get(op.key);
      if (!image) return;
      page.drawImage(image, {
        x: X(op.x),
        y: Y(op.y + op.height),
        width: X(op.width),
        height: X(op.height),
      });
      return;
    }
    case 'rect':
      page.drawRectangle({
        x: X(op.x),
        y: Y(op.y + op.height),
        width: X(op.width),
        height: X(op.height),
        ...(op.fill ? { color: hexColor(op.fill) } : {}),
        ...(op.stroke ? { borderWidth: X(op.stroke), borderColor: hexColor(SHEET_INK) } : {}),
      });
      return;
    case 'line':
      page.drawLine({
        start: { x: X(op.x1), y: Y(op.y1) },
        end: { x: X(op.x2), y: Y(op.y2) },
        thickness: X(op.width),
        color: hexColor(SHEET_INK),
      });
      return;
    case 'text': {
      const font = op.bold ? fonts.bold : fonts.regular;
      const text = encodable(font, op.text);
      const width = font.widthOfTextAtSize(text, op.sizePt);
      page.drawText(text, {
        x: X(op.x) - (op.align === 'right' ? width : 0),
        y: Y(op.y),
        size: op.sizePt,
        font,
        color: hexColor(op.muted ? SHEET_MUTED : SHEET_INK),
      });
      return;
    }
  }
}

/**
 * Gera a prancha em PDF: a planta na primeira página e uma página por vista 3D escolhida.
 * `info.pages` deve contar as duas coisas (ver sheetPages).
 */
export async function buildSheetPdf(
  doc: ProjectDocument,
  options: SheetOptions,
  info: SheetInfo,
): Promise<{ bytes: Uint8Array<ArrayBuffer>; scale: number; pages: number }> {
  const plan = planSheet(doc, options);
  if (!plan.ok) throw new SheetError(sheetProblem(plan, options) ?? 'Prancha inválida');
  const image = await renderSheetPlan(doc, plan, options, SHEET_DPI);
  const views = sheetViews(doc, options);
  const size = viewImageSize(options);
  const viewImages = renderViewImages(
    doc,
    views,
    size.widthPx,
    size.heightPx,
    options.viewBackdrop,
  );

  const pdf = await PDFDocument.create();
  pdf.setTitle(`${info.projectName} - Planta`);
  pdf.setCreator('Planta Studio');
  pdf.setProducer('Planta Studio');
  const page = pdf.addPage([plan.layout.page.width * MM_PT, plan.layout.page.height * MM_PT]);
  const fonts = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
  };
  const images = new Map<string, PDFImage>([['plan', await pdf.embedPng(image.bytes)]]);
  for (const op of sheetOps(plan, options, info)) drawOp(page, op, fonts, images);
  for (const [i, view] of views.entries()) {
    const bytes = viewImages[i];
    if (bytes) images.set(view.id, await pdf.embedJpg(bytes));
    const viewPage = pdf.addPage([plan.layout.page.width * MM_PT, plan.layout.page.height * MM_PT]);
    for (const op of viewPageOps(options, view, i + 2, info)) drawOp(viewPage, op, fonts, images);
  }
  const saved = await pdf.save();
  return { bytes: new Uint8Array(saved), scale: plan.scale, pages: 1 + views.length };
}
