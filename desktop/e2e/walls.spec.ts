import { expect, test, type Page } from '@playwright/test';
import type Konva from 'konva';
import { canvasCenter, layerItems, openEditor } from './helpers';

let pageErrors: string[] = [];

test.beforeEach(async ({ page }) => {
  pageErrors = await openEditor(page);
  // Projeto novo: origem no centro, 100% = 0,1 px/mm → 1 px de tela = 10 mm.
  await page.keyboard.press('w');
  await expect(page.getByRole('button', { name: 'Parede (W)' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test.afterEach(() => {
  expect(pageErrors, 'erros de JavaScript na página').toEqual([]);
});

/** Clica em pontos dados em mm do documento. */
async function clickAt(page: Page, ...points: [number, number][]) {
  const { x, y } = await canvasCenter(page);
  for (const [mx, my] of points) await page.mouse.click(x + mx / 10, y + my / 10);
}

const wallCount = (page: Page) =>
  page.evaluate(() => window.Konva.stages[0]?.find('.wall').length ?? 0);

test('contorno fechado com parede interna em T', async ({ page }) => {
  await clickAt(page, [-2000, -1500], [2000, -1500], [2000, 1500], [-2000, 1500], [-2000, -1500]);
  expect(await wallCount(page)).toBe(4);
  await expect(layerItems(page).filter({ hasText: 'Paredes' })).toHaveCount(1);

  // Sequência terminada ao fechar: o próximo clique começa outra.
  await clickAt(page, [0, 1500], [0, -1500]);
  await page.keyboard.press('Escape');
  // As duas paredes atravessadas foram divididas: 4 + 2 pedaços + 1 nova.
  expect(await wallCount(page)).toBe(7);
});

test('comprimento ao vivo, comprimento digitado e Ctrl+Z', async ({ page }) => {
  const { x, y } = await canvasCenter(page);
  await clickAt(page, [0, 0]);
  await page.mouse.move(x + 250, y);
  const label = page.evaluate(
    () => window.Konva.stages[0]?.findOne<Konva.Text>('.wall-length')?.text() ?? null,
  );
  expect(await label).toBe('2,50 m');

  await page.keyboard.type('1,2');
  await page.keyboard.press('Enter');
  expect(await wallCount(page)).toBe(1);
  await expect(
    page.getByRole('button', { name: 'Desfazer: Desenhar parede (Ctrl+Z)' }),
  ).toBeVisible();

  await page.keyboard.press('Control+z');
  expect(await wallCount(page)).toBe(0);
  await expect(layerItems(page).filter({ hasText: 'Paredes' })).toHaveCount(0);
});

test('V volta à seleção e paredes não atrapalham selecionar', async ({ page }) => {
  await clickAt(page, [0, 0], [3000, 0]);
  await page.keyboard.press('Escape');
  await page.keyboard.press('v');
  await expect(page.getByRole('button', { name: 'Selecionar (V)' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await clickAt(page, [1500, 0]);
  expect(await wallCount(page)).toBe(1);
});

test('paredes são salvas e voltam ao reabrir o projeto', async ({ page }) => {
  await clickAt(page, [0, 0], [3000, 0], [3000, 2000]);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Voltar aos projetos (salva antes)' }).click();
  await page.getByRole('button', { name: /^Projeto de teste/ }).click();
  await expect(page.getByRole('main', { name: 'Área de desenho' })).toBeVisible();
  await expect.poll(() => wallCount(page)).toBe(2);
});
