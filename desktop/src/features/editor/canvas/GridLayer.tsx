import type { Context } from 'konva/lib/Context';
import { useCallback } from 'react';
import { Layer, Shape } from 'react-konva';
import { gridSpacing } from '../viewport/grid';
import type { Size, Viewport } from '../viewport/viewport';
import { canvasTheme } from './canvasTheme';

interface GridLayerProps {
  size: Size;
  viewport: Viewport;
}

/** Linha nítida: alinha ao centro do pixel para traços de 1 px. */
const crisp = (value: number) => Math.round(value) + 0.5;

/**
 * Desenha só as linhas visíveis de um nível da grade, em coordenadas de tela.
 * `skipEvery`: pula linhas que coincidem com o nível maior (desenhadas por ele).
 */
function strokeLines(
  ctx: Context,
  size: Size,
  vp: Viewport,
  stepMm: number,
  color: string,
  skipEvery?: number,
) {
  const stepPx = stepMm * vp.scale;
  ctx.beginPath();
  for (let i = Math.ceil(-vp.x / stepPx); vp.x + i * stepPx <= size.width; i++) {
    if (skipEvery && i % skipEvery === 0) continue;
    const x = crisp(vp.x + i * stepPx);
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size.height);
  }
  for (let j = Math.ceil(-vp.y / stepPx); vp.y + j * stepPx <= size.height; j++) {
    if (skipEvery && j % skipEvery === 0) continue;
    const y = crisp(vp.y + j * stepPx);
    ctx.moveTo(0, y);
    ctx.lineTo(size.width, y);
  }
  ctx.setAttr('strokeStyle', color);
  ctx.setAttr('lineWidth', 1);
  ctx.stroke();
}

/**
 * Grade de referência e eixos da origem. Um único Shape desenhado em tela,
 * em uma Layer sem eventos, para custar pouco mesmo com muitos redesenhos.
 */
export function GridLayer({ size, viewport }: GridLayerProps) {
  const draw = useCallback(
    (ctx: Context) => {
      const { minorMm, majorMm } = gridSpacing(viewport.scale);
      strokeLines(ctx, size, viewport, minorMm, canvasTheme.gridMinor, majorMm / minorMm);
      strokeLines(ctx, size, viewport, majorMm, canvasTheme.gridMajor);

      ctx.beginPath();
      ctx.moveTo(crisp(viewport.x), 0);
      ctx.lineTo(crisp(viewport.x), size.height);
      ctx.moveTo(0, crisp(viewport.y));
      ctx.lineTo(size.width, crisp(viewport.y));
      ctx.setAttr('strokeStyle', canvasTheme.axis);
      ctx.stroke();
    },
    [size, viewport],
  );

  return (
    <Layer listening={false}>
      <Shape sceneFunc={draw} />
    </Layer>
  );
}
