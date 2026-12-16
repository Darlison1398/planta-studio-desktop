import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { canvasCenter, openEditor } from './helpers';

let pageErrors: string[] = [];

async function clickAt(page: Page, ...points: (readonly [number, number])[]) {
  const { x, y } = await canvasCenter(page);
  for (const [mx, my] of points) await page.mouse.click(x + mx / 10, y + my / 10);
}

async function house(page: Page) {
  await page.keyboard.press('w');
  await clickAt(page, [-3000, -2000], [3000, -2000], [3000, 2000], [-3000, 2000], [-3000, -2000]);
  await page.keyboard.press('Escape');
  await page.keyboard.press('v');
}

test.afterEach(() => {
  expect(pageErrors, 'erros de JavaScript na página').toEqual([]);
});

test('fora do aplicativo o render avisa que só funciona no app', async ({ page }) => {
  pageErrors = await openEditor(page);
  await house(page);
  await page.keyboard.press('Control+3');
  await page.getByRole('button', { name: 'Render realista' }).click();
  const dialog = page.getByRole('dialog', { name: 'Render realista' });
  await expect(dialog.getByRole('alert')).toHaveText(
    'O render realista funciona só no aplicativo.',
  );
});

test('render realista: chave, confirmação com o que vai ser enviado, resultado e salvar', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem('planta.fakeRender', '1');
  });
  pageErrors = await openEditor(page);
  await house(page);
  await page.keyboard.press('Control+3');
  await page.getByRole('button', { name: 'Render realista' }).click();
  const dialog = page.getByRole('dialog', { name: 'Render realista' });

  // Sem chave: não dá para continuar.
  const next = dialog.getByRole('button', { name: 'Continuar…' });
  await expect(next).toBeDisabled();
  await dialog.getByLabel('Chave da API do Google').fill('AIza-chave-de-teste-123');
  await dialog.getByRole('button', { name: 'Salvar no chaveiro' }).click();
  await expect(dialog.getByText('Chave salva no chaveiro do sistema.')).toBeVisible();

  await dialog.getByRole('radio', { name: 'Aconchegante' }).check();
  await dialog.getByRole('textbox', { name: 'Detalhes' }).fill('sofá verde');
  await next.click();

  // Confirmação: mostra a imagem e o texto; nada foi enviado ainda.
  const confirm = page.getByRole('dialog', { name: 'Confirmar envio ao Google' });
  await expect(confirm.getByRole('img', { name: 'Imagem que será enviada' })).toBeVisible();
  await expect(confirm.getByText('1280 × 720 px, JPEG', { exact: false })).toBeVisible();
  const prompt = confirm.getByLabel('Texto enviado');
  await expect(prompt).toContainText('Estilo: aconchegante');
  await expect(prompt).toContainText('Detalhes: sofá verde');
  expect(
    await page.evaluate(() => (window as { __lastRender?: unknown }).__lastRender),
  ).toBeUndefined();

  await confirm.getByRole('button', { name: 'Enviar ao Google' }).click();
  const result = page.getByRole('dialog', { name: 'Render realista pronto' });
  await expect(result.getByRole('img', { name: 'Render realista' })).toBeVisible();
  await expect(result.getByText(/^1280 × 720 px\./)).toBeVisible();
  const sent = await page.evaluate(
    () => (window as { __lastRender?: { prompt: string; model: string } }).__lastRender,
  );
  expect(sent?.model).toBe('gemini-2.5-flash-image');
  expect(sent?.prompt).toContain('sofá verde');

  const download = page.waitForEvent('download');
  await result.getByRole('button', { name: 'Salvar imagem…' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('Projeto de teste - Render 3D.png');
  const bytes = await readFile(await file.path());
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1280, 720]);

  // Erro do provedor aparece na confirmação, com "Tentar de novo".
  await result.getByRole('button', { name: 'Gerar outra' }).click();
  await dialog.getByRole('textbox', { name: 'Detalhes' }).fill('ERRO');
  await next.click();
  await confirm.getByRole('button', { name: 'Enviar ao Google' }).click();
  await expect(confirm.getByRole('alert')).toHaveText(
    'Limite de uso da API atingido (cota). Tente mais tarde.',
  );
  await expect(confirm.getByRole('button', { name: 'Tentar de novo' })).toBeEnabled();
});
