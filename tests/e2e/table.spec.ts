import { expect, test, type Page } from '@playwright/test';
import { chartData } from '../../src/chart.js';
import { renderChart } from '../../src/chart.render.js';
import { renderPage } from '../../src/render.js';

const ipcV = [100, 103.2, 105.7, 107.2, 107.0, 104.53, 104.3, 106.4, 108.2, 109.0, 108.6];
const salV = [25000, 25100, 24900, 24700, 24600, 24800, 24700, 24900, 25100, 25300, 24500];
const toMap = (a: number[]): Map<number, number> => new Map(a.map((v, i) => [2010 + i, v]));

async function load(page: Page): Promise<void> {
  await page.setContent(renderPage('x', renderChart(chartData(toMap(ipcV), toMap(salV))!)));
}

// Color calculado de un token de :root, resuelto por el navegador.
const token = (page: Page, name: string): Promise<string> =>
  page.evaluate((n) => {
    const probe = document.createElement('span');
    probe.style.color = `var(${n})`;
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }, name);

const style = (page: Page, sel: string, prop: string): Promise<string> =>
  page.locator(sel).first().evaluate((e, p) => getComputedStyle(e).getPropertyValue(p), prop);

test('tarjeta con fondo de superficie y cabecera diferenciada', async ({ page }) => {
  await load(page);
  const card = await style(page, '.table-card', 'background-color');
  expect(card).toBe(await token(page, '--color-surface'));
  expect(card).not.toBe(await style(page, 'body', 'background-color'));
  expect(await style(page, 'thead th', 'background-color')).not.toBe(await style(page, 'tbody td', 'background-color'));
  expect(await style(page, 'thead th', 'font-weight')).not.toBe(await style(page, 'tbody td', 'font-weight'));
});

test('cifras a la derecha y tabulares en todas las celdas', async ({ page }) => {
  await load(page);
  const cells = await page.locator('table th, table td').evaluateAll((els) =>
    els.map((e) => [getComputedStyle(e).textAlign, getComputedStyle(e).fontVariantNumeric]),
  );
  expect(cells).toHaveLength(36);
  for (const c of cells) expect(c).toEqual(['right', 'tabular-nums']);
});

test('separadores de 1 px con el color del token de borde', async ({ page }) => {
  await load(page);
  const border = await token(page, '--color-border');
  const rows = await page.locator('table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.children].map((c) => [getComputedStyle(c).borderBottomWidth, getComputedStyle(c).borderBottomColor])),
  );
  expect(rows).toHaveLength(12);
  for (const row of rows.slice(0, -1)) for (const c of row) expect(c).toEqual(['1px', border]);
  for (const c of rows.at(-1)!) expect(c[0]).toBe('0px');
});

function luminance(rgb: string): number {
  const [r, g, b] = rgb.match(/[\d.]+/g)!.slice(0, 3).map((v) => {
    const c = Number(v) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

test('caption visible y texto con contraste AA', async ({ page }) => {
  await load(page);
  const caption = page.locator('caption');
  await expect(caption).toBeVisible();
  const box = (await caption.boundingBox())!;
  expect(box.width).toBeGreaterThan(0);
  expect(box.height).toBeGreaterThan(0);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(await style(page, 'caption', 'opacity')).toBe('1');
  expect(await style(page, 'caption', 'clip')).toBe('auto');
  expect(await style(page, 'caption', 'clip-path')).toBe('none');
  expect(await style(page, 'caption', 'position')).toBe('static');
  const pairs = await page.locator('caption, table th, table td').evaluateAll((els) =>
    els.map((e) => {
      let bg: Element | null = e;
      while (bg && getComputedStyle(bg).backgroundColor === 'rgba(0, 0, 0, 0)') bg = bg.parentElement;
      return [getComputedStyle(e).color, getComputedStyle(bg ?? document.body).backgroundColor] as const;
    }),
  );
  expect(pairs).toHaveLength(37);
  for (const [fg, bg] of pairs) expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
});

test.describe('móvil a 375 px', () => {
  test.use({ viewport: { width: 375, height: 700 } });

  test('la página no desborda y el contenedor se enfoca y desplaza con teclado', async ({ page }) => {
    await load(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    const card = page.locator('.table-card');
    expect(['auto', 'scroll']).toContain(await style(page, '.table-card', 'overflow-x'));
    // Se fuerza una tabla más ancha que su contenedor para comprobar el desplazamiento interno.
    await page.locator('table').evaluate((t) => {
      t.style.maxWidth = 'none';
      t.style.width = '900px';
    });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    for (let i = 0; i < 10 && !(await card.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('Tab');
    await expect(card).toBeFocused();
    expect(await style(page, '.table-card', 'outline-style')).toBe('solid');
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => card.evaluate((e) => e.scrollLeft)).toBeGreaterThan(0);
  });
});
