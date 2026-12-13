import { Image as KonvaImage, Rect } from 'react-konva';
import type { ImageElement } from '@/domain/model/elements';
import { useAssetStore } from '@/stores/assetStore';
import { useElementInteraction } from '../../selection/useElementInteraction';
import { useContentTheme } from '../contentTheme';

/** Desenha um ImageElement. x/y do domínio são o centro: offset desloca a origem do nó para lá. */
export function ImageNode({ element }: { element: ImageElement }) {
  const theme = useContentTheme();
  const asset = useAssetStore((s) => s.images[element.assetId]);
  const interaction = useElementInteraction(element);
  const { transform, widthMm, heightMm } = element;
  const common = {
    ...interaction,
    x: transform.x,
    y: transform.y,
    rotation: transform.rotationDeg,
    width: widthMm,
    height: heightMm,
    offsetX: widthMm / 2,
    offsetY: heightMm / 2,
    visible: element.visible,
    listening: !element.locked,
  };

  if (!asset) {
    // Arquivo indisponível (ex.: projeto reaberto sem o asset): mostra onde a imagem estaria.
    return (
      <Rect
        {...common}
        stroke={theme.missingAsset}
        strokeWidth={1}
        strokeScaleEnabled={false}
        dash={[6, 4]}
      />
    );
  }

  return <KonvaImage {...common} image={asset.image} opacity={element.opacity} />;
}
