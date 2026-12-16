import { FileText } from 'lucide-react';
import { IconButton } from '@/components/ui/IconButton';
import { openSheetDialog } from './sheetStore';

export function SheetButton() {
  return <IconButton label="Exportar PDF (Ctrl+P)" icon={FileText} onClick={openSheetDialog} />;
}
