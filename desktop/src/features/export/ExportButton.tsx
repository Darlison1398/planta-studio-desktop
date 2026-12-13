import { ImageDown } from 'lucide-react';
import { IconButton } from '@/components/ui/IconButton';
import { openExportDialog } from './exportImage';

export function ExportButton() {
  return (
    <IconButton label="Exportar imagem (Ctrl+E)" icon={ImageDown} onClick={openExportDialog} />
  );
}
