import { expect, test, type Page } from '@playwright/test';
import { canvasCenter, openEditor } from './helpers';

let pageErrors: string[] = [];

/** Pontos em mm do documento (projeto novo: origem no centro, 1 px = 10 mm). */
async function toScreen(page: Page, [mx, my]: [number, number]) {
  const { x, y } = await canvasCenter(page);
  return { x: x + mx / 10, y: y + my / 10 };
}

async function clickAt(page: Page, ...points: [number, number][]) {
  for (const p of points) {
    const s = await toScreen(page, p);
    await page.mouse.click(s.x, s.y);
  }
}

async function drag(page: Page, from: [number, number], to: [number, number]) {
  const a = await toScreen(page, from);
  const b = await toScreen(page, to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 8 });
  await page.mouse.up();
}

const wallCount = (page: Page) =>
  page.evaluate(() => window.Konva.stages[0]?.find('.wall').length ?? 0);

/** Desenha paredes em sequência (W … Esc) e volta à seleção (V). */
async function drawWalls(page: Page, ...points: [number, number][]) {
  await page.keyboard.press('w');
  await clickAt(page, ...points);
  await page.keyboard.press('Escape');
  await page.keyboard.press('v');
}

const lengthField = (page: Page) => page.getByRole('textbox', { name: 'Comprimento' });

test.beforeEach(async ({ page }) => {
  pageErrors = await openEditor(page);
});

test.afterEach(() => {
  expect(pageErrors, 'erros de JavaScript na página').toEqual([]);
});

test('selecionar parede mostra e edita comprimento, espessura e altura', async ({ page }) => {
  await drawWalls(page, [0, 0], [3000, 0], [3000, 2000]);
  await clickAt(page, [1500, 0]);
  await expect(lengthField(page)).toHaveValue('3,00 m');
  await expect(page.getByRole('textbox', { name: 'Espessura' })).toHaveValue('0,15 m');

  await lengthField(page).fill('3,5');
  await lengthField(page).press('Enter');
  await expect(lengthField(page)).toHaveValue('3,50 m');
  await page.getByRole('textbox', { name: 'Espessura' }).fill('20 cm');
  await page.getByRole('textbox', { name: 'Espessura' }).press('Enter');
  await expect(page.getByRole('textbox', { name: 'Espessura' })).toHaveValue('0,20 m');

  // A parede ligada esticou até o novo fim: 0,5 m para o lado e 2 m para baixo.
  await clickAt(page, [3250, 1000]);
  await expect(lengthField(page)).toHaveValue('2,06 m');
});

test('arrastar uma parede estica as ligadas; Ctrl+Z desfaz', async ({ page }) => {
  await drawWalls(page, [0, 0], [3000, 0], [3000, 2000]);
  await drag(page, [1500, 0], [1500, 1000]);
  await clickAt(page, [3000, 1500]);
  await expect(lengthField(page)).toHaveValue('1,00 m');
  await page.keyboard.press('Control+z');
  await expect(lengthField(page)).toHaveValue('2,00 m');
});

test('arrastar um canto até outro une os dois e fecha o contorno', async ({ page }) => {
  await drawWalls(page, [0, 0], [3000, 0], [3000, 2000], [500, 500]);
  expect(await wallCount(page)).toBe(3);
  await clickAt(page, [1750, 1250]);
  await drag(page, [500, 500], [20, 20]);
  expect(await wallCount(page)).toBe(3);
  await clickAt(page, [1500, 1000]);
  await expect(lengthField(page)).toHaveValue('3,61 m');
});

test('apagar a parede de um T reúne a parede dividida', async ({ page }) => {
  await drawWalls(page, [-2000, 0], [2000, 0]);
  await drawWalls(page, [0, 2000], [0, 0]);
  expect(await wallCount(page)).toBe(3);
  await clickAt(page, [0, 1000]);
  await page.keyboard.press('Delete');
  expect(await wallCount(page)).toBe(1);
  await clickAt(page, [1000, 0]);
  await expect(lengthField(page)).toHaveValue('4,00 m');
});
