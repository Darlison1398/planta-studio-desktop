import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { canvasCenter, openEditor } from './helpers';

let pageErrors: string[] = [];

/** Pontos em mm do documento (projeto novo: origem no centro, 1 px = 10 mm). */
async function clickAt(page: Page, ...points: (readonly [number, number])[]) {
  const { x, y } = await canvasCenter(page);
  for (const [mx, my] of points) await page.mouse.click(x + mx / 10, y + my / 10);
}

test.beforeEach(async ({ page }) => {
  pageErrors = await openEditor(page);
  // Casa 6 × 4 m com parede no meio e dois ambientes.
  await page.keyboard.press('w');
  await clickAt(page, [-3000, -2000], [3000, -2000], [3000, 2000], [-3000, 2000], [-3000, -2000]);
  await clickAt(page, [0, 2000], [0, -2000]);
  await page.keyboard.press('Escape');
  await page.keyboard.press('a');
  await clickAt(page, [-1500, 0], [1500, 0]);
  await page.keyboard.press('Escape');
  await page.keyboard.press('v');
});

test.afterEach(() => {
  expect(pageErrors, 'erros de JavaScript na página').toEqual([]);
});

test('Ctrl+P exporta a prancha em PDF: A4 deitada em escala, carimbo e quadro de áreas', async ({
  page,
}) => {
  await page.keyboard.press('Control+p');
  const dialog = page.getByRole('dialog', { name: 'Exportar PDF' });
  await expect(dialog).toBeVisible();
  const preview = dialog.getByRole('img', { name: 'Prévia da prancha' });
  await expect(preview).toBeVisible();
  await expect(preview.getByText('QUADRO DE ÁREAS')).toBeVisible();
  // Automática: a maior escala em que a casa cabe numa A4 deitada.
  await expect(dialog.getByRole('combobox', { name: 'Escala' })).toContainText('Automática (1:50)');
  await expect(preview.getByText('1:50', { exact: true })).toBeVisible();

  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Exportar PDF…' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('Projeto de teste - Planta.pdf');
  const bytes = await readFile(await file.path());
  if (process.env.SHEET_OUT) writeFileSync(`${process.env.SHEET_OUT}/prancha.pdf`, bytes);
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
  const pdf = await PDFDocument.load(bytes);
  expect(pdf.getPageCount()).toBe(1);
  const { width, height } = pdf.getPage(0).getSize();
  // A4 deitada em pontos (297 × 210 mm).
  expect(width).toBeCloseTo((297 * 72) / 25.4, 1);
  expect(height).toBeCloseTo((210 * 72) / 25.4, 1);
  await expect(page.getByText('PDF exportado', { exact: true })).toBeVisible();
  await expect(
    page.getByText('Projeto de teste - Planta.pdf · A4 · 1:50', { exact: true }),
  ).toBeVisible();
  await expect(dialog).toBeHidden();
});

test('prancha: escala que não cabe avisa e desliga o Exportar; quadro de áreas opcional', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Exportar PDF (Ctrl+P)' }).click();
  const dialog = page.getByRole('dialog', { name: 'Exportar PDF' });
  const scale = dialog.getByRole('combobox', { name: 'Escala' });
  const exportButton = dialog.getByRole('button', { name: 'Exportar PDF…' });
  await dialog.getByRole('radio', { name: 'Em pé' }).check();
  // 1:20: os 6,1 m da casa dariam 305 mm, mais que a largura útil da A4 em pé.
  await scale.selectOption('1:20');
  await expect(dialog.getByRole('alert')).toHaveText(
    'Em 1:20 o desenho não cabe numa A4 em pé. Cabe em 1:50.',
  );
  await expect(exportButton).toBeDisabled();
  await dialog.getByRole('radio', { name: /A3/ }).check();
  await expect(dialog.getByRole('alert')).toHaveText(
    'Em 1:20 o desenho não cabe numa A3 em pé. Cabe em 1:25.',
  );
  await scale.selectOption('1:50');
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  await expect(exportButton).toBeEnabled();
  const preview = dialog.getByRole('img', { name: 'Prévia da prancha' });
  await expect(preview.getByText('QUADRO DE ÁREAS')).toBeVisible();
  await dialog.getByRole('checkbox', { name: 'Quadro de áreas' }).uncheck();
  await expect(preview.getByText('QUADRO DE ÁREAS')).toHaveCount(0);
});
