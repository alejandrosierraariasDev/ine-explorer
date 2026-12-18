import { expect, test, type Page } from '@playwright/test';
import { chartData } from '../../src/chart.js';
import { renderChart } from '../../src/chart.render.js';
import { figure } from '../../src/compute.js';
import { renderPage } from '../../src/render.js';

const ipcV = [100, 103.2, 105.7, 107.2, 107.0, 104.53, 104.3, 106.4, 108.2, 109.0, 108.6];
const salV = [25000, 25100, 24900, 24700, 24600, 24800, 24700, 24900, 25100, 25300, 24500];
const toMap = (a: number[]): Map<number, number> => new Map(a.map((v, i) => [2010 + i, v]));

async function load(page: Page, change: number): Promise<void> {
  const fig = figure({ first: 2010, last: 2020, change });
  await page.setContent(renderPage('frase de contexto', renderChart(chartData(toMap(ipcV), toMap(salV))!), '', fig));
}

const tokenColor = (page: Page, token: string): Promise<string> =>
  page.evaluate((t) => {
    const el = document.createElement('span');
    el.style.color = `var(${t})`;
    document.body.append(el);
    const c = getComputedStyle(el).color;
    el.remove();
    return c;
  }, token);

const tokenBg = (page: Page, token: string): Promise<string> =>
  page.evaluate((t) => {
    const el = document.createElement('span');
    el.style.backgroundColor = `var(${t})`;
    document.body.append(el);
    const c = getComputedStyle(el).backgroundColor;
    el.remove();
    return c;
  }, token);

async function expectCardBeforeChart(page: Page): Promise<void> {
  await load(page, 1.9);
  const card = page.locator('section.phrase');
  const bg = await card.evaluate((e) => getComputedStyle(e).backgroundColor);
  const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe(await tokenBg(page, '--color-surface'));
  expect(bg).not.toBe(bodyBg);
  await expect(card.locator('.key-figure')).toHaveCount(1);
  await expect(card.locator('p', { hasText: 'frase de contexto' })).toHaveCount(1);
  const before = await page.evaluate(() => {
    const f = document.querySelector('.key-figure')!;
    const c = document.querySelector('svg.chart')!;
    return Boolean(f.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(before).toBe(true);
  const fy = (await page.locator('.key-figure').boundingBox())!.y;
  const cy = (await page.locator('svg.chart').boundingBox())!.y;
  expect(fy).toBeLessThan(cy);
}

for (const viewport of [{ width: 1280, height: 800 }, { width: 375, height: 667 }]) {
  test.describe(`cifra clave ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    test('ganancia: signo +, token de ganancia, tamaño y cifras tabulares', async ({ page }) => {
      await load(page, 1.9);
      const fig = page.locator('.key-figure');
      await expect(fig).toHaveText('+1,9 %');
      const s = await fig.evaluate((e) => {
        const cs = getComputedStyle(e);
        return { size: parseFloat(cs.fontSize), weight: cs.fontWeight, num: cs.fontVariantNumeric, color: cs.color };
      });
      const body = await page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize));
      // FACT-31 (REQ-DIS-8): el cuerpo solo admite tres tamaños en escala modular de razón cercana a 1,25, así que
      // la cifra ya no puede medir 2,5 × el texto. Destaca con un paso de la escala sobre el texto base y en negrita.
      // FACT-33 (REQ-HERO-2): el dato es el protagonista, mucho mayor que el cuerpo y con peso 400.
      expect(s.size / body).toBeGreaterThanOrEqual(3.5);
      expect(s.weight).toBe('400');
      expect(s.num).toContain('tabular-nums');
      expect(s.color).toBe(await tokenColor(page, '--color-gain'));
    });

    test('pérdida: signo U+2212 y token de pérdida', async ({ page }) => {
      await load(page, -1.9);
      const fig = page.locator('.key-figure');
      await expect(fig).toHaveText('−1,9 %');
      expect(await fig.evaluate((e) => getComputedStyle(e).color)).toBe(await tokenColor(page, '--color-loss'));
    });

    test('cero: signo + y token de ganancia', async ({ page }) => {
      await load(page, 0);
      const fig = page.locator('.key-figure');
      await expect(fig).toHaveText('+0,0 %');
      expect(await fig.evaluate((e) => getComputedStyle(e).color)).toBe(await tokenColor(page, '--color-gain'));
    });

    test('tarjeta con fondo de superficie, antes del gráfico', async ({ page }) => {
      await expectCardBeforeChart(page);
    });

    test('la cifra y la frase están en el árbol de accesibilidad', async ({ page }) => {
      await load(page, -1.9);
      await expect(page.getByText('−1,9 %')).toBeVisible();
      await expect(page.getByText('frase de contexto')).toBeVisible();
    });
  });
}
