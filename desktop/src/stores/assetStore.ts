import { create } from 'zustand';
import type { ImageMime } from '@/domain/images/imageFile';
import type { Id } from '@/domain/model/primitives';

/**
 * Imagem carregada nesta sessão. Os ImageElements do documento a referenciam pelo id.
 * Até a Fase 3, os bytes vivem só em memória; depois serão copiados para $APPDATA.
 */
export interface LoadedImageAsset {
  id: Id;
  fileName: string;
  mime: ImageMime;
  sizeBytes: number;
  widthPx: number;
  heightPx: number;
  /** Imagem decodificada, pronta para o Konva desenhar. */
  image: HTMLImageElement;
}

interface AssetState {
  images: Record<Id, LoadedImageAsset>;
  registerImage: (asset: LoadedImageAsset) => void;
}

export const useAssetStore = create<AssetState>()((set) => ({
  images: {},
  registerImage: (asset) => {
    set((state) => ({ images: { ...state.images, [asset.id]: asset } }));
  },
}));
