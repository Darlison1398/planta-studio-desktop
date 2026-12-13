import { expect, test } from '@playwright/test';
import { layerItems, openEditor } from './helpers';

test('arquivo que não é imagem é recusado com mensagem clara', async ({ page }) => {
  await openEditor(page);
  await page.setInputFiles('[data-testid=image-file-input]', {
    name: 'falso.png',
    mimeType: 'image/png',
    buffer: Buffer.from('isto não é uma imagem'),
  });
  await expect(
    page.getByText('Formato não suportado. Use PNG, JPG ou WEBP.', { exact: true }),
  ).toBeVisible();
  await expect(layerItems(page)).toHaveCount(1);
});
