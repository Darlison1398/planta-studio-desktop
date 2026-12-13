import { useMemo } from 'react';
import type { ProjectDocument } from '@/domain/model/document';
import type { Id } from '@/domain/model/primitives';
import { isSelectable } from '@/domain/model/queries';
import { useDocumentStore } from '@/stores/documentStore';
import { useSelectionStore } from '@/stores/selectionStore';

/** Seleção válida para o documento: ignora ids removidos, ocultos ou bloqueados. */
export function effectiveSelection(doc: ProjectDocument, selectedIds: readonly Id[]): Id[] {
  return selectedIds.filter((id) => isSelectable(doc, id));
}

export function getSelection(): Id[] {
  return effectiveSelection(
    useDocumentStore.getState().document,
    useSelectionStore.getState().selectedIds,
  );
}

export function useSelection(): Id[] {
  const document = useDocumentStore((s) => s.document);
  const selectedIds = useSelectionStore((s) => s.selectedIds);
  return useMemo(() => effectiveSelection(document, selectedIds), [document, selectedIds]);
}
