import { expect, test, type Page } from '@playwright/test';
import type Konva from 'konva';
import { canvasCenter, openEditor } from './helpers';

let pageErrors: string[] = [];

/** Pontos em mm do documento (projeto novo: origem no centro, 1 px = 10 mm). */
async function clickAt(page: Page, ...points: [number, number][]) {
  const { x, y } = await canvasCenter(page);
  for (const [mx, my] of points) await page.mouse.click(x + mx / 10, y + my / 10);
}

const texts = (page: Page, name: string) =>
  page.evaluate(
    (n) => window.Konva.stages[0]?.find<Konva.Text>(`.${n}`).map((t) => t.text()) ?? [],
    name,
  );

test.beforeEach(async ({ page }) => {
  pageErrors = await openEditor(page);
  // Casa 6 × 4 m (eixos) com parede no meio; paredes de 15 cm.
  await page.keyboard.press('w');
  await clickAt(page, [-3000, -2000], [3000, -2000], [3000, 2000], [-3000, 2000], [-3000, -2000]);
  await clickAt(page, [0, 2000], [0, -2000]);
  await page.keyboard.press('Escape');
});

test.afterEach(() => {
  expect(pageErrors, 'erros de JavaScript na página').toEqual([]);
});

test('clique dentro das paredes cria o ambiente com a área útil', async ({ page }) => {
  await page.keyboard.press('a');
  await clickAt(page, [-1500, 0]);
  expect(await texts(page, 'room-area')).toEqual(['10,97 m²']);
  await expect(page.getByLabel('Área útil')).toHaveText('10,97 m²');
  await expect(page.getByLabel('Perímetro')).toHaveText('13,40 m');

  await page.getByRole('button', { name: 'Cozinha' }).click();
  expect(await texts(page, 'room-name')).toEqual(['Cozinha']);

  // De novo no mesmo lugar: recusa.
  await clickAt(page, [-1000, 500]);
  await expect(page.getByText('Este ambiente já existe', { exact: true })).toBeVisible();
});

test('o ambiente acompanha a parede; apagar a parede o deixa livre e Religar volta', async ({
  page,
}) => {
  await page.keyboard.press('a');
  await clickAt(page, [1500, 0]);
  await page.keyboard.press('v');

  // Arrasta a parede da direita 1 m para fora: 3,85 × 3,85 = 14,82 m².
  const { x, y } = await canvasCenter(page);
  await page.mouse.move(x + 300, y);
  await page.mouse.down();
  await page.mouse.move(x + 400, y, { steps: 8 });
  await page.mouse.up();
  expect(await texts(page, 'room-area')).toEqual(['14,82 m²']);

  // Apaga a parede do meio: o ambiente vira polígono livre, com a mesma área.
  await clickAt(page, [0, -1000]);
  await page.keyboard.press('Delete');
  expect(await texts(page, 'room-area')).toEqual(['14,82 m²']);

  // Clique no piso seleciona o ambiente; Religar pega a região fechada inteira (7 × 4 m de eixos).
  await clickAt(page, [2000, 1000]);
  await expect(page.getByText('Polígono livre: não acompanha as paredes.')).toBeVisible();
  await page.getByRole('button', { name: 'Religar às paredes' }).click();
  await expect(page.getByText(/^Ligado às paredes/)).toBeVisible();
  expect(await texts(page, 'room-area')).toEqual(['26,37 m²']);
});

test('polígono livre fora das paredes; Esc cancela; fica salvo', async ({ page }) => {
  await page.keyboard.press('a');
  await clickAt(page, [-3000, 2000], [0, 2000], [0, 3500]);
  await page.keyboard.press('Escape');
  expect(await texts(page, 'room-area')).toEqual([]);

  await clickAt(page, [-3000, 2000], [0, 2000], [0, 3500], [-3000, 3500]);
  await page.keyboard.press('Enter');
  expect(await texts(page, 'room-area')).toEqual(['4,50 m²']);
  await expect(page.getByText('Polígono livre: não acompanha as paredes.')).toBeVisible();

  await page.getByRole('button', { name: 'Voltar aos projetos (salva antes)' }).click();
  await page.getByRole('button', { name: /^Projeto de teste/ }).click();
  await expect.poll(() => texts(page, 'room-area')).toEqual(['4,50 m²']);
});
