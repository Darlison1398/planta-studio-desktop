import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { canvasCenter, openEditor } from './helpers';

let pageErrors: string[] = [];

/** Pontos em mm do documento (projeto novo: origem no centro, 1 px = 10 mm). */
async function clickAt(page: Page, ...points: (readonly [number, number])[]) {
  const { x, y } = await canvasCenter(page);
  for (const [mx, my] of points) await page.mouse.click(x + mx / 10, y + my / 10);
}

/**
 * Captura da vista 3D (PNG), para comparar antes e depois de girar ou editar. A barra que fica
 * por cima (botão Enquadrar e dica) é mascarada: hover e foco do botão não contam.
 */
async function shot(page: Page) {
  await page.mouse.move(5, 5);
  return page
    .getByRole('img', { name: 'Vista 3D' })
    .screenshot({ mask: [page.getByRole('toolbar', { name: 'Vista 3D' })] });
}

test.beforeEach(async ({ page }) => {
  pageErrors = await openEditor(page);
  // Casa 6 × 4 m com parede no meio, porta na parede do meio e janela na de baixo.
  await page.keyboard.press('w');
  await clickAt(page, [-3000, -2000], [3000, -2000], [3000, 2000], [-3000, 2000], [-3000, -2000]);
  await clickAt(page, [0, 2000], [0, -2000]);
  await page.keyboard.press('Escape');
  await page.keyboard.press('d');
  await clickAt(page, [0, 0]);
  await page.keyboard.press('j');
  await clickAt(page, [-1500, 2000]);
  await page.keyboard.press('a');
  await clickAt(page, [-1500, 0], [1500, 0]);
  await page.keyboard.press('Escape');
  // Móveis: sofá e mesa na sala (esquerda), cama no quarto (direita).
  const catalog = page.getByRole('complementary', { name: 'Catálogo de móveis' });
  await page.keyboard.press('b');
  for (const [name, at] of [
    ['Sofá 3 lugares', [-1500, 1400]],
    ['Mesa 4 lugares', [-1700, -700]],
    ['Cama de casal', [1500, -900]],
  ] as const) {
    await catalog.getByRole('button', { name, exact: true }).click();
    await clickAt(page, at);
  }
  await page.keyboard.press('Escape');
  await page.keyboard.press('v');
});

test.afterEach(() => {
  expect(pageErrors, 'erros de JavaScript na página').toEqual([]);
});

test('Ctrl+3 abre a vista 3D com WebGL; arrastar gira; voltar mostra a planta', async ({
  page,
}, testInfo) => {
  await page.keyboard.press('Control+3');
  const view = page.getByRole('img', { name: 'Vista 3D' });
  await expect(view).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enquadrar' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Voltar à planta (Ctrl+3)' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const before = await shot(page);
  await testInfo.attach('vista-3d', { body: before, contentType: 'image/png' });
  if (process.env.VIEW3D_SHOTS) writeFileSync(`${process.env.VIEW3D_SHOTS}/inicial.png`, before);

  const box = await view.boundingBox();
  if (!box) throw new Error('vista sem tamanho');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 200, box.y + box.height / 2, { steps: 10 });
  await page.mouse.up();
  const rotated = await shot(page);
  if (process.env.VIEW3D_SHOTS) writeFileSync(`${process.env.VIEW3D_SHOTS}/girada.png`, rotated);
  expect(rotated.equals(before)).toBe(false);

  // Enquadrar volta exatamente à câmera inicial.
  await page.getByRole('button', { name: 'Enquadrar' }).click();
  const reframed = await shot(page);
  if (process.env.VIEW3D_SHOTS)
    writeFileSync(`${process.env.VIEW3D_SHOTS}/enquadrada.png`, reframed);
  expect(reframed.equals(before)).toBe(true);

  await page.keyboard.press('Control+3');
  await expect(view).toHaveCount(0);
  await expect(page.getByRole('button', { name: '100%' })).toBeVisible();
});

test('desfazer na vista 3D atualiza a cena; ferramenta pelo teclado volta à planta', async ({
  page,
}) => {
  await page.keyboard.press('Control+3');
  const before = await shot(page);
  await page.keyboard.press('Control+z'); // desfaz o segundo ambiente (piso some)
  await expect.poll(async () => (await shot(page)).equals(before)).toBe(false);

  await page.keyboard.press('w');
  await expect(page.getByRole('img', { name: 'Vista 3D' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Parede (W)' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('cor das paredes do ambiente e cor do móvel aparecem no 3D', async ({ page }) => {
  await page.keyboard.press('Control+3');
  const before = await shot(page);
  await page.keyboard.press('Control+3');

  // Sala (esquerda): clicar num ponto livre do piso seleciona o ambiente.
  await clickAt(page, [-500, 600]);
  await page
    .getByRole('radiogroup', { name: 'Cor das paredes' })
    .getByRole('radio', { name: 'Verde sálvia' })
    .click();
  if (process.env.VIEW3D_SHOTS) {
    await page
      .getByRole('complementary', { name: 'Painel lateral' })
      .screenshot({ path: `${process.env.VIEW3D_SHOTS}/painel-ambiente.png` });
  }
  await expect(
    page.getByRole('button', { name: 'Desfazer: Cor das paredes (Ctrl+Z)' }),
  ).toBeVisible();

  // Cama (direita).
  await clickAt(page, [1500, -700]);
  await page
    .getByRole('radiogroup', { name: 'Cor do móvel' })
    .getByRole('radio', { name: 'Azul' })
    .click();
  if (process.env.VIEW3D_SHOTS) {
    await page
      .getByRole('complementary', { name: 'Painel lateral' })
      .screenshot({ path: `${process.env.VIEW3D_SHOTS}/painel-movel.png` });
  }
  await expect(page.getByRole('button', { name: 'Desfazer: Cor do móvel (Ctrl+Z)' })).toBeVisible();

  await page.keyboard.press('Control+3');
  const colored = await shot(page);
  if (process.env.VIEW3D_SHOTS) writeFileSync(`${process.env.VIEW3D_SHOTS}/cores.png`, colored);
  expect(colored.equals(before)).toBe(false);

  // Desfazer as duas cores volta à imagem original.
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await shot(page)).equals(before)).toBe(true);
});
