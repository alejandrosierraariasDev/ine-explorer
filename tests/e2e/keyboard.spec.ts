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
const active = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const e = document.activeElement;
    return e?.classList.contains('point') ? `${e.getAttribute('data-series')} ${e.getAttribute('data-year')}` : (e?.tagName ?? '');
  });

async function tabToChart(page: Page): Promise<void> {
  for (let i = 0; i < 5 && !(await page.evaluate(() => document.activeElement?.classList.contains('point'))); i++) {
    await page.keyboard.press('Tab');
  }
}
async function goTo(page: Page, target: string): Promise<void> {
  await tabToChart(page);
  for (let i = 0; i < 30 && (await active(page)) !== target; i++) await page.keyboard.press('ArrowRight');
  expect(await active(page)).toBe(target);
}

test('flechas recorren los 22 puntos', async ({ page }) => {
  await load(page);
  await tabToChart(page);
  const seen = new Set<string>([await active(page)]);
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('ArrowRight');
    seen.add(await active(page));
  }
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('ArrowLeft');
    seen.add(await active(page));
  }
  expect(seen.size).toBe(22);
  for (let y = 2010; y <= 2020; y++) {
    expect(seen.has(`IPC ${y}`)).toBe(true);
    expect(seen.has(`Salarios ${y}`)).toBe(true);
  }
});

for (const [target, text] of [['IPC 2015', 'IPC 2015: 104,5'], ['Salarios 2020', 'Salarios 2020: 98,0']] as const) {
  test(`foco visible e info en ${target}`, async ({ page }) => {
    await load(page);
    await goTo(page, target);
    await expect(page.locator('.focus-info')).toHaveText(text);
    const widths = await page.evaluate(() =>
      [...document.querySelectorAll('.point')].map((p) => [document.activeElement === p, getComputedStyle(p).strokeWidth] as const),
    );
    const focused = widths.find((w) => w[0])![1];
    const other = widths.find((w) => !w[0])![1];
    expect(focused).not.toBe(other);
    await expect(page.getByRole('img', { name: text })).toHaveCount(1);
  });
}

const afterChart = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const el = document.activeElement;
    const svg = document.querySelector('svg');
    if (!el || !svg || el === document.body || el.classList.contains('point')) return 'BAD';
    const isTableContainer =
      el.classList.contains('table-card') && el.getAttribute('role') === 'region' && el.querySelector(':scope > table') !== null;
    const tag = isTableContainer ? 'TABLE-CONTAINER' : el.tagName;
    return svg.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING ? tag : 'BAD';
  });

for (const start of ['IPC 2010', 'IPC 2015']) {
  test(`Tab sale del gráfico desde ${start} sin volver a él`, async ({ page }) => {
    await load(page);
    await goTo(page, start);
    const stops: string[] = [];
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('Tab');
      stops.push(await afterChart(page));
      if (i === 0) await expect(page.locator('.table-card')).toBeFocused();
    }
    expect(stops).toEqual(['TABLE-CONTAINER', 'A', 'A']);
  });
}

test('la tabla tiene cabeceras y 11 filas', async ({ page }) => {
  await load(page);
  const table = page.getByRole('table');
  await expect(table.getByRole('columnheader')).toHaveText(['Año', 'IPC', 'Salarios']);
  await expect(table.locator('tbody tr')).toHaveCount(11);
  await expect(table.locator('tbody tr').first()).toHaveText('2010100,0100,0');
});
