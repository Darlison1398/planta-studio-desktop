import { beforeEach, describe, expect, it } from 'vitest';
import { imageImported, type Command } from '@/domain/commands/commands';
import { createLayer } from '@/domain/model/document';
import { createImageElement } from '@/domain/model/elements';
import { createId } from '@/domain/model/primitives';
import { MAX_HISTORY, useDocumentStore } from './documentStore';

const initial = useDocumentStore.getState();
const state = () => useDocumentStore.getState();

function importCommand(name: string): Command {
  const layer = createLayer(name);
  const image = createImageElement({
    layerId: layer.id,
    assetId: createId(),
    name,
    center: { x: 0, y: 0 },
    widthMm: 1000,
    heightMm: 1000,
  });
  return imageImported(layer, image);
}

const layerNames = () => state().document.layers.map((l) => l.name);

describe('documentStore — comandos e histórico', () => {
  beforeEach(() => {
    useDocumentStore.setState(initial, true);
  });

  it('execute aplica o comando e registra no histórico com tipo e rótulo', () => {
    state().execute(importCommand('a.png'));

    expect(layerNames()).toEqual(['Camada 1', 'a.png']);
    expect(state().past).toMatchObject([{ type: 'ImageImported', label: 'Importar a.png' }]);
    expect(state().future).toEqual([]);
  });

  it('desfaz e refaz voltando exatamente aos mesmos estados', () => {
    const original = state().document;
    state().execute(importCommand('a.png'));
    state().execute(importCommand('b.png'));
    const afterBoth = state().document;

    state().undo();
    expect(layerNames()).toEqual(['Camada 1', 'a.png']);
    state().undo();
    expect(state().document).toEqual(original);
    expect(state().future.map((e) => e.label)).toEqual(['Importar a.png', 'Importar b.png']);

    state().redo();
    state().redo();
    expect(state().document).toEqual(afterBoth);
    expect(state().future).toEqual([]);
  });

  it('desfazer/refazer sem histórico não faz nada', () => {
    const before = state().document;
    state().undo();
    state().redo();
    expect(state().document).toBe(before);
  });

  it('uma operação nova descarta o que podia ser refeito', () => {
    state().execute(importCommand('a.png'));
    state().undo();
    state().execute(importCommand('b.png'));

    expect(state().future).toEqual([]);
    expect(layerNames()).toEqual(['Camada 1', 'b.png']);
  });

  it('guarda só as alterações, não o documento inteiro', () => {
    state().execute(importCommand('a.png'));
    const [entry] = state().past;
    // Patches pontuais: camada nova, id na lista e o elemento — nunca substituir a raiz.
    expect(entry?.patches.every((p) => p.path.length > 0)).toBe(true);
  });

  it('comando que falha não altera nada e não entra no histórico', () => {
    const before = state().document;
    const failing: Command = {
      type: 'ImageImported',
      label: 'falha',
      run: () => {
        throw new Error('operação inválida');
      },
    };
    expect(() => {
      state().execute(failing);
    }).toThrow('operação inválida');
    expect(state().document).toBe(before);
    expect(state().past).toEqual([]);
  });

  it('recusa comando que deixaria o documento inválido', () => {
    const before = state().document;
    const breaking: Command = {
      type: 'ImageImported',
      label: 'quebra',
      run: (draft) => {
        draft.layers = [];
      },
    };
    expect(() => {
      state().execute(breaking);
    }).toThrow(/documento inválido/);
    expect(state().document).toBe(before);
  });

  it('comando sem efeito não entra no histórico', () => {
    state().execute({ type: 'ImageImported', label: 'nada', run: () => undefined });
    expect(state().past).toEqual([]);
  });

  it(`limita o histórico a ${String(MAX_HISTORY)} operações`, () => {
    for (let i = 0; i < MAX_HISTORY + 5; i++) state().execute(importCommand(`${String(i)}.png`));
    expect(state().past).toHaveLength(MAX_HISTORY);
    expect(state().past[0]?.label).toBe('Importar 5.png');
  });
});
