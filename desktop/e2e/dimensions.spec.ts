import { expect, test, type Page } from '@playwright/test';
import type Konva from 'konva';
import { canvasCenter, openEditor } from './helpers';

let pageErrors: string[] = [];

/** Pontos em mm do documento (projeto novo: origem no centro, 1 px = 10 mm). */
async function clickAt(page: Page, ...points: [number, number][]) {
  const { x, y } = await canvasCenter(page);
  for (const [mx, my] of points) await page.mouse.click(x + mx / 10, y + my / 10);
}

const dimTexts = (page: Page) =>
  page.evaluate(
    () => window.Konva.stages[0]?.find<Konva.Text>('.dimension-text').map((t) => t.text()) ?? [],
  );

test.beforeEach(async ({ page }) => {
  pageErrors = await openEditor(page);
  await page.keyboard.press('w');
  await clickAt(page, [-3000, -2000], [3000, -2000], [3000, 2000], [-3000, 2000], [-3000, -2000]);
  await page.keyboard.press('Escape');
  await page.keyboard.press('m');
  await expect(page.getByRole('button', { name: 'Cota (M)' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test.afterEach(() => {
  expect(pageErrors, 'erros de JavaScript na página').toEqual([]);
});

test('cota entre cantos acompanha a parede; Esc cancela', async ({ page }) => {
  await clickAt(page, [-3000, -2000], [3000, -2000]);
  await page.keyboard.press('Escape');
  expect(await dimTexts(page)).toEqual([]);

  await clickAt(page, [-3000, -2000], [3000, -2000], [0, -2800]);
  expect(await dimTexts(page)).toEqual(['6,00 m']);
  await expect(page.getByLabel('Medida')).toHaveText('6,00 m');
  await expect(page.getByText('canto de parede (acompanha)')).toHaveCount(2);

  // Arrasta a parede da direita 1 m: a cota passa a 7,00 m.
  await page.keyboard.press('v');
  const { x, y } = await canvasCenter(page);
  await page.mouse.move(x + 300, y);
  await page.mouse.down();
  await page.mouse.move(x + 400, y, { steps: 8 });
  await page.mouse.up();
  expect(await dimTexts(page)).toEqual(['7,00 m']);
});

test('cota interna de face a face; arrastar a linha muda o afastamento', async ({ page }) => {
  await clickAt(page, [-2950, 0], [2950, 0], [0, 500]);
  expect(await dimTexts(page)).toEqual(['5,85 m']);
  await expect(page.getByText('face de parede (acompanha)')).toHaveCount(2);
  await expect(page.getByRole('textbox', { name: 'Afastamento' })).toHaveValue('0,50 m');

  await page.keyboard.press('v');
  const { x, y } = await canvasCenter(page);
  await page.mouse.move(x, y + 50);
  await page.mouse.down();
  await page.mouse.move(x, y + 100, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByRole('textbox', { name: 'Afastamento' })).toHaveValue('1,00 m');
  await expect(
    page.getByRole('button', { name: 'Desfazer: Mover linha de cota (Ctrl+Z)' }),
  ).toBeVisible();
});

test('apagar a parede (e seus cantos) deixa as pontas fixas; cota salva ao reabrir', async ({
  page,
}) => {
  // Parede avulsa abaixo da casa, cotada de canto a canto.
  await page.keyboard.press('w');
  await clickAt(page, [-2000, 3000], [2000, 3000]);
  await page.keyboard.press('Escape');
  await page.keyboard.press('m');
  await clickAt(page, [-2000, 3000], [2000, 3000], [0, 3600]);
  expect(await dimTexts(page)).toEqual(['4,00 m']);

  await page.keyboard.press('v');
  await clickAt(page, [0, 3000]);
  await page.keyboard.press('Delete');
  expect(await dimTexts(page)).toEqual(['4,00 m']);
  await clickAt(page, [0, 3600]);
  await expect(page.getByText('ponto fixo')).toHaveCount(2);

  await page.getByRole('button', { name: 'Voltar aos projetos (salva antes)' }).click();
  await page.getByRole('button', { name: /^Projeto de teste/ }).click();
  await expect.poll(() => dimTexts(page)).toEqual(['4,00 m']);
});
