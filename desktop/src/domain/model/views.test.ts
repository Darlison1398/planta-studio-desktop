import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { viewChanged, viewRemoved, viewSaved, type Command } from '../commands/commands';
import {
  CURRENT_SCHEMA_VERSION,
  createEmptyDocument,
  parseDocument,
  type ProjectDocument,
} from './document';
import { createId } from './primitives';
import { nextViewName, type SavedView } from './views';

function run(doc: ProjectDocument, command: Command): ProjectDocument {
  const next = produce(doc, command.run);
  const valid = parseDocument(next);
  if (!valid.ok) throw new Error(valid.error);
  return next;
}

const view = (name: string): SavedView => ({
  id: createId(),
  name,
  mode: 'orbit',
  position: { x: 1, y: 2, z: 3 },
  target: { x: 0, y: 0, z: 0 },
});

describe('vistas salvas', () => {
  it('projeto da versão 2 ganha a lista vazia ao abrir', () => {
    const rest: Record<string, unknown> = { ...createEmptyDocument() };
    delete rest.views;
    const parsed = parseDocument({ ...rest, schemaVersion: 2 });
    expect(parsed.ok && parsed.value).toMatchObject({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      views: [],
    });
  });

  it('salva, renomeia, atualiza a câmera e apaga', () => {
    const v = view('Vista 1');
    let doc = run(createEmptyDocument(), viewSaved(v));
    expect(doc.views).toEqual([v]);
    doc = run(doc, viewChanged(v.id, { name: '  Sala vista da porta ' }, 'Renomear vista'));
    expect(doc.views[0]?.name).toBe('Sala vista da porta');
    doc = run(
      doc,
      viewChanged(
        v.id,
        { mode: 'walk', position: { x: 9, y: 9, z: 1600 }, target: { x: 9, y: 0, z: 1600 } },
        'Atualizar',
      ),
    );
    expect(doc.views[0]).toMatchObject({ mode: 'walk', position: { z: 1600 } });
    expect(() => run(doc, viewChanged(v.id, { name: '  ' }, 'Renomear'))).toThrow('vazio');
    doc = run(doc, viewRemoved(v.id, 'Sala'));
    expect(doc.views).toEqual([]);
  });

  it('ids repetidos são recusados pelo esquema', () => {
    const v = view('A');
    const doc = { ...createEmptyDocument(), views: [v, { ...v, name: 'B' }] };
    expect(parseDocument(doc).ok).toBe(false);
  });

  it('nome sugerido continua a numeração', () => {
    expect(nextViewName([])).toBe('Vista 1');
    expect(nextViewName([view('Vista 2'), view('Cozinha'), view('Vista 7')])).toBe('Vista 8');
  });
});
