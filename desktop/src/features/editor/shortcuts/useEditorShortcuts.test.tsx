import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { imageImported, settingsChanged } from '@/domain/commands/commands';
import { createLayer } from '@/domain/model/document';
import { createImageElement, type ImageElement } from '@/domain/model/elements';
import { createId } from '@/domain/model/primitives';
import { useDocumentStore } from '@/stores/documentStore';
import { useSelectionStore } from '@/stores/selectionStore';
import { useUiStore } from '@/stores/uiStore';
import { useViewportStore } from '@/stores/viewportStore';
import { useExportStore } from '@/features/export/exportStore';
import { useExport3DStore } from '@/features/view3d/export3dStore';
import { useSheetStore } from '@/features/sheet/sheetStore';
import { renderUi } from '@/test/render';
import { editorActions } from './actions';
import { ShortcutsDialog } from './ShortcutsDialog';
import { useEditorShortcuts } from './useEditorShortcuts';

const initial = {
  doc: useDocumentStore.getState(),
  sel: useSelectionStore.getState(),
  ui: useUiStore.getState(),
  vp: useViewportStore.getState(),
};
const doc = () => useDocumentStore.getState();
const selected = () => useSelectionStore.getState().selectedIds;

function Harness() {
  useEditorShortcuts();
  return <input aria-label="campo" />;
}

function addImage(name: string, x = 0): ImageElement {
  const layer = createLayer(name);
  const image = createImageElement({
    layerId: layer.id,
    assetId: createId(),
    name,
    center: { x, y: 0 },
    widthMm: 1000,
    heightMm: 1000,
  });
  act(() => {
    doc().execute(imageImported(layer, image));
  });
  return image;
}

const el = (id: string) => doc().document.elements[id] as ImageElement;

describe('atalhos do editor', () => {
  beforeEach(() => {
    useDocumentStore.setState(initial.doc, true);
    useSelectionStore.setState(initial.sel, true);
    useUiStore.setState(initial.ui, true);
    useViewportStore.setState(initial.vp, true);
    useViewportStore.getState().setSize({ width: 1000, height: 800 });
    render(<Harness />);
  });

  it('Ctrl+A seleciona tudo o que é selecionável; Esc limpa', async () => {
    const a = addImage('a');
    const b = addImage('b');
    await userEvent.keyboard('{Control>}a{/Control}');
    expect(selected()).toEqual([a.id, b.id]);
    await userEvent.keyboard('{Escape}');
    expect(selected()).toEqual([]);
  });

  it('Ctrl+D duplica deslocando um passo da grade e seleciona a cópia', async () => {
    const a = addImage('a');
    act(() => {
      useSelectionStore.getState().setSelection([a.id]);
    });
    await userEvent.keyboard('{Control>}d{/Control}');
    const [copyId] = selected();
    expect(copyId).not.toBe(a.id);
    expect(el(copyId ?? '')).toMatchObject({
      name: 'a (cópia)',
      transform: { x: 100, y: 100 },
    });
    expect(doc().past.at(-1)?.label).toBe('Duplicar a');
  });

  it('setas deslocam um passo da grade; Shift, dez passos; sem encaixe, 10 mm', async () => {
    const a = addImage('a');
    act(() => {
      useSelectionStore.getState().setSelection([a.id]);
    });
    await userEvent.keyboard('{ArrowRight}');
    expect(el(a.id).transform.x).toBe(100);
    await userEvent.keyboard('{Shift>}{ArrowDown}{/Shift}');
    expect(el(a.id).transform.y).toBe(1000);

    act(() => {
      doc().execute(settingsChanged({ snapToGrid: false }, 'sem encaixe'));
    });
    await userEvent.keyboard('{ArrowLeft}');
    expect(el(a.id).transform.x).toBe(90);
  });

  it('Ctrl+] e Ctrl+[ mudam a ordem dentro da camada', async () => {
    const a = addImage('a');
    act(() => {
      useSelectionStore.getState().setSelection([a.id]);
    });
    await userEvent.keyboard('{Control>}d{/Control}');
    const layer = () => doc().document.layers.find((l) => l.id === a.layerId);
    const copyId = selected()[0] ?? '';
    expect(layer()?.elementIds).toEqual([a.id, copyId]);

    // No user-event, '[' é especial: '[[' digita o caractere.
    await userEvent.keyboard('{Control>}[[{/Control}');
    expect(layer()?.elementIds).toEqual([copyId, a.id]);
    await userEvent.keyboard('{Control>}]{/Control}');
    expect(layer()?.elementIds).toEqual([a.id, copyId]);
  });

  it('Shift+1 enquadra tudo e Ctrl+0 volta a 100%', async () => {
    addImage('a', 0);
    addImage('b', 50_000);
    await userEvent.keyboard('{Shift>}1{/Shift}');
    expect(useViewportStore.getState().viewport.scale).toBeLessThan(0.1);
    await userEvent.keyboard('{Control>}0{/Control}');
    expect(useViewportStore.getState().viewport.scale).toBe(0.1);
  });

  it('ação indisponível não faz nada (Delete sem seleção)', async () => {
    addImage('a');
    const before = doc().document;
    await userEvent.keyboard('{Delete}');
    expect(doc().document).toBe(before);
  });

  it('dentro de campo de texto, o teclado é do campo', async () => {
    const a = addImage('a');
    act(() => {
      useSelectionStore.getState().setSelection([a.id]);
    });
    await userEvent.click(screen.getByRole('textbox', { name: 'campo' }));
    await userEvent.keyboard('{Delete}{Control>}a{/Control}');
    expect(el(a.id)).toBeDefined();
  });

  it('Ctrl+3 alterna a vista 3D; lá, ações da planta ficam desligadas e ferramentas voltam à planta', async () => {
    const a = addImage('a');
    act(() => {
      useSelectionStore.getState().setSelection([a.id]);
      useUiStore.getState().setTool('wall');
    });
    await userEvent.keyboard('{Control>}3{/Control}');
    expect(useUiStore.getState()).toMatchObject({ view: '3d', tool: 'select' });

    await userEvent.keyboard('{Delete}');
    expect(el(a.id)).toBeDefined();

    await userEvent.keyboard('{Control>}3{/Control}');
    expect(useUiStore.getState().view).toBe('2d');

    await userEvent.keyboard('{Control>}3{/Control}');
    await userEvent.keyboard('w');
    expect(useUiStore.getState()).toMatchObject({ view: '2d', tool: 'wall' });
  });

  it('Ctrl+E abre a exportação da vista na tela: planta ou 3D', async () => {
    await userEvent.keyboard('{Control>}e{/Control}');
    expect(useExportStore.getState().open).toBe(true);
    expect(useExport3DStore.getState().open).toBe(false);
    act(() => {
      useExportStore.getState().setOpen(false);
      useUiStore.getState().setView('3d');
    });
    await userEvent.keyboard('{Control>}e{/Control}');
    expect(useExport3DStore.getState().open).toBe(true);
    expect(useExportStore.getState().open).toBe(false);
    act(() => {
      useExport3DStore.getState().setOpen(false);
    });
  });

  it('Ctrl+P abre a prancha em PDF', async () => {
    await userEvent.keyboard('{Control>}p{/Control}');
    expect(useSheetStore.getState().open).toBe(true);
    act(() => {
      useSheetStore.getState().setOpen(false);
    });
  });

  it('? abre a janela de atalhos', async () => {
    await userEvent.keyboard('?');
    expect(useUiStore.getState().isShortcutsOpen).toBe(true);
  });
});

describe('ShortcutsDialog', () => {
  it('lista todas as ações com atalho de teclado', () => {
    useUiStore.setState({ isShortcutsOpen: true });
    renderUi(<ShortcutsDialog />);
    const list = screen.getByRole('dialog');
    for (const action of editorActions.filter((a) => a.keys.length > 0)) {
      // "Atalhos de teclado" também é o título da janela.
      expect(within(list).getAllByText(action.label).length).toBeGreaterThan(0);
    }
    expect(screen.getByText('Ctrl+Shift+Z / Ctrl+Y')).toBeInTheDocument();
  });
});
