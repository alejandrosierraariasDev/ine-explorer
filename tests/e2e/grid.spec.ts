import { expect, test, type Page } from '@playwright/test';

// Rejilla de tarjetas sobre la app servida (baseURL): cada tarjeta es una caja real, sin scroll horizontal,
// una columna en móvil, las dos fichas de fuentes lado a lado en escritorio y el foco en orden de lectura.
interface Box {
  left: number;
  top: number;
  bottom: number;
}

// Las cuatro tarjetas de la portada; las fichas article.source van anidadas dentro de section.sources.
const CARDS = 'section.phrase, figure.chart-card, section.sources, .table-card';

const boxes = (page: Page, sel: string): Promise<Box[]> =>
  page.locator(sel).evaluateAll((els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect();
      return { left: r.left, top: r.top + window.scrollY, bottom: r.bottom + window.scrollY, w: r.width, h: r.height };
    }),
  );

async function open(page: Page, width: number): Promise<void> {
  await page.setViewportSize({ width, height: 800 });
  await page.goto('./');
  await expect(page.locator('figure.chart-card')).toBeVisible();
}

for (const width of [375, 768, 1280]) {
  test(`sin scroll horizontal a ${width} px`, async ({ page }) => {
    await open(page, width);
    const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    expect(sw).toBeLessThanOrEqual(iw);
  });

  test(`el foco avanza en orden de lectura a ${width} px`, async ({ page }) => {
    await open(page, width);
    let prev: Box | undefined;
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab');
      const cur = await page.evaluate(() => {
        const e = document.activeElement;
        if (e === null || e === document.body) return undefined;
        const r = e.getBoundingClientRect();
        return { left: r.left, top: r.top + window.scrollY, bottom: r.bottom + window.scrollY };
      });
      if (cur === undefined) break;
      if (prev !== undefined) {
        expect(cur.top).toBeGreaterThanOrEqual(prev.top);
        if (cur.top === prev.top) expect(cur.left).toBeGreaterThan(prev.left);
      }
      prev = cur;
    }
  });
}

test('a 375 px las tarjetas forman una sola columna apilada', async ({ page }) => {
  await open(page, 375);
  const list = await boxes(page, CARDS);
  expect(list).toHaveLength(4);
  list.forEach((b, i) => {
    expect(b.left).toBe(list[0]!.left);
    if (i > 0) expect(b.top).toBeGreaterThanOrEqual(list[i - 1]!.bottom);
  });
});

test('a 1280 px las dos fichas de fuentes van lado a lado', async ({ page }) => {
  await open(page, 1280);
  const [ipc, sal] = await boxes(page, 'article.source');
  expect(ipc!.top).toBe(sal!.top);
  expect(ipc!.left).toBeLessThan(sal!.left);
  const phrase = (await boxes(page, 'section.phrase'))[0]!;
  const chart = (await boxes(page, 'figure.chart-card'))[0]!;
  expect(phrase.bottom).toBeLessThanOrEqual(chart.top);
});

test('las tarjetas son cajas y su padre separa con el token', async ({ page }) => {
  await open(page, 1280);
  const gaps = await page.locator(CARDS).evaluateAll((els) =>
    els.map((e) => [getComputedStyle(e).display, getComputedStyle(e.parentElement!).rowGap]),
  );
  gaps.forEach(([display, gap]) => {
    expect(display).not.toBe('contents');
    expect(gap).toBe('16px');
  });
});

test('a 1280 px el foco pasa de la ficha de IPC a la de salarios en la misma fila', async ({ page }) => {
  await open(page, 1280);
  const seen: (Box & { series: string })[] = [];
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    const cur = await page.evaluate(() => {
      const e = document.activeElement;
      const card = e?.closest('article.source');
      if (e === null || e === document.body) return null;
      if (card === null || card === undefined) return undefined;
      const r = e.getBoundingClientRect();
      const series = card.getAttribute('data-series') ?? '';
      return { series, left: r.left, top: r.top + window.scrollY, bottom: r.bottom + window.scrollY };
    });
    if (cur === null) break;
    if (cur !== undefined) seen.push(cur);
  }
  const series = [...new Set(seen.map((s) => s.series))];
  expect(series).toHaveLength(2);
  const tableLink = (name: string): Box => seen.filter((s) => s.series === name).at(-1)!;
  const [ipc, sal] = series.map(tableLink);
  expect(ipc!.top).toBe(sal!.top);
  expect(ipc!.left).toBeLessThan(sal!.left);
});
