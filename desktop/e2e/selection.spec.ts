import { expect, test } from '@playwright/test';
import {
  anchorCenter,
  canvasCenter,
  drag,
  imageNode,
  importPlanta,
  lastOperation,
  openEditor,
  selectedCount,
} from './helpers';

let pageErrors: string[] = [];

test.beforeEach(async ({ page }) => {
  pageErrors = await openEditor(page);
  await importPlanta(page);
});

test.afterEach(() => {
  expect(pageErrors, 'erros de JavaScript na página').toEqual([]);
});

test('clique seleciona; Esc e clique no vazio limpam', async ({ page }) => {
  const { x, y, box } = await canvasCenter(page);
  await page.mouse.click(x, y);
  expect(await selectedCount(page)).toBe(1);
  await page.keyboard.press('Escape');
  expect(await selectedCount(page)).toBe(0);

  await page.mouse.click(x, y);
  await page.mouse.click(box.x + 8, box.y + 8);
  expect(await selectedCount(page)).toBe(0);
});

test('arrastar move com encaixe na grade e registra um comando', async ({ page }) => {
  const { x, y } = await canvasCenter(page);
  await drag(page, { x, y }, { x: x + 137, y: y + 61 });

  const node = await imageNode(page);
  expect(node).not.toBeNull();
  // Canto superior esquerdo exatamente em múltiplo de 100 mm (grade padrão).
  const left = (node?.x ?? 0) - (node?.width ?? 0) / 2;
  const top = (node?.y ?? 0) - (node?.height ?? 0) / 2;
  expect(left % 100).toBeCloseTo(0, 6);
  expect(top % 100).toBeCloseTo(0, 6);
  expect(node?.x).not.toBe(0);
  expect(await lastOperation(page)).toBe('Desfazer: Mover planta.png (Ctrl+Z)');

  await page.keyboard.press('Control+z');
  expect((await imageNode(page))?.x).toBe(0);
});

test('Alt desliga o encaixe durante o arraste', async ({ page }) => {
  const { x, y } = await canvasCenter(page);
  await page.keyboard.down('Alt');
  await drag(page, { x, y }, { x: x + 137, y: y + 61 });
  await page.keyboard.up('Alt');
  const node = await imageNode(page);
  const left = (node?.x ?? 0) - (node?.width ?? 0) / 2;
  expect(Math.abs(left % 100)).toBeGreaterThan(0.01);
});

test('retângulo no vazio seleciona o que toca', async ({ page }) => {
  const { x, y, box } = await canvasCenter(page);
  await page.mouse.click(x, y);
  await page.keyboard.press('Escape');
  // Afasta para haver espaço vazio em volta da imagem.
  await page.getByRole('button', { name: 'Diminuir zoom' }).click();
  await page.getByRole('button', { name: 'Diminuir zoom' }).click();
  await drag(page, { x: box.x + 10, y: box.y + 10 }, { x, y });
  expect(await selectedCount(page)).toBe(1);
});

test('Delete apaga e Ctrl+Z restaura', async ({ page }) => {
  const { x, y } = await canvasCenter(page);
  await page.mouse.click(x, y);
  await page.keyboard.press('Delete');
  expect(await imageNode(page)).toBeNull();
  expect(await lastOperation(page)).toBe('Desfazer: Apagar planta.png (Ctrl+Z)');
  await page.keyboard.press('Control+z');
  expect(await imageNode(page)).not.toBeNull();
});

test('alça de canto redimensiona mantendo a proporção', async ({ page }) => {
  const { x, y } = await canvasCenter(page);
  await page.getByRole('button', { name: 'Diminuir zoom' }).click();
  await page.mouse.click(x, y);
  const corner = await anchorCenter(page, 'bottom-right');
  await drag(page, corner, { x: corner.x + 60, y: corner.y + 40 });

  const node = await imageNode(page);
  expect(node?.scaleX).toBe(1);
  expect(node?.width).toBeGreaterThan(6000);
  expect((node?.width ?? 0) / (node?.height ?? 1)).toBeCloseTo(1.5, 3);
  expect(await lastOperation(page)).toBe('Desfazer: Redimensionar planta.png (Ctrl+Z)');
});

test('alça de rotação gira com encaixe em 90°', async ({ page }) => {
  const { x, y } = await canvasCenter(page);
  await page.getByRole('button', { name: 'Diminuir zoom' }).click();
  await page.getByRole('button', { name: 'Diminuir zoom' }).click();
  await page.mouse.click(x, y);
  const rotater = await anchorCenter(page, 'rotater');
  await drag(page, rotater, { x: x + 200, y: y + 3 });

  expect((await imageNode(page))?.rotation).toBeCloseTo(90, 5);
  expect(await lastOperation(page)).toBe('Desfazer: Girar planta.png (Ctrl+Z)');
});
