import type Konva from 'konva';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { Group, Layer, Line, Rect, Stage } from 'react-konva';
import type { Rect as Area } from '@/domain/geometry/bounds';
import {
  exportArea,
  exportLayout,
  JPEG_QUALITY,
  type ExportLayout,
  type ExportOptions,
} from '@/domain/export/layout';
import type { ProjectDocument } from '@/domain/model/document';
import { DocumentContent } from '@/features/editor/canvas/ContentLayer';
import {
  BACKGROUNDS,
  ContentThemeContext,
  editorContentTheme,
  printContentTheme,
} from '@/features/editor/canvas/contentTheme';

const GRID_COLORS = { print: 'rgba(0, 0, 0, 0.08)', editor: 'rgba(255, 255, 255, 0.07)' };

/** Linhas da grade (mm) cobrindo a área; passo maior se ficariam densas demais. */
function gridLines(area: { x: number; y: number; width: number; height: number }, gridMm: number) {
  let step = gridMm;
  while (Math.max(area.width, area.height) / step > 200) step *= 10;
  const lines: number[][] = [];
  for (let x = Math.ceil(area.x / step) * step; x <= area.x + area.width; x += step) {
    lines.push([x, area.y, x, area.y + area.height]);
  }
  for (let y = Math.ceil(area.y / step) * step; y <= area.y + area.height; y += step) {
    lines.push([area.x, y, area.x + area.width, y]);
  }
  return lines;
}

export class NothingToExportError extends Error {
  constructor() {
    super('Nada para exportar: o desenho está vazio (ou só tem camadas ocultas).');
  }
}

/**
 * Desenha o documento fora da tela (Stage oculto) e devolve a imagem codificada. Usa o mesmo
 * desenho do canvas (DocumentContent), no tema escolhido.
 */
export async function renderPlan(
  doc: ProjectDocument,
  options: ExportOptions,
  /** Lado maior em px (prévia); padrão: o tamanho escolhido. */
  longSidePx?: number,
): Promise<RenderedImage> {
  const area = exportArea(doc, options);
  if (!area) throw new NothingToExportError();
  return renderArea(doc, area, exportLayout(area, longSidePx ?? options.size), options);
}

export interface RenderedImage {
  bytes: Uint8Array<ArrayBuffer>;
  widthPx: number;
  heightPx: number;
}

/** Cena base: tamanho (px), escala (px por mm) e ampliação até o tamanho final. */
export type RenderLayout = Pick<
  ExportLayout,
  'baseWidth' | 'baseHeight' | 'scale' | 'pixelRatio' | 'widthPx' | 'heightPx'
>;

/** Desenha o trecho `area` (mm) do documento com a escala e o tamanho dados. */
export async function renderArea(
  doc: ProjectDocument,
  area: Area,
  layout: RenderLayout,
  options: Pick<
    ExportOptions,
    'format' | 'theme' | 'grid' | 'images' | 'dimensions' | 'roomLabels'
  >,
): Promise<RenderedImage> {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-100000px;top:0;visibility:hidden;';
  document.body.appendChild(host);
  const root = createRoot(host);
  let stage: Konva.Stage | null = null;
  try {
    flushSync(() => {
      root.render(
        <ContentThemeContext.Provider
          value={options.theme === 'print' ? printContentTheme : editorContentTheme}
        >
          <Stage
            ref={(s) => {
              stage = s;
            }}
            width={layout.baseWidth}
            height={layout.baseHeight}
            listening={false}
          >
            <Layer listening={false}>
              <Rect
                width={layout.baseWidth}
                height={layout.baseHeight}
                fill={BACKGROUNDS[options.theme]}
              />
              <Group
                x={-area.x * layout.scale}
                y={-area.y * layout.scale}
                scaleX={layout.scale}
                scaleY={layout.scale}
              >
                {options.grid &&
                  gridLines(area, doc.settings.gridMm).map((points, i) => (
                    <Line
                      key={i}
                      points={points}
                      stroke={GRID_COLORS[options.theme]}
                      strokeWidth={1}
                      strokeScaleEnabled={false}
                    />
                  ))}
                <DocumentContent
                  document={doc}
                  scale={layout.scale}
                  options={{
                    images: options.images,
                    dimensions: options.dimensions,
                    roomLabels: options.roomLabels,
                  }}
                />
              </Group>
            </Layer>
          </Stage>
        </ContentThemeContext.Provider>,
      );
    });
    const ready = stage as Konva.Stage | null;
    if (!ready) throw new Error('Falha ao montar a cena da exportação');
    ready.draw();
    const blob = (await ready.toBlob({
      mimeType: options.format === 'png' ? 'image/png' : 'image/jpeg',
      quality: JPEG_QUALITY,
      pixelRatio: layout.pixelRatio,
    })) as Blob | null;
    if (!blob) throw new Error('O navegador não conseguiu gerar a imagem');
    return {
      bytes: new Uint8Array(await blob.arrayBuffer()),
      widthPx: layout.widthPx,
      heightPx: layout.heightPx,
    };
  } finally {
    root.unmount();
    host.remove();
  }
}
