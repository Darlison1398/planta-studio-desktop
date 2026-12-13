import { expect, test } from '@playwright/test';
import { canvasCenter, drag, importPlanta, lastOperation, openEditor } from './helpers';

test('zoom pelos botões e volta a 100% pelo percentual', async ({ page }) => {
  await openEditor(page);
  await page.getByRole('button', { name: 'Aumentar zoom' }).click();
  await expect(page.getByRole('button', { name: '125%' })).toBeVisible();
  await page.getByRole('button', { name: '125%' }).click();
  await expect(page.getByRole('button', { name: '100%' })).toBeVisible();
});

test('roda do mouse aproxima', async ({ page }) => {
  await openEditor(page);
  const { x, y } = await canvasCenter(page);
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, -300);
  await expect(page.getByRole('button', { name: '100%' })).toHaveCount(0);
});

test('Espaço + arrastar move a vista sem mover nem selecionar elementos', async ({ page }) => {
  await openEditor(page);
  await importPlanta(page);
  const { x, y } = await canvasCenter(page);
  await page.mouse.move(x, y);
  await page.keyboard.down('Space');
  await drag(page, { x, y }, { x: x - 100, y: y - 50 });
  await page.keyboard.up('Space');
  expect(await lastOperation(page)).toBe('Desfazer: Importar planta.png (Ctrl+Z)');
});
