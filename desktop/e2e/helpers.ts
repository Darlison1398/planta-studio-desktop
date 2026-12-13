import { expect, type Page } from '@playwright/test';
import type Konva from 'konva';
import path from 'node:path';

declare global {
  interface Window {
    Konva: typeof Konva;
  }
}

export const FIXTURE_PLANTA = path.join(import.meta.dirname, 'fixtures', 'planta.png');

/** Abre a tela inicial e coleta erros de JavaScript da página (para o afterEach conferir). */
export async function openHome(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto('/');
  await expect(page.getByRole('main', { name: 'Projetos' })).toBeVisible();
  return errors;
}

/** Cria um projeto pela tela inicial e espera o editor. */
export async function createProject(page: Page, name = 'Projeto de teste') {
  await page.getByRole('button', { name: 'Novo projeto' }).click();
  await page.getByRole('textbox', { name: 'Nome do projeto' }).fill(name);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main', { name: 'Área de desenho' })).toBeVisible();
}

/** Abre o editor num projeto novo. */
export async function openEditor(page: Page) {
  const errors = await openHome(page);
  await createProject(page);
  return errors;
}

/**
 * Linhas de camada do painel. Só os filhos diretos da lista: dentro de cada camada há
 * uma lista de elementos, e as notificações também são listas.
 */
export function layerItems(page: Page) {
  return page.getByRole('list', { name: 'Camadas do documento' }).locator(':scope > li');
}

/** Importa a planta de teste (600 × 400 px → 6 m × 4 m na escala provisória). */
export async function importPlanta(page: Page) {
  await page.setInputFiles('[data-testid=image-file-input]', FIXTURE_PLANTA);
  await expect(page.getByRole('listitem', { name: 'Camada planta.png' })).toBeVisible();
}

export async function canvasCenter(page: Page) {
  const box = await page.getByRole('main', { name: 'Área de desenho' }).boundingBox();
  if (!box) throw new Error('canvas sem tamanho');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
}

/** Rótulo do botão Desfazer, que diz qual foi a última operação registrada. */
export function lastOperation(page: Page) {
  return page
    .locator('header')
    .locator('button[aria-label^="Desfazer"], button[aria-label="Nada para desfazer"]')
    .getAttribute('aria-label');
}

/** Estado do nó Konva da primeira imagem (posição = centro, em mm). */
export function imageNode(page: Page) {
  return page.evaluate(() => {
    const node = window.Konva.stages[0]?.findOne('Image');
    if (!node) return null;
    return {
      x: node.x(),
      y: node.y(),
      width: node.width(),
      height: node.height(),
      rotation: node.rotation(),
      scaleX: node.scaleX(),
    };
  });
}

export function selectedCount(page: Page) {
  return page.evaluate(
    () => window.Konva.stages[0]?.findOne<Konva.Transformer>('Transformer')?.nodes().length ?? 0,
  );
}

/** Centro, em coordenadas da página, de uma alça do Transformer ('bottom-right', 'rotater'…). */
export function anchorCenter(page: Page, name: string) {
  return page.evaluate((anchorName) => {
    const stage = window.Konva.stages[0];
    // O Konva tipa findOne como sempre presente, mas ele devolve undefined quando não acha.
    const transformer: Konva.Transformer | undefined =
      stage?.findOne<Konva.Transformer>('Transformer');
    const anchor: Konva.Node | undefined = transformer?.findOne(`.${anchorName}`);
    if (!stage || !anchor) throw new Error(`alça ${anchorName} não encontrada`);
    const rect = anchor.getClientRect();
    const box = stage.container().getBoundingClientRect();
    return { x: box.left + rect.x + rect.width / 2, y: box.top + rect.y + rect.height / 2 };
  }, name);
}

export async function drag(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
}
