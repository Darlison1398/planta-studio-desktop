import { ChevronDown, ChevronUp, Eye, EyeOff, Lock, LockOpen, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  layerLockChanged,
  layerMoved,
  layerRemoved,
  layerRenamed,
  layerVisibilityChanged,
} from '@/domain/commands/commands';
import type { Layer } from '@/domain/model/document';
import type { Id } from '@/domain/model/primitives';
import { elementLabel, isSelectable } from '@/domain/model/queries';
import { IconButton } from '@/components/ui/IconButton';
import { useDocumentStore } from '@/stores/documentStore';
import { useSelectionStore } from '@/stores/selectionStore';
import { RenameInput } from './RenameInput';

interface LayerRowProps {
  layer: Layer;
  /** Posição real na pilha (0 = fundo). */
  index: number;
  layerCount: number;
  selection: readonly Id[];
}

export function LayerRow({ layer, index, layerCount, selection }: LayerRowProps) {
  const execute = useDocumentStore((s) => s.execute);
  const elements = useDocumentStore((s) => s.document.elements);
  const [isRenaming, setIsRenaming] = useState(false);

  /** Seleciona o que pode ser selecionado na camada (Shift acrescenta). */
  const selectContents = (additive: boolean) => {
    const doc = useDocumentStore.getState().document;
    const ids = layer.elementIds.filter((id) => isSelectable(doc, id));
    const store = useSelectionStore.getState();
    if (additive) store.add(ids);
    else store.setSelection(ids);
  };

  const selectElement = (id: Id, additive: boolean) => {
    if (!isSelectable(useDocumentStore.getState().document, id)) return;
    const store = useSelectionStore.getState();
    if (additive) store.toggle(id);
    else store.setSelection([id]);
  };

  return (
    <li aria-label={`Camada ${layer.name}`} className="flex flex-col">
      <div
        className={`group flex h-7 items-center gap-0.5 rounded pr-1 hover:bg-hover ${
          layer.visible ? '' : 'opacity-50'
        }`}
      >
        <IconButton
          compact
          label={layer.visible ? `Ocultar camada ${layer.name}` : `Mostrar camada ${layer.name}`}
          icon={layer.visible ? Eye : EyeOff}
          tooltipSide="left"
          onClick={() => {
            execute(layerVisibilityChanged(layer, !layer.visible));
          }}
        />
        <IconButton
          compact
          label={
            layer.locked ? `Desbloquear camada ${layer.name}` : `Bloquear camada ${layer.name}`
          }
          icon={layer.locked ? Lock : LockOpen}
          pressed={layer.locked}
          tooltipSide="left"
          onClick={() => {
            execute(layerLockChanged(layer, !layer.locked));
          }}
        />
        {isRenaming ? (
          <RenameInput
            label={`Novo nome da camada ${layer.name}`}
            initial={layer.name}
            onClose={() => {
              setIsRenaming(false);
            }}
            onCommit={(text) => {
              const name = text.trim();
              if (!name) return 'O nome não pode ficar vazio.';
              if (name.length > 100) return 'Use no máximo 100 caracteres.';
              execute(layerRenamed(layer, name));
              return null;
            }}
          />
        ) : (
          <button
            type="button"
            title="Clique: selecionar o conteúdo · Duplo clique: renomear"
            onClick={(e) => {
              selectContents(e.shiftKey);
            }}
            onDoubleClick={() => {
              setIsRenaming(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'F2') setIsRenaming(true);
            }}
            className="min-w-0 flex-1 truncate px-1 text-left text-xs"
          >
            {layer.name}
          </button>
        )}
        <div className="hidden items-center group-focus-within:flex group-hover:flex">
          <IconButton
            compact
            label={`Subir camada ${layer.name}`}
            icon={ChevronUp}
            disabled={index === layerCount - 1}
            onClick={() => {
              execute(layerMoved(layer, index, 1));
            }}
          />
          <IconButton
            compact
            label={`Descer camada ${layer.name}`}
            icon={ChevronDown}
            disabled={index === 0}
            onClick={() => {
              execute(layerMoved(layer, index, -1));
            }}
          />
          <IconButton
            compact
            label={`Apagar camada ${layer.name}`}
            icon={Trash2}
            disabled={layerCount === 1}
            onClick={() => {
              execute(layerRemoved(layer));
            }}
          />
        </div>
      </div>

      {layer.elementIds.length > 0 && (
        <ul aria-label={`Elementos da camada ${layer.name}`} className="ml-12 flex flex-col">
          {[...layer.elementIds].reverse().map((id) => {
            const element = elements[id];
            if (!element) return null;
            const isSelected = selection.includes(id);
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={(e) => {
                    selectElement(id, e.shiftKey);
                  }}
                  className="h-6 w-full truncate rounded px-1 text-left text-xs text-muted hover:bg-hover aria-pressed:bg-accent/20 aria-pressed:text-fg"
                >
                  {elementLabel(element)}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}
