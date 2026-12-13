import { expect, test } from '@playwright/test';
import { canvasCenter, importPlanta, lastOperation, openEditor, selectedCount } from './helpers';

let pageErrors: string[] = [];

test.beforeEach(async ({ page }) => {
  pageErrors = await openEditor(page);
  await importPlanta(page);
});

test.afterEach(() => {
  expect(pageErrors, 'erros de JavaScript na página').toEqual([]);
});

test('botão direito no elemento seleciona e oferece ações com atalhos', async ({ page }) => {
  const { x, y } = await canvasCenter(page);
  await page.mouse.click(x, y, { button: 'right' });

  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  expect(await selectedCount(page)).toBe(1);
  await expect(menu.getByRole('menuitem', { name: /Duplicar\s*Ctrl\+D/ })).toBeVisible();

  await menu.getByRole('menuitem', { name: /Duplicar/ }).click();
  await expect(menu).toBeHidden();
  expect(await lastOperation(page)).toBe('Desfazer: Duplicar planta.png (Ctrl+Z)');
  await expect(page.getByRole('list', { name: 'Elementos da camada planta.png' })).toContainText(
    'planta.png (cópia)',
  );
});

test('botão direito no vazio limpa a seleção e mostra ações gerais', async ({ page }) => {
  const { x, y, box } = await canvasCenter(page);
  await page.getByRole('button', { name: 'Diminuir zoom' }).click();
  await page.getByRole('button', { name: 'Diminuir zoom' }).click();
  await page.mouse.click(x, y);
  expect(await selectedCount(page)).toBe(1);

  await page.mouse.click(box.x + 10, box.y + 10, { button: 'right' });
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem', { name: /Selecionar tudo/ })).toBeVisible();
  expect(await selectedCount(page)).toBe(0);

  await menu.getByRole('menuitem', { name: /Selecionar tudo/ }).click();
  expect(await selectedCount(page)).toBe(1);
});

test('? abre a lista de atalhos; Esc fecha', async ({ page }) => {
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog', { name: 'Atalhos de teclado' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
});
