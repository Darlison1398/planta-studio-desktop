import { describe, expect, it } from 'vitest';
import { image3dFileName, image3dSize } from './image3d';

describe('imagem da vista 3D', () => {
  it('tamanho pela proporção, lado maior fixo', () => {
    expect(image3dSize('16:9', 'fullhd')).toEqual({ widthPx: 1920, heightPx: 1080 });
    expect(image3dSize('16:9', '4k')).toEqual({ widthPx: 3840, heightPx: 2160 });
    expect(image3dSize('4:3', 'fullhd')).toEqual({ widthPx: 1920, heightPx: 1440 });
    expect(image3dSize('1:1', 360)).toEqual({ widthPx: 360, heightPx: 360 });
  });

  it('nome do arquivo com o projeto e a vista', () => {
    expect(image3dFileName('Casa', null, 'png')).toBe('Casa - 3D.png');
    expect(image3dFileName('Casa/nova', 'Sala: sofá', 'jpeg')).toBe('Casanova - Sala sofá.jpg');
    expect(image3dFileName('  ', '', 'png')).toBe('planta - 3D.png');
  });
});
