import { expect, test, type Page } from '@playwright/test';
import { FIXTURE_PLANTA, createProject, imageNode, importPlanta, openHome } from './helpers';

let pageErrors: string[] = [];

test.beforeEach(async ({ page }) => {
  pageErrors = await openHome(page);
});

test.afterEach(() => {
  expect(pageErrors, 'erros de JavaScript na página').toEqual([]);
});

const status = (page: Page) => page.getByRole('banner').getByRole('status');

test('salvar, voltar e reabrir traz o desenho e a imagem de volta', async ({ page }) => {
  await createProject(page, 'Casa da praia');
  await expect(status(page)).toHaveText('Sem alterações');
  await importPlanta(page);
  await expect(status(page)).toHaveText('Alterações não salvas');

  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText(/^Salvo às \d\d:\d\d$/);

  await page.getByRole('button', { name: 'Voltar aos projetos (salva antes)' }).click();
  const row = page.getByRole('listitem', { name: 'Casa da praia' });
  await expect(row).toContainText('Alterado em');

  await row.getByRole('button', { name: /^Casa da praia/ }).click();
  await expect(page.getByRole('listitem', { name: 'Camada planta.png' })).toBeVisible();
  // A imagem foi recarregada do repositório e desenhada (não o contorno de imagem ausente).
  await expect.poll(() => imageNode(page)).toMatchObject({ width: 6000, height: 4000 });
  await expect(page.getByRole('button', { name: 'Nada para desfazer' })).toBeVisible();
});

test('voltar sem salvar salva antes', async ({ page }) => {
  await createProject(page, 'Rascunho');
  await importPlanta(page);
  await page.getByRole('button', { name: 'Voltar aos projetos (salva antes)' }).click();
  await page.getByRole('button', { name: /^Rascunho/ }).click();
  await expect(page.getByRole('listitem', { name: 'Camada planta.png' })).toBeVisible();
});

test('novo a partir de imagem cria projeto com o nome do arquivo', async ({ page }) => {
  await page.setInputFiles('[data-testid=home-image-file-input]', FIXTURE_PLANTA);
  await expect(page.getByRole('main', { name: 'Área de desenho' })).toBeVisible();
  await expect(page.getByRole('banner')).toContainText('planta');
  await expect(status(page)).toHaveText(/^Salvo às/);
});

test('renomear, duplicar e excluir pela lista', async ({ page }) => {
  await createProject(page, 'Casa');
  await page.getByRole('button', { name: 'Voltar aos projetos (salva antes)' }).click();
  const list = page.getByRole('list', { name: 'Projetos salvos' });

  await list.getByRole('listitem', { name: 'Casa' }).hover();
  await page.getByRole('button', { name: 'Renomear Casa' }).click();
  await page.getByRole('textbox', { name: 'Nome do projeto' }).fill('Sobrado');
  await page.keyboard.press('Enter');
  await expect(list.getByRole('listitem', { name: 'Sobrado' })).toBeVisible();

  await list.getByRole('listitem', { name: 'Sobrado' }).hover();
  await page.getByRole('button', { name: 'Duplicar Sobrado' }).click();
  await expect(list.getByRole('listitem', { name: 'Sobrado (cópia)' })).toBeVisible();

  await list.getByRole('listitem', { name: 'Sobrado', exact: true }).hover();
  await page.getByRole('button', { name: 'Excluir Sobrado', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Excluir' }).click();
  await expect(list.locator(':scope > li')).toHaveCount(1);
  await expect(list).toContainText('Sobrado (cópia)');
});

test('salva sozinho 2 s depois da última alteração', async ({ page }) => {
  await createProject(page, 'Automático');
  await importPlanta(page);
  await expect(status(page)).toHaveText('Alterações não salvas');
  await expect(status(page)).toHaveText(/^Salvo às/, { timeout: 5000 });
});

test('versões salvas: restaurar volta o desenho e Ctrl+Z desfaz', async ({ page }) => {
  await createProject(page, 'Versões');
  await importPlanta(page);
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText(/^Salvo às/);
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Delete');
  await page.keyboard.press('Control+s');
  await expect(page.getByRole('listitem', { name: 'Camada planta.png' })).toBeVisible();
  await expect.poll(() => imageNode(page)).toBeNull();

  await page.getByRole('button', { name: 'Versões salvas' }).click();
  const versions = page.getByRole('list', { name: 'Versões' }).locator(':scope > li');
  await expect(versions.nth(2)).toBeVisible();
  // A segunda da lista é a que tinha a imagem.
  await versions
    .nth(1)
    .getByRole('button', { name: /^Restaurar/ })
    .click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect.poll(() => imageNode(page)).not.toBeNull();
  await expect(status(page)).toHaveText(/^Salvo às/);

  await page.keyboard.press('Control+z');
  await expect.poll(() => imageNode(page)).toBeNull();
});
