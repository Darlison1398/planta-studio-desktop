import { Line } from 'react-konva';
import type { WallElement } from '@/domain/model/elements';
import type { Point } from '@/domain/model/primitives';
import { canvasTheme } from '../canvasTheme';

/*
 * Paredes em duas passadas (por camada): primeiro o traço de todas, depois o preenchimento de
 * todas por cima. O preenchimento cobre a metade interna do traço e as costuras entre paredes
 * vizinhas; sobra só a borda externa do conjunto, como numa planta. O preenchimento leva um traço
 * fino da própria cor para esconder o antisserrilhado entre paredes vizinhas.
 */

/** Traço da 1ª passada (px de tela): o da 2ª cobre 1 px, sobra 1 px de borda visível. */
const OUTLINE_PX = 3;
const SEAM_PX = 1;

const flat = (outline: Point[]) => outline.flatMap((p) => [p.x, p.y]);

/** 1ª passada: contorno (só a metade externa fica visível). */
export function WallStroke({ element, outline }: { element: WallElement; outline: Point[] }) {
  return (
    <Line
      points={flat(outline)}
      closed
      visible={element.visible}
      stroke={canvasTheme.wallStroke}
      strokeWidth={OUTLINE_PX}
      strokeScaleEnabled={false}
      // Arredondado: a esquadria do traço passaria da ponta nos cantos externos.
      lineJoin="round"
      perfectDrawEnabled={false}
      listening={false}
    />
  );
}

/** 2ª passada: preenchimento. */
export function WallNode({ element, outline }: { element: WallElement; outline: Point[] }) {
  return (
    <Line
      id={element.id}
      name="wall"
      points={flat(outline)}
      closed
      visible={element.visible}
      fill={canvasTheme.wallFill}
      stroke={canvasTheme.wallFill}
      strokeWidth={SEAM_PX}
      strokeScaleEnabled={false}
      lineJoin="miter"
      perfectDrawEnabled={false}
      // Até a 4.1b paredes não são selecionáveis.
      listening={false}
    />
  );
}
