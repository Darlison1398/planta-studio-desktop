import { expect, test } from '@playwright/test';
import { canvasCenter, imageNode, importPlanta, openEditor, selectedCount } from './helpers';

test.beforeEach(async ({ page }) => {
  await openEditor(page);
  await importPlanta(page);
});

test('largura digitada no painel muda o desenho, mantendo a proporção', async ({ page }) => {
  const { x, y } = await canvasCenter(page);
  await page.mouse.click(x, y);
  const width = page.getByRole('textbox', { name: 'Largura' });
  await expect(width).toHaveValue('6,00 m');

  await width.fill('300 cm');
  await width.press('Enter');
  await expect(width).toHaveValue('3,00 m');
  await expect(page.getByRole('textbox', { name: 'Altura' })).toHaveValue('2,00 m');
  expect(await imageNode(page)).toMatchObject({ width: 3000, height: 2000 });
});

test('arrastar no canvas atualiza a posição no painel', async ({ page }) => {
  const { x, y } = await canvasCenter(page);
  await page.mouse.click(x, y);
  const posX = page.getByRole('textbox', { name: 'Posição X' });
  await expect(posX).toHaveValue('0,00 m');
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 150, y, { steps: 10 });
  await page.mouse.up();
  await expect(posX).not.toHaveValue('0,00 m');
});

test('camada oculta some do canvas e camada bloqueada não é selecionável', async ({ page }) => {
  const { x, y } = await canvasCenter(page);

  await page.getByRole('button', { name: 'Bloquear camada planta.png' }).click();
  await page.mouse.click(x, y);
  expect(await selectedCount(page)).toBe(0);

  await page.getByRole('button', { name: 'Ocultar camada planta.png' }).click();
  // isVisible() é tipado como any no Konva; comparamos para obter um boolean.
  const visible = await page.evaluate((): boolean | null => {
    const node = window.Konva.stages[0]?.findOne('Image');
    return node ? node.isVisible() === true : null;
  });
  expect(visible).toBe(false);

  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  // Espera o desbloqueio chegar à interface antes de clicar no canvas.
  await expect(page.getByRole('button', { name: 'Desbloquear camada planta.png' })).toHaveCount(0);
  await page.mouse.click(x, y);
  await expect.poll(() => selectedCount(page)).toBe(1);
});
