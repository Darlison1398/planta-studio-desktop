import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { canvasCenter, openEditor } from './helpers';

let pageErrors: string[] = [];

/** Pontos em mm do documento (projeto novo: origem no centro, 1 px = 10 mm). */
async function clickAt(page: Page, ...points: (readonly [number, number])[]) {
  const { x, y } = await canvasCenter(page);
  for (const [mx, my] of points) await page.mouse.click(x + mx / 10, y + my / 10);
}

/**
 * Captura da vista 3D (PNG), para comparar antes e depois de girar ou editar. O que fica por
 * cima (barra, dica da caminhada) é mascarado; a coluna do painel Vistas fica de fora.
 */
async function shot(page: Page) {
  await page.mouse.move(5, 5);
  const box = await page.getByRole('img', { name: 'Vista 3D' }).boundingBox();
  if (!box) throw new Error('vista sem tamanho');
  // A coluna do painel Vistas (direita) fica de fora: ele cresce quando se salva uma vista.
  return page.screenshot({
    clip: { x: box.x, y: box.y, width: box.width - 260, height: box.height },
    mask: [
      page.getByRole('toolbar', { name: 'Vista 3D' }),
      page.getByRole('status', { name: 'Controles da caminhada' }),
    ],
  });
}

/** Fecha os avisos (ex.: "Imagem exportada"), que passam por cima da vista. */
async function dismissToasts(page: Page) {
  const close = page.getByRole('region', { name: /Notifications/ }).getByRole('button', {
    name: 'Fechar',
  });
  while ((await close.count()) > 0) await close.first().click();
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

test('caminhar com o teclado, sair com Esc; vista salva leva de volta ao mesmo lugar', async ({
  page,
}) => {
  await page.keyboard.press('Control+3');
  const orbit = await shot(page);

  await page.getByRole('button', { name: 'Caminhar' }).click();
  await expect(page.getByRole('status', { name: 'Controles da caminhada' })).toBeVisible();
  const start = await shot(page);
  expect(start.equals(orbit)).toBe(false);
  if (process.env.VIEW3D_SHOTS) writeFileSync(`${process.env.VIEW3D_SHOTS}/caminhada.png`, start);

  // W anda (e não vira a ferramenta Parede).
  await page.keyboard.down('w');
  await page.waitForTimeout(600);
  await page.keyboard.up('w');
  await expect(page.getByRole('img', { name: 'Vista 3D' })).toBeVisible();
  const walked = await shot(page);
  expect(walked.equals(start)).toBe(false);
  if (process.env.VIEW3D_SHOTS) writeFileSync(`${process.env.VIEW3D_SHOTS}/andou.png`, walked);

  // Salva aqui, sai (Esc volta à órbita de antes) e volta pela vista salva.
  await page.getByRole('button', { name: 'Salvar vista atual' }).click();
  await expect(page.getByRole('listitem', { name: 'Vista Vista 1' })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Desfazer: Salvar vista Vista 1 (Ctrl+Z)' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('status', { name: 'Controles da caminhada' })).toHaveCount(0);
  const back = await shot(page);
  if (process.env.VIEW3D_SHOTS) {
    writeFileSync(`${process.env.VIEW3D_SHOTS}/orbita.png`, orbit);
    writeFileSync(`${process.env.VIEW3D_SHOTS}/voltou.png`, back);
  }
  expect(back.equals(orbit)).toBe(true);

  await page.getByRole('button', { name: 'Vista 1', exact: true }).click();
  await expect(page.getByRole('status', { name: 'Controles da caminhada' })).toBeVisible();
  expect((await shot(page)).equals(walked)).toBe(true);
});

test('exportar imagem da vista 3D: câmera atual em PNG 4K e vista salva em JPG', async ({
  page,
}) => {
  await page.keyboard.press('Control+3');
  const dialog = page.getByRole('dialog', { name: 'Exportar imagem 3D' });

  // Ctrl+E no 3D abre a exportação 3D (na planta abre a da planta).
  await page.keyboard.press('Control+e');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('img', { name: 'Prévia da exportação 3D' })).toBeVisible();
  await dialog.getByRole('radio', { name: /4K/ }).check();
  await expect(dialog.getByText('3840 × 2160 px')).toBeVisible();

  let download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Exportar…' }).click();
  let file = await download;
  expect(file.suggestedFilename()).toBe('Projeto de teste - 3D.png');
  let bytes = await readFile(await file.path());
  expect([...bytes.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([3840, 2160]);
  if (process.env.VIEW3D_SHOTS) writeFileSync(`${process.env.VIEW3D_SHOTS}/export-4k.png`, bytes);
  await expect(page.getByText('Imagem exportada', { exact: true })).toBeVisible();
  await expect(dialog).toBeHidden();

  // A vista na tela não mudou com a exportação.
  await dismissToasts(page);
  const screen = await shot(page);

  // Vista de caminhada salva, exportada em JPG quadrado.
  await page.getByRole('button', { name: 'Caminhar' }).click();
  await page.getByRole('button', { name: 'Salvar vista atual' }).click();
  await page.keyboard.press('Escape');
  expect((await shot(page)).equals(screen)).toBe(true);
  await page.getByRole('button', { name: 'Exportar imagem', exact: true }).click();
  await dialog.getByRole('combobox', { name: 'Câmera' }).selectOption({ label: 'Vista 1' });
  await dialog.getByRole('radio', { name: 'JPG' }).check();
  await dialog.getByRole('radio', { name: '1:1' }).check();
  await dialog.getByRole('radio', { name: /Full HD/ }).check();
  download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Exportar…' }).click();
  file = await download;
  expect(file.suggestedFilename()).toBe('Projeto de teste - Vista 1.jpg');
  bytes = await readFile(await file.path());
  expect([...bytes.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
  if (process.env.VIEW3D_SHOTS)
    writeFileSync(`${process.env.VIEW3D_SHOTS}/export-vista.jpg`, bytes);
  await expect(dialog).toBeHidden();
  await dismissToasts(page);
  const after = await shot(page);
  if (process.env.VIEW3D_SHOTS) {
    writeFileSync(`${process.env.VIEW3D_SHOTS}/tela-antes.png`, screen);
    writeFileSync(`${process.env.VIEW3D_SHOTS}/tela-depois.png`, after);
  }
  expect(after.equals(screen)).toBe(true);
});

test('copiar pedido para IA: texto com o estilo e a regra de manter a geometria', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.keyboard.press('Control+3');
  await page.keyboard.press('Control+e');
  const dialog = page.getByRole('dialog', { name: 'Exportar imagem 3D' });
  await dialog.getByRole('combobox', { name: 'Estilo do pedido' }).selectOption('Aconchegante');
  await dialog.getByRole('button', { name: 'Copiar pedido para IA' }).click();
  await expect(page.getByText('Pedido copiado', { exact: true })).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain('vista de cima');
  expect(text).toContain('Não acrescente nem remova paredes');
  expect(text).toContain('Estilo: aconchegante');
});

test('fundo claro: troca o fundo, volta igual e é lembrado ao reabrir', async ({ page }) => {
  await page.keyboard.press('Control+3');
  const dark = await shot(page);
  const toggle = page.getByRole('button', { name: 'Fundo claro' });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  const light = await shot(page);
  if (process.env.VIEW3D_SHOTS) writeFileSync(`${process.env.VIEW3D_SHOTS}/fundo-claro.png`, light);
  if (process.env.VIEW3D_SHOTS)
    await page.screenshot({ path: `${process.env.VIEW3D_SHOTS}/fundo-claro-tela.png` });
  expect(light.equals(dark)).toBe(false);
  // Lembrado: sai e volta da vista 3D, continua claro.
  await page.keyboard.press('Control+3');
  await page.keyboard.press('Control+3');
  await expect(page.getByRole('button', { name: 'Fundo claro' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Fundo claro' }).click();
  expect((await shot(page)).equals(dark)).toBe(true);
});
