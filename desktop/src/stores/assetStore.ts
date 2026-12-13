import { create } from 'zustand';
import type { ImageMime } from '@/domain/images/imageFile';
import type { Id } from '@/domain/model/primitives';

/**
 * Imagem carregada nesta sessão. Os ImageElements do documento a referenciam pelo id.
 * Os bytes originais ficam no repositório do projeto; aqui fica só a imagem decodificada.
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
  /** Esquece as imagens carregadas (ao trocar de projeto). */
  clear: () => void;
}

export const useAssetStore = create<AssetState>()((set, get) => ({
  images: {},
  registerImage: (asset) => {
    set((state) => ({ images: { ...state.images, [asset.id]: asset } }));
  },
  clear: () => {
    for (const asset of Object.values(get().images)) {
      if (asset.image.src.startsWith('blob:')) URL.revokeObjectURL(asset.image.src);
    }
    set({ images: {} });
  },
}));
