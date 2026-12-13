import { expect, test, type Page } from '@playwright/test';
import type Konva from 'konva';
import { canvasCenter, lastOperation, layerItems, openEditor, selectedCount } from './helpers';

let pageErrors: string[] = [];

/** Pontos em mm do documento (projeto novo: origem no centro, 1 px = 10 mm). */
async function clickAt(page: Page, mx: number, my: number) {
  const { x, y } = await canvasCenter(page);
  await page.mouse.click(x + mx / 10, y + my / 10);
}

/** Móveis desenhados: centro, rotação e tamanho (pelo retângulo na tela, em mm). */
const furniture = (page: Page) =>
  page.evaluate(() =>
    (window.Konva.stages[0]?.find<Konva.Group>('.furniture') ?? []).map((g) => ({
      x: Math.round(g.x()),
      y: Math.round(g.y()),
      rotation: Math.round(g.rotation()),
    })),
  );

const catalog = (page: Page) => page.getByRole('complementary', { name: 'Catálogo de móveis' });

test.beforeEach(async ({ page }) => {
  pageErrors = await openEditor(page);
  await page.keyboard.press('b');
  await expect(catalog(page)).toBeVisible();
});

test.afterEach(() => {
  expect(pageErrors, 'erros de JavaScript na página').toEqual([]);
});

test('busca e categorias filtram o catálogo; sair da ferramenta fecha o painel', async ({
  page,
}) => {
  await catalog(page).getByRole('button', { name: 'Banheiro' }).click();
  await expect(catalog(page).getByRole('listitem')).toHaveCount(4);
  await catalog(page).getByRole('button', { name: 'Todas' }).click();
  await page.getByRole('searchbox', { name: 'Buscar móvel' }).fill('geladeira');
  await expect(catalog(page).getByRole('listitem')).toHaveCount(1);
  await expect(catalog(page).getByText('0,70 × 0,70 m')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Buscar móvel' }).fill('xyz');
  await expect(catalog(page).getByText('Nada encontrado.')).toBeVisible();

  await page.getByRole('searchbox', { name: 'Buscar móvel' }).blur();
  await page.keyboard.press('v');
  await expect(catalog(page)).toBeHidden();
});

test('colocar: item preso ao cursor, R gira, clique coloca e continua, Esc solta', async ({
  page,
}) => {
  await catalog(page).getByRole('button', { name: 'Cama de casal', exact: true }).click();
  await page.keyboard.press('r');
  await clickAt(page, 1000, 1000);
  await clickAt(page, -2000, 1000);
  await page.keyboard.press('Escape');
  await clickAt(page, 0, -2000); // sem item: não coloca
  // As bordas encaixam na grade de 10 cm (girada: 1,88 × 1,38 m → centro em 1040, 990).
  expect(await furniture(page)).toEqual([
    { x: 1040, y: 990, rotation: 90 },
    { x: -1960, y: 990, rotation: 90 },
  ]);
  expect(await lastOperation(page)).toBe('Desfazer: Colocar cama de casal (Ctrl+Z)');
  await expect(layerItems(page).filter({ hasText: 'Móveis' })).toHaveCount(1);

  // Selecionar e mover (caixa de transformação, como as imagens); Ctrl+D duplica; Delete apaga.
  await page.keyboard.press('v');
  await clickAt(page, 1000, 1000);
  expect(await selectedCount(page)).toBe(1);
  await expect(page.getByRole('textbox', { name: 'Largura' })).toHaveValue('1,38 m');
  await expect(page.getByRole('textbox', { name: 'Profundidade' })).toHaveValue('1,88 m');
  const { x, y } = await canvasCenter(page);
  await page.mouse.move(x + 100, y + 100);
  await page.mouse.down();
  await page.mouse.move(x + 150, y + 100, { steps: 6 });
  await page.mouse.up();
  expect((await furniture(page))[0]).toEqual({ x: 1540, y: 990, rotation: 90 });
  await page.keyboard.press('Control+d');
  expect(await furniture(page)).toHaveLength(3);
  await page.keyboard.press('Delete');
  expect(await furniture(page)).toHaveLength(2);
});

test('móveis são salvos com o projeto', async ({ page }) => {
  await catalog(page).getByRole('button', { name: 'Sofá 3 lugares', exact: true }).click();
  await clickAt(page, 0, 0);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Voltar aos projetos (salva antes)' }).click();
  await page.getByRole('button', { name: /^Projeto de teste/ }).click();
  await expect.poll(() => furniture(page)).toEqual([{ x: 50, y: 25, rotation: 0 }]);
});
