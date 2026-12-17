import { buildScene } from '@/domain/scene3d/scene';
import type { ProjectDocument } from '@/domain/model/document';
import { dataUrlBytes } from './export3dStore';
import type { Backdrop } from './theme';
import { hasWebGL, Viewer3D, type CameraView } from './viewer';

export class NoWebGLError extends Error {
  constructor() {
    super('Sem WebGL neste computador: as vistas 3D não podem ser geradas. Desmarque-as.');
  }
}

/**
 * Imagens JPEG das vistas pedidas, geradas num visualizador fora da tela (a vista 3D não
 * precisa estar aberta). Usado pela prancha em PDF (docs/sheet.md).
 */
export function renderViewImages(
  doc: ProjectDocument,
  views: readonly CameraView[],
  widthPx: number,
  heightPx: number,
  backdrop: Backdrop = 'light',
): Uint8Array<ArrayBuffer>[] {
  if (!views.length) return [];
  if (!hasWebGL()) throw new NoWebGLError();
  const host = document.createElement('div');
  host.style.cssText =
    'position:fixed;left:-100000px;top:0;width:64px;height:64px;visibility:hidden;';
  document.body.appendChild(host);
  const viewer = new Viewer3D(host);
  viewer.setBackdrop(backdrop);
  try {
    viewer.setScene(buildScene(doc));
    return views.map((v) => dataUrlBytes(viewer.renderImage(widthPx, heightPx, v, 'image/jpeg')));
  } finally {
    viewer.dispose();
    host.remove();
  }
}
