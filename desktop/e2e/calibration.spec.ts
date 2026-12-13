import { expect, test, type Page } from '@playwright/test';
import type Konva from 'konva';
import { imageNode, importPlanta, layerItems, lastOperation, openEditor } from './helpers';

let pageErrors: string[] = [];

/** Ponto da imagem na página, por fração da largura/altura (0…1). */
async function onImage(page: Page, fx: number, fy: number) {
  const pos = await page.evaluate(
    ([u, v]) => {
      const node = window.Konva.stages[0]?.findOne<Konva.Image>('Image');
      const stage = window.Konva.stages[0];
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

test.beforeEach(async ({ page }) => {
  pageErrors = await openEditor(page);
  await importPlanta(page);
  const c = await onImage(page, 0.5, 0.5);
  await page.mouse.click(c.x, c.y);
});

test.afterEach(() => {
  expect(pageErrors, 'erros de JavaScript na página').toEqual([]);
});

test('calibrar por dois pontos; Bloquear camada; Ctrl+Z desfaz', async ({ page }) => {
  // 600 × 400 px na escala provisória: 6 × 4 m.
  await expect(page.getByRole('textbox', { name: 'Largura' })).toHaveValue('6,00 m');
  await page.getByRole('button', { name: 'Calibrar escala…' }).click();
  const bar = page.getByRole('dialog', { name: 'Calibrar escala' });
  await expect(bar).toContainText('1º ponto');

  // Esc cancela e volta à seleção.
  await page.keyboard.press('Escape');
  await expect(bar).toBeHidden();
  await page.getByRole('button', { name: 'Calibrar escala…' }).click();

  // Toda a largura da imagem (6 m no desenho) mede na verdade 12 m.
  const a = await onImage(page, 0, 0.5);
  const b = await onImage(page, 1, 0.52);
  await page.mouse.click(a.x, a.y);
  await page.keyboard.down('Shift');
  await page.mouse.click(b.x, b.y);
  await page.keyboard.up('Shift');
  const field = bar.getByRole('textbox', { name: 'Distância real' });
  await expect(field).toBeFocused();
  await field.fill('abc');
  await page.keyboard.press('Enter');
  await expect(bar.getByRole('alert')).toBeVisible();
  await field.fill('12 m');
  await page.keyboard.press('Enter');
  await expect(bar).toBeHidden();

  await expect(page.getByRole('textbox', { name: 'Largura' })).toHaveValue('12,00 m');
  await expect(page.getByRole('textbox', { name: 'Altura' })).toHaveValue('8,00 m');
  await expect(page.getByRole('textbox', { name: 'Tamanho de 1 pixel' })).toHaveValue('2,000 cm');
  expect(await lastOperation(page)).toBe('Desfazer: Calibrar escala de planta.png (Ctrl+Z)');

  await page.getByRole('button', { name: 'Bloquear camada' }).first().click();
  await expect(
    layerItems(page)
      .first()
      .getByRole('button', { name: /Desbloquear/ }),
  ).toBeVisible();

  await page.keyboard.press('Control+z'); // desfaz o bloqueio
  await page.keyboard.press('Control+z'); // desfaz a calibração
  expect((await imageNode(page))?.width).toBe(6000);
});

test('tamanho de 1 pixel digitado no painel; menu de contexto', async ({ page }) => {
  const pixel = page.getByRole('textbox', { name: 'Tamanho de 1 pixel' });
  await expect(pixel).toHaveValue('1,000 cm');
  await pixel.fill('2,5 cm');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('textbox', { name: 'Largura' })).toHaveValue('15,00 m');

  const c = await onImage(page, 0.5, 0.5);
  await page.mouse.click(c.x, c.y, { button: 'right' });
  await page.getByRole('menuitem', { name: /Calibrar escala da imagem/ }).click();
  await expect(page.getByRole('dialog', { name: 'Calibrar escala' })).toBeVisible();
});
