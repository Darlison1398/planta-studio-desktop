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

async function drag(page: Page, from: [number, number], to: [number, number]) {
  const { x, y } = await canvasCenter(page);
  await page.mouse.move(x + from[0] / 10, y + from[1] / 10);
  await page.mouse.down();
  await page.mouse.move(x + to[0] / 10, y + to[1] / 10, { steps: 8 });
  await page.mouse.up();
}

const field = (page: Page, name: string) => page.getByRole('textbox', { name });

test('selecionar porta: arrastar na parede, editar medidas e distâncias, inverter', async ({
  page,
}) => {
  await page.keyboard.press('d');
  await clickAt(page, [-2000, 0]);
  await page.keyboard.press('v');

  await clickAt(page, [-2000, 0]);
  await expect(field(page, 'Largura')).toHaveValue('0,80 m');
  await expect(field(page, 'Distância à esquerda')).toHaveValue('0,60 m');
  await expect(field(page, 'Distância à direita')).toHaveValue('4,60 m');

  // Desliza 1 m para a direita (encaixe na grade).
  await drag(page, [-2000, 0], [-1000, 30]);
  await expect(field(page, 'Distância à esquerda')).toHaveValue('1,60 m');
  await expect(page.getByRole('button', { name: 'Desfazer: Mover porta (Ctrl+Z)' })).toBeVisible();

  await field(page, 'Distância à direita').fill('50 cm');
  await field(page, 'Distância à direita').press('Enter');
  await expect(field(page, 'Distância à esquerda')).toHaveValue('4,70 m');

  await field(page, 'Largura').fill('90 cm');
  await field(page, 'Largura').press('Enter');
  await expect(field(page, 'Distância à direita')).toHaveValue('0,45 m');

  await field(page, 'Altura').fill('3 m');
  await field(page, 'Altura').press('Enter');
  await expect(page.getByText('Passa da altura da parede')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Inverter dobradiça' }).click();
  await expect(
    page.getByRole('button', { name: 'Desfazer: Inverter dobradiça (Ctrl+Z)' }),
  ).toBeVisible();

  // Delete apaga só a porta.
  await clickAt(page, [2100, 0]); // meio da porta (1,65 m a 2,55 m do centro)
  await page.keyboard.press('Delete');
  expect(await count(page, '.door')).toBe(0);
  expect(await count(page, '.wall')).toBe(1);
});

test('tipo de porta: de correr no painel muda o símbolo e vale para a próxima porta', async ({
  page,
}) => {
  const lines = (p: Page) =>
    p.evaluate(() =>
      (window.Konva.stages[0]?.find<Konva.Group>('.door') ?? []).map(
        (g) => g.getChildren().length - 1, // menos a área de clique
      ),
    );
  await page.keyboard.press('d');
  await clickAt(page, [-2000, 0]);
  await page.keyboard.press('v');
  await clickAt(page, [-2000, 0]);
  expect(await lines(page)).toEqual([2]); // folha e arco

  await page.getByRole('radio', { name: 'De correr aparente' }).check();
  await expect(
    page.getByRole('button', { name: 'Desfazer: Tipo da porta (Ctrl+Z)' }),
  ).toBeVisible();
  expect(await lines(page)).toEqual([3]); // folha e seta (haste e ponta)
  await expect(page.getByRole('button', { name: 'Inverter sentido' })).toBeVisible();

  // Embutida não tem "lado": o botão some.
  await page.getByRole('radio', { name: 'De correr embutida' }).check();
  await expect(page.getByRole('button', { name: 'Inverter lado' })).toHaveCount(0);

  // Com o foco no rádio, o atalho D ainda troca de ferramenta; a nova porta sai embutida.
  await page.keyboard.press('d');
  await clickAt(page, [1500, 0]);
  expect(await lines(page)).toEqual([5, 5]);

  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  expect(await lines(page)).toEqual([3]);
});
