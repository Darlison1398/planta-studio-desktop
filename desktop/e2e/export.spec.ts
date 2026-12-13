import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { canvasCenter, openEditor } from './helpers';

let pageErrors: string[] = [];

async function clickAt(page: Page, ...points: [number, number][]) {
  const { x, y } = await canvasCenter(page);
  for (const [mx, my] of points) await page.mouse.click(x + mx / 10, y + my / 10);
}

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Exportar imagem' });

test.beforeEach(async ({ page }) => {
  pageErrors = await openEditor(page);
});

test.afterEach(() => {
  expect(pageErrors, 'erros de JavaScript na página').toEqual([]);
});

test('desenho vazio: nada para exportar', async ({ page }) => {
  await page.keyboard.press('Control+e');
  await expect(dialog(page).getByText('O desenho está vazio.')).toBeVisible();
  await expect(dialog(page).getByRole('button', { name: 'Exportar…' })).toBeDisabled();
});

test('PNG grande e JPG médio: tamanho, formato e nome do arquivo', async ({ page }) => {
  // Casa 6 × 4 m com um ambiente.
  await page.keyboard.press('w');
  await clickAt(page, [-3000, -2000], [3000, -2000], [3000, 2000], [-3000, 2000], [-3000, -2000]);
  await page.keyboard.press('Escape');
  await page.keyboard.press('a');
  await clickAt(page, [0, 0]);
  await page.keyboard.press('v');

  await page.getByRole('button', { name: 'Exportar imagem (Ctrl+E)' }).click();
  await expect(dialog(page).getByRole('img', { name: 'Prévia da exportação' })).toBeVisible();
  // 6,15 × 4,15 m + margem de 0,5 m: proporção 7,15 : 5,15.
  await expect(dialog(page).getByText('4000 × 2880 px')).toBeVisible();

  let download = page.waitForEvent('download');
  await dialog(page).getByRole('button', { name: 'Exportar…' }).click();
  let file = await download;
  expect(file.suggestedFilename()).toBe('Projeto de teste.png');
  let bytes = await readFile(await file.path());
  expect([...bytes.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  // Largura e altura no cabeçalho IHDR.
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([4000, 2880]);
  await expect(page.getByText('Imagem exportada', { exact: true })).toBeVisible();
  await expect(dialog(page)).toBeHidden();

  // JPG médio: só tema de impressão.
  await page.keyboard.press('Control+e');
  await dialog(page).getByRole('radio', { name: 'JPG (fundo branco)' }).check();
  await expect(dialog(page).getByRole('radio', { name: 'Como no editor' })).toHaveCount(0);
  await dialog(page).getByRole('radio', { name: /Médio/ }).check();
  download = page.waitForEvent('download');
  await dialog(page).getByRole('button', { name: 'Exportar…' }).click();
  file = await download;
  expect(file.suggestedFilename()).toBe('Projeto de teste.jpg');
  bytes = await readFile(await file.path());
  expect([...bytes.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
});
