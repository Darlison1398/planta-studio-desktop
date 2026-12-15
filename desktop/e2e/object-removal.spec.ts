import { expect, test, type Page } from '@playwright/test';
import type Konva from 'konva';
import { importPlanta, lastOperation, openEditor } from './helpers';

/*
 * Remover objetos com o serviço de visão FALSO (infrastructure/fake/FakeVisionService.ts): ele
 * devolve uma imagem branca do mesmo tamanho. Aqui se testa o fluxo do editor (pintar, trocar a
 * imagem num comando, Ctrl+Z, voltar à original), não a reconstrução.
 */

let pageErrors: string[] = [];

async function onImage(page: Page, fx: number, fy: number) {
  const pos = await page.evaluate(
    ([u, v]) => {
      const stage = window.Konva.stages[0];
      const node = stage?.findOne<Konva.Image>('Image');
      if (!node || !stage) return null;
      const p = node.getAbsoluteTransform().point({ x: u * node.width(), y: v * node.height() });
      const box = stage.container().getBoundingClientRect();
      return { x: box.left + p.x, y: box.top + p.y };
    },
    [fx, fy] as const,
  );
  if (!pos) throw new Error('imagem não encontrada');
  return pos;
}

const count = (page: Page, name: string) =>
  page.evaluate((n) => window.Konva.stages[0]?.find(`.${n}`).length ?? 0, name);

/** Fonte da imagem desenhada no canvas (muda quando a imagem é trocada). */
const imageSource = (page: Page) =>
  page.evaluate(() => {
    const image = window.Konva.stages[0]?.findOne<Konva.Image>('Image')?.image();
    return image instanceof HTMLImageElement ? image.src : null;
  });

async function setup(page: Page, { lama }: { lama: boolean }) {
  await page.addInitScript((withLama) => {
    localStorage.setItem('planta.fakeVision', '1');
    localStorage.setItem('planta.fakeVision.lama', withLama ? '1' : '0');
  }, lama);
  pageErrors = await openEditor(page);
  await importPlanta(page);
  await page.keyboard.press('Shift+1');
  const c = await onImage(page, 0.7, 0.5);
  await page.mouse.click(c.x, c.y);
  await page.getByRole('button', { name: 'Assistente' }).click();
  await page.getByRole('button', { name: 'Iniciar serviço' }).click();
  await expect(page.getByText('Serviço pronto')).toBeVisible();
}

async function paintAndRemove(page: Page) {
  const panel = page.getByRole('region', { name: 'Remover objetos' });
  const start = panel.getByRole('button', { name: 'Pintar área' });
  if (await start.isVisible()) await start.click();
  const c = await onImage(page, 0.65, 0.5);
  await page.mouse.click(c.x, c.y);
  await panel.getByRole('button', { name: 'Remover área pintada' }).click();
}

test.afterEach(() => {
  expect(pageErrors, 'erros de JavaScript na página').toEqual([]);
});

test('pinta, remove num Ctrl+Z e volta à original', async ({ page }) => {
  await setup(page, { lama: false });
  const panel = page.getByRole('region', { name: 'Remover objetos' });
  await expect(panel).toContainText('Imagem: planta.png');
  const remove = panel.getByRole('button', { name: 'Remover área pintada' });
  await expect(remove).toBeDisabled();

  await panel.getByRole('button', { name: 'Pintar área' }).click();
  const a = await onImage(page, 0.6, 0.4);
  const b = await onImage(page, 0.8, 0.6);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 5 });
  await page.mouse.move(b.x, b.y, { steps: 5 });
  await page.mouse.up();
  // Um toque solto também pinta (um círculo).
  const c = await onImage(page, 0.65, 0.7);
  await page.mouse.click(c.x, c.y);
  await expect.poll(() => count(page, 'brush-strokes')).toBe(1);
  await expect(remove).toBeEnabled();

  // Desfazer pincelada tira só o último toque.
  await panel.getByRole('button', { name: 'Desfazer pincelada' }).click();
  await expect(remove).toBeEnabled();

  // Pintar não muda o documento.
  await expect.poll(() => lastOperation(page)).toBe('Desfazer: Importar planta.png (Ctrl+Z)');

  const before = await imageSource(page);
  await remove.click();
  await expect(page.getByText('Objetos removidos', { exact: true })).toBeVisible();
  await expect.poll(() => imageSource(page)).not.toBe(before);
  await expect.poll(() => count(page, 'brush-strokes')).toBe(0);
  await expect
    .poll(() => lastOperation(page))
    .toBe('Desfazer: Remover objetos de planta.png (Ctrl+Z)');

  // Ctrl+Z volta à imagem original; Ctrl+Shift+Z refaz.
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+z');
  await expect.poll(() => imageSource(page)).toBe(before);
  await expect(panel.getByRole('button', { name: 'Voltar à original' })).toHaveCount(0);
  await page.keyboard.press('Control+Shift+z');
  await expect.poll(() => imageSource(page)).not.toBe(before);

  await panel.getByRole('button', { name: 'Voltar à original' }).click();
  await expect.poll(() => imageSource(page)).toBe(before);
  await expect
    .poll(() => lastOperation(page))
    .toBe('Desfazer: Voltar planta.png à original (Ctrl+Z)');
});

test('Esc para de pintar; sem pinceladas não há o que remover', async ({ page }) => {
  await setup(page, { lama: false });
  const panel = page.getByRole('region', { name: 'Remover objetos' });
  await panel.getByRole('button', { name: 'Pintar área' }).click();
  await expect(panel.getByRole('button', { name: 'Parar de pintar' })).toBeVisible();
  await expect.poll(() => count(page, 'brush-painter')).toBe(1);
  await page.keyboard.press('Escape');
  await expect(panel.getByRole('button', { name: 'Pintar área' })).toBeVisible();
  await expect.poll(() => count(page, 'brush-painter')).toBe(0);
  await expect(panel.getByRole('button', { name: 'Remover área pintada' })).toBeDisabled();
});

test('sem o LaMa: só OpenCV, com a instrução de instalação', async ({ page }) => {
  await setup(page, { lama: false });
  await expect(page.getByText('não instalado', { exact: true })).toBeVisible();
  const panel = page.getByRole('region', { name: 'Remover objetos' });
  await expect(panel.getByRole('radio', { name: /LaMa/ })).toBeDisabled();
  await expect(panel.getByRole('radio', { name: /OpenCV/ })).toBeChecked();
  await expect(panel).toContainText('npm run vision:setup-lama');
  await paintAndRemove(page);
  await expect(page.getByText(/^Com o OpenCV/)).toBeVisible();
});

test('com o LaMa instalado: é o padrão, e dá para escolher o OpenCV', async ({ page }) => {
  await setup(page, { lama: true });
  const panel = page.getByRole('region', { name: 'Remover objetos' });
  await expect(panel.getByRole('radio', { name: /LaMa/ })).toBeChecked();
  await expect(panel).not.toContainText('setup-lama');
  await paintAndRemove(page);
  await expect(page.getByText(/^Com o LaMa/)).toBeVisible();

  await panel.getByRole('radio', { name: /OpenCV/ }).check();
  await paintAndRemove(page);
  await expect(page.getByText(/^Com o OpenCV/)).toBeVisible();
});
