import { expect, test, type Page } from '@playwright/test';
import type Konva from 'konva';
import { canvasCenter, openEditor } from './helpers';

let pageErrors: string[] = [];

/** Pontos em mm do documento (projeto novo: origem no centro, 1 px = 10 mm). */
async function clickAt(page: Page, ...points: [number, number][]) {
  const { x, y } = await canvasCenter(page);
  for (const [mx, my] of points) await page.mouse.click(x + mx / 10, y + my / 10);
}

const count = (page: Page, selector: string) =>
  page.evaluate((s) => window.Konva.stages[0]?.find(s).length ?? 0, selector);

test.beforeEach(async ({ page }) => {
  pageErrors = await openEditor(page);
  await page.keyboard.press('w');
  await clickAt(page, [-3000, 0], [3000, 0]);
  await page.keyboard.press('Escape');
});

test.afterEach(() => {
  expect(pageErrors, 'erros de JavaScript na página').toEqual([]);
});

test('colocar porta e janela; prévia mostra as distâncias até os cantos', async ({ page }) => {
  await page.keyboard.press('d');
  await expect(page.getByRole('button', { name: 'Porta (D)' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const { x, y } = await canvasCenter(page);
  await page.mouse.move(x - 200, y + 4);
  const gaps = await page.evaluate(() =>
    window.Konva.stages[0]?.find<Konva.Text>('.opening-gap').map((t) => t.text()),
  );
  expect(gaps).toEqual(['0,60 m', '4,60 m']);
  await clickAt(page, [-2000, 40]);
  expect(await count(page, '.door')).toBe(1);
  await expect(
    page.getByRole('button', { name: 'Desfazer: Colocar porta (Ctrl+Z)' }),
  ).toBeVisible();

  await page.keyboard.press('j');
  await clickAt(page, [1500, 0]);
  expect(await count(page, '.window')).toBe(1);

  // Sobre a porta: recusa com aviso.
  await clickAt(page, [-1800, 0]);
  await expect(page.getByText('Não foi possível colocar a janela', { exact: true })).toBeVisible();
  expect(await count(page, '.opening')).toBe(2);

  await page.keyboard.press('Control+z');
  expect(await count(page, '.window')).toBe(0);
});

test('apagar a parede apaga as aberturas; ficam salvas ao reabrir', async ({ page }) => {
  await page.keyboard.press('d');
  await clickAt(page, [-2000, 0]);
  await page.keyboard.press('j');
  await clickAt(page, [1500, 0]);

  await page.getByRole('button', { name: 'Voltar aos projetos (salva antes)' }).click();
  await page.getByRole('button', { name: /^Projeto de teste/ }).click();
  await expect(page.getByRole('main', { name: 'Área de desenho' })).toBeVisible();
  await expect.poll(() => count(page, '.opening')).toBe(2);

  await page.keyboard.press('v');
  await clickAt(page, [0, 0]);
  await page.keyboard.press('Delete');
  expect(await count(page, '.opening')).toBe(0);
  expect(await count(page, '.wall')).toBe(0);
});
