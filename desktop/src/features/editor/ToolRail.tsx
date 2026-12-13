import { ImportImageButton } from '@/features/image-import/ImportImageButton';

/** Barra de ferramentas à esquerda. Cada ferramenta entra quando estiver implementada. */
export function ToolRail() {
  return (
    <nav
      aria-label="Ferramentas"
      className="flex w-11 shrink-0 flex-col items-center gap-1 border-r border-line bg-panel py-2"
    >
      <ImportImageButton />
    </nav>
  );
}
