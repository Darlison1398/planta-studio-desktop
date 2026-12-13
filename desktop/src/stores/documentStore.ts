import { applyPatches, enablePatches, produceWithPatches, type Patch } from 'immer';
import { create } from 'zustand';
import type { Command, CommandType } from '@/domain/commands/commands';
import { createEmptyDocument, parseDocument, type ProjectDocument } from '@/domain/model/document';

enablePatches();

/** Quantas operações podem ser desfeitas. */
export const MAX_HISTORY = 200;

/**
 * Uma operação executada. Guarda só o que mudou (patches) e o inverso,
 * nunca uma cópia do documento inteiro.
 */
export interface HistoryEntry {
  id: number;
  type: CommandType;
  label: string;
  patches: Patch[];
  inversePatches: Patch[];
}

interface DocumentState {
  document: ProjectDocument;
  /** Operações que podem ser desfeitas; a última é a mais recente. */
  past: HistoryEntry[];
  /** Operações desfeitas que podem ser refeitas; a primeira é a próxima. */
  future: HistoryEntry[];

  /** Única forma de alterar o documento. */
  execute: (command: Command) => void;
  undo: () => void;
  redo: () => void;
  /** Troca o documento inteiro (abrir projeto). O histórico recomeça vazio. */
  load: (document: ProjectDocument) => void;
}

let nextEntryId = 1;

/**
 * Em desenvolvimento e nos testes, valida o documento após cada comando.
 * Pega cedo qualquer operação que quebre a integridade do modelo.
 */
function assertValidInDev(document: ProjectDocument, label: string) {
  if (!import.meta.env.DEV) return;
  const result = parseDocument(document);
  if (!result.ok) throw new Error(`Comando "${label}" gerou documento inválido. ${result.error}`);
}

export const useDocumentStore = create<DocumentState>()((set, get) => ({
  document: createEmptyDocument(),
  past: [],
  future: [],

  execute: (command) => {
    const { document, past } = get();
    // Se run() lançar erro, nada é aplicado: o documento fica como estava.
    const [next, patches, inversePatches] = produceWithPatches(document, command.run);
    if (patches.length === 0) return;
    assertValidInDev(next, command.label);

    const entry: HistoryEntry = {
      id: nextEntryId++,
      type: command.type,
      label: command.label,
      patches,
      inversePatches,
    };
    // Uma operação nova descarta o que tinha sido desfeito (não há como refazer depois dela).
    set({ document: next, past: [...past, entry].slice(-MAX_HISTORY), future: [] });
  },

  undo: () => {
    const { document, past, future } = get();
    const entry = past.at(-1);
    if (!entry) return;
    set({
      document: applyPatches(document, entry.inversePatches),
      past: past.slice(0, -1),
      future: [entry, ...future],
    });
  },

  load: (document) => {
    set({ document, past: [], future: [] });
  },

  redo: () => {
    const { document, past, future } = get();
    const [entry, ...rest] = future;
    if (!entry) return;
    set({
      document: applyPatches(document, entry.patches),
      past: [...past, entry],
      future: rest,
    });
  },
}));
