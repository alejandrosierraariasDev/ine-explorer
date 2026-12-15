import { expect, test, type Page } from '@playwright/test';

// Rejilla de tarjetas sobre la app servida (baseURL): cada tarjeta es una caja real, sin scroll horizontal,
// una columna en móvil, fuentes y tabla lado a lado en escritorio y el foco en orden de lectura.
interface Box {
  left: number;
  top: number;
  bottom: number;
}

// Las cuatro tarjetas de la portada; las fichas article.source van anidadas dentro de section.sources.
const CARDS = 'section.phrase, figure.chart-card, section.sources, .table-card';

async function expectFocusOrder(page: Page): Promise<void> {
  let prev: { left: number; top: number; etop: number } | undefined;
  await page.evaluate(() => {
    (window as unknown as { __prev: Element | null }).__prev = null;
  });
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab');
    const cur = await page.evaluate((cards) => {
      const w = window as unknown as { __prev: Element | null };
      const e = document.activeElement;
      if (e === null || e === document.body) return undefined;
      const card = e.closest(cards) ?? e;
      const r = card.getBoundingClientRect();
      const following = w.__prev === null || (w.__prev.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
      w.__prev = e;
      return { left: r.left, top: r.top + window.scrollY, etop: e.getBoundingClientRect().top + window.scrollY, following };
    }, CARDS);
    if (cur === undefined) break;
    expect(cur.following).toBe(true);
    if (prev !== undefined) {
      const same = cur.top === prev.top && cur.left === prev.left;
      const ok = same ? cur.etop >= prev.etop : cur.top > prev.top || (cur.top === prev.top && cur.left > prev.left);
      expect(ok).toBe(true);
    }
    prev = cur;
  }
}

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

  test(`el foco sigue el orden visual y del DOM a ${width} px`, async ({ page }) => {
    await open(page, width);
    await expectFocusOrder(page);
  });

  test(`la cifra clave va antes que el gráfico, en el DOM y a la vista, a ${width} px`, async ({ page }) => {
    await open(page, width);
    const phrase = (await boxes(page, 'section.phrase'))[0]!;
    const chart = (await boxes(page, 'figure.chart-card'))[0]!;
    const inDom = await page.evaluate(() => {
      const a = document.querySelector('.key-figure')!;
      const b = document.querySelector('svg.chart')!;
      return (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    });
    expect(inDom).toBe(true);
    expect(phrase.bottom).toBeLessThanOrEqual(chart.top);
  });

  test(`nada reordena las tarjetas ni el foco a ${width} px`, async ({ page }) => {
    await open(page, width);
    const styles = await page.locator(`main, section.chart-section, ${CARDS}`).evaluateAll((els) =>
      els.map((e) => {
        const cs = getComputedStyle(e);
        return [cs.order, cs.flexDirection, cs.flexWrap, cs.gridRowStart, cs.gridColumnStart, cs.position].join(' ');
      }),
    );
    expect(styles).toHaveLength(6);
    styles.forEach((s) => expect(s).toMatch(/^0 row (wrap|nowrap) auto auto static$/));
    expect(await page.locator('[tabindex]').evaluateAll((els) => els.filter((e) => (e as HTMLElement).tabIndex > 0).length)).toBe(0);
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

test('a 1280 px fuentes y tabla van lado a lado', async ({ page }) => {
  await open(page, 1280);
  const src = (await boxes(page, 'section.sources'))[0]!;
  const table = (await boxes(page, '.table-card'))[0]!;
  const chart = (await boxes(page, 'figure.chart-card'))[0]!;
  const phrase = (await boxes(page, 'section.phrase'))[0]!;
  const order = await page.evaluate((cards) => {
    const els = [...document.querySelectorAll(cards)];
    return els.every((e, i) => i === 0 || (els[i - 1]!.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0);
  }, CARDS);
  expect(order).toBe(true);
  expect(src.top).toBe(table.top);
  expect(src.left).toBeLessThan(table.left);
  expect(chart.bottom).toBeLessThanOrEqual(src.top);
  expect(phrase.bottom).toBeLessThanOrEqual(chart.top);
});

test('a 768 px sigue habiendo una sola columna', async ({ page }) => {
  await open(page, 768);
  const list = await boxes(page, CARDS);
  expect(list).toHaveLength(4);
  list.forEach((b, i) => {
    expect(b.left).toBe(list[0]!.left);
    if (i > 0) expect(b.top).toBeGreaterThanOrEqual(list[i - 1]!.bottom);
  });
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
