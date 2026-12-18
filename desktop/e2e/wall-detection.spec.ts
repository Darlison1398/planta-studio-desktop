import { expect, test, type Page } from '@playwright/test';
import type Konva from 'konva';
import { importPlanta, lastOperation, openEditor } from './helpers';

/*
 * Detecção de paredes com o serviço de visão FALSO (infrastructure/fake/FakeVisionService.ts):
 * o navegador não tem o serviço Python. Aqui se testa o fluxo do editor, não a detecção.
 */

let pageErrors: string[] = [];

async function onImage(page: Page, fx: number, fy: number) {
  const pos = await page.evaluate(
    ([u, v]) => {
      const stage = window.Konva.stages[0];
      const node = stage?.findOne<Konva.Image>('Image');
      if (!node || !stage) return null;
      const p = node.getAbsoluteTransform().point({ x: u * node.width(), y: v * node.height() });
      const box = stage.container().getBoundingClientRect();
      return { x: box.left + p.x, y: box.top + p.y };
    },
    [fx, fy] as const,
  );
  if (!pos) throw new Error('imagem não encontrada');
  return pos;
}

const count = (page: Page, name: string) =>
  page.evaluate((n) => window.Konva.stages[0]?.find(`.${n}`).length ?? 0, name);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('planta.fakeVision', '1');
  });
  pageErrors = await openEditor(page);
  await importPlanta(page);
  // Afasta o zoom para a imagem caber ao lado do painel do Assistente.
  await page.keyboard.press('Shift+1');
  const c = await onImage(page, 0.7, 0.5);
  await page.mouse.click(c.x, c.y);
  await page.getByRole('button', { name: 'Assistente' }).click();
  await page.getByRole('button', { name: 'Iniciar serviço' }).click();
  await expect(page.getByText('Serviço pronto')).toBeVisible();
});

test.afterEach(() => {
  expect(pageErrors, 'erros de JavaScript na página').toEqual([]);
});

test('exige calibrar, detecta, descarta uma, aceita todas num Ctrl+Z', async ({ page }) => {
  const panel = page.getByRole('region', { name: 'Detectar paredes' });
  await expect(panel).toContainText('Imagem: planta.png');
  const detect = panel.getByRole('button', { name: 'Detectar paredes' });
  await expect(detect).toBeDisabled();
  await expect(panel.getByRole('button', { name: 'Calibrar escala…' })).toBeVisible();

  // Calibra pelo painel da imagem: 1 px = 2 cm (a planta passa a ter 12 × 8 m).
  const pixel = page.getByRole('textbox', { name: 'Tamanho de 1 pixel' });
  await pixel.fill('2 cm');
  await pixel.press('Enter');
  await expect(panel.getByRole('button', { name: 'Calibrar escala…' })).toHaveCount(0);

  await detect.click();
  await expect(panel).toContainText('5 paredes sugeridas');
  expect(await count(page, 'wall-suggestion')).toBe(5);

  // Clique na parede interna (x = 300 px = meio da imagem) a descarta.
  await page.keyboard.press('Shift+1');
  const inner = await onImage(page, 0.5, 0.5);
  await page.mouse.click(inner.x, inner.y);
  await expect(panel).toContainText('4 paredes sugeridas');

  await panel.getByRole('button', { name: 'Aceitar todas' }).click();
  await expect(panel).not.toContainText('sugeridas');
  expect(await count(page, 'wall-suggestion')).toBe(0);
  expect(await count(page, 'wall')).toBe(4);
  expect(await lastOperation(page)).toBe('Desfazer: Aceitar 4 paredes detectadas (Ctrl+Z)');

  // Espessura detectada: 12 px × 2 cm = 240 mm.
  await page.keyboard.press('Escape');
  const wall = await onImage(page, 550 / 600, 0.5);
  await page.mouse.click(wall.x, wall.y);
  await expect(page.getByRole('textbox', { name: 'Espessura', exact: true })).toHaveValue(
    /0,24 m|24 cm|240 mm/,
  );

  await page.keyboard.press('Control+z');
  expect(await count(page, 'wall')).toBe(0);
});

test('faixa de espessura e região chegam ao serviço', async ({ page }) => {
  const pixel = page.getByRole('textbox', { name: 'Tamanho de 1 pixel' });
  await pixel.fill('2 cm');
  await pixel.press('Enter');
  const panel = page.getByRole('region', { name: 'Detectar paredes' });
  const detect = panel.getByRole('button', { name: 'Detectar paredes' });

  // Mínima de 20 cm = 10 px: a parede interna (8 px no serviço falso) fica de fora.
  const min = panel.getByRole('textbox', { name: 'Espessura mínima' });
  await expect(min).toHaveValue('8 cm');
  await min.fill('20');
  await min.press('Enter');
  await expect(min).toHaveValue('20 cm');
  await detect.click();
  await expect(panel).toContainText('4 paredes sugeridas');
  await panel.getByRole('button', { name: 'Descartar todas' }).click();

  // Mínima maior que a máxima é recusada.
  await min.fill('40');
  await min.press('Enter');
  await expect(panel.getByRole('alert')).toContainText('passa da máxima');
  await min.press('Escape');

  // Região só sobre a metade direita da imagem: sobra a parede da direita (e só ela inteira).
  await page.keyboard.press('Shift+1'); // a imagem dobrou de tamanho com a calibração
  await panel.getByRole('button', { name: 'Escolher região…' }).click();
  await expect(panel).toContainText('arraste sobre a planta');
  const a = await onImage(page, 0.8, 0.05);
  const b = await onImage(page, 0.99, 0.95);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 5 });
  await page.mouse.up();
  await expect(panel).toContainText('Região: escolhida');
  expect(await count(page, 'detection-region')).toBe(1);
  await detect.click();
  await expect(panel).toContainText('1 parede sugerida');

  await panel.getByRole('button', { name: 'Imagem inteira' }).click();
  expect(await count(page, 'detection-region')).toBe(0);
});

test('aceitar com T e descartar todas', async ({ page }) => {
  const pixel = page.getByRole('textbox', { name: 'Tamanho de 1 pixel' });
  await pixel.fill('2 cm');
  await pixel.press('Enter');
  const panel = page.getByRole('region', { name: 'Detectar paredes' });
  await panel.getByRole('button', { name: 'Detectar paredes' }).click();
  await expect(panel).toContainText('5 paredes sugeridas');
  await panel.getByRole('button', { name: 'Descartar todas' }).click();
  expect(await count(page, 'wall-suggestion')).toBe(0);

  await panel.getByRole('button', { name: 'Detectar paredes' }).click();
  await panel.getByRole('button', { name: 'Aceitar todas' }).click();
  // A interna encosta no meio das de cima e de baixo: elas se dividem (4 + 2 + 1).
  expect(await count(page, 'wall')).toBe(7);
});

test('descartar soltas: tira só as sugestões que não encostam em nenhuma parede', async ({
  page,
}) => {
  await page.evaluate(() => {
    localStorage.setItem('planta.fakeVision.loose', '1');
  });
  const panel = page.getByRole('region', { name: 'Detectar paredes' });
  const pixel = page.getByRole('textbox', { name: 'Tamanho de 1 pixel' });
  await pixel.fill('2 cm');
  await pixel.press('Enter');
  await panel.getByRole('button', { name: 'Detectar paredes' }).click();
  await expect(panel).toContainText('7 paredes sugeridas');

  await panel.getByRole('button', { name: 'Descartar soltas (2)' }).click();
  await expect(panel).toContainText('5 paredes sugeridas');
  await expect(page.getByText('2 sugestões soltas descartadas', { exact: true })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Nenhuma sugestão solta' })).toBeDisabled();
  expect(await count(page, 'wall-suggestion')).toBe(5);
});
