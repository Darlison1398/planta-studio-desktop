import { ImagePlus } from 'lucide-react';
import { useRef, useState } from 'react';
import { IconButton } from '@/components/ui/IconButton';
import { importImage } from './importImage';

const ACCEPT = 'image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp';

/** Abre o seletor de arquivos do sistema e importa a imagem escolhida. */
export function ImportImageButton() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isImporting, setIsImporting] = useState(false);

  const onFileChosen = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    // Limpa a escolha para permitir importar o mesmo arquivo de novo.
    input.value = '';
    if (!file) return;
    setIsImporting(true);
    try {
      await importImage(file);
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <>
      <IconButton
        label={isImporting ? 'Importando imagem…' : 'Importar imagem (PNG, JPG, WEBP)'}
        icon={ImagePlus}
        tooltipSide="right"
        disabled={isImporting}
        onClick={() => inputRef.current?.click()}
      />
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        hidden
        data-testid="image-file-input"
        onChange={(e) => {
          void onFileChosen(e.currentTarget);
        }}
      />
    </>
  );
}
