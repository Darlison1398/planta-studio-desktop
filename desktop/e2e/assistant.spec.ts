import { expect, test } from '@playwright/test';
import { openEditor } from './helpers';

test('no navegador, o Assistente avisa que só funciona no aplicativo', async ({ page }) => {
  const errors = await openEditor(page);
  await page.getByRole('button', { name: 'Assistente' }).click();
  const panel = page.getByRole('complementary', { name: 'Assistente' });
  await expect(panel.getByText('Indisponível no navegador')).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Iniciar serviço' })).toHaveCount(0);
  // O catálogo de móveis ocupa o mesmo lugar enquanto a ferramenta Móveis está ativa.
  await page.keyboard.press('b');
  await expect(panel).toBeHidden();
  await page.keyboard.press('v');
  await expect(panel).toBeVisible();
  await panel.getByRole('button', { name: 'Fechar assistente' }).click();
  await expect(panel).toBeHidden();
  expect(errors).toEqual([]);
});
