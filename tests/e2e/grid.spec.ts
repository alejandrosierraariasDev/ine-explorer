import { expect, test, type Page } from '@playwright/test';
import { after } from '../baseline.js';

// Rejilla de tarjetas: cada tarjeta es una caja real, sin scroll horizontal, una columna en móvil, fuentes y
// tabla lado a lado en escritorio y el foco en orden de lectura.
// La app efímera de la fase de interfaz es la web estática de dist, sin gráfico ni tarjetas: por eso la portada
// se monta aquí con setContent, como en el resto de la suite. Es la portada completa que genera el servidor
// con las respuestas grabadas del INE (tests/fixtures), no un recorte: cifra clave, gráfico, fuentes, tabla y pie.
// Las tarjetas se identifican por su papel: la cifra clave (section.phrase), el gráfico (figure.chart-card),
// las fuentes (section.sources, con sus dos fichas dentro) y la tabla (.table-card).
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

let portada: Promise<string> | undefined;
const html = (): Promise<string> => (portada ??= after().then((page) => page.toString('utf8')));

async function open(page: Page, width: number): Promise<void> {
  await page.setViewportSize({ width, height: 800 });
  await page.setContent(await html());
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

for (const width of [375, 768, 1280]) {
  test(`las tarjetas son cajas y se separan con el token de 16 px a ${width} px`, async ({ page }) => {
    await open(page, width);
    const displays = await page.locator(CARDS).evaluateAll((els) => els.map((e) => getComputedStyle(e).display));
    expect(displays).toHaveLength(4);
    displays.forEach((display) => expect(display).not.toBe('contents'));
    // Gráfico, fuentes y tabla: la sección que los contiene es la rejilla y separa filas y columnas con --space-4.
    const grid = await page.locator('section.chart-section').evaluate((e) => {
      const cs = getComputedStyle(e);
      return [cs.display, cs.rowGap, cs.columnGap, getComputedStyle(document.documentElement).getPropertyValue('--space-4').trim()];
    });
    expect(grid).toEqual(['flex', '16px', '16px', '16px']);
    // La cifra clave va antes de la rejilla: la separan su margen y el relleno de la sección (--space-6). Desde
    // FACT-33 ese margen es --space-2 (8 px), el aire compacto que deja ver titular, dato y gráfico en 1280×800.
    const phrase = (await boxes(page, 'section.phrase'))[0]!;
    const chart = (await boxes(page, 'figure.chart-card'))[0]!;
    expect(chart.top - phrase.bottom).toBeCloseTo(8 + 24, 3);
  });
}

test('a 1280 px la tabla no se estira y las dos columnas se separan 16 px', async ({ page }) => {
  await open(page, 1280);
  const rect = (sel: string): Promise<{ left: number; right: number; top: number; height: number }> =>
    page.locator(sel).evaluate((e) => {
      const r = e.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, height: r.height };
    });
  const src = await rect('section.sources');
  const card = await rect('.table-card');
  const table = await rect('.table-card table');
  expect(card.left - src.right).toBeCloseTo(16, 3);
  expect(card.top).toBe(src.top);
  expect(card.height).toBeLessThan(src.height);
  expect(card.height - table.height).toBeLessThan(24);
});

// Dos columnas de 30em (480 px), el relleno y el borde de la tarjeta de la tabla (18 px), la separación (16 px)
// y el relleno del body (32 px) suman 1026 px de ventana.
test('fuentes y tabla comparten fila desde que caben dos columnas de 30em', async ({ page }) => {
  for (const [width, sideBySide] of [[1024, false], [1026, true]] as const) {
    await open(page, width);
    const src = (await boxes(page, 'section.sources'))[0]!;
    const table = (await boxes(page, '.table-card'))[0]!;
    expect(src.top === table.top && src.left < table.left).toBe(sideBySide);
    const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    expect(sw).toBeLessThanOrEqual(iw);
  }
});

for (const width of [320, 375, 768, 1280]) {
  test(`los dos enlaces de la nota de la fuente no retroceden a ${width} px`, async ({ page }) => {
    await open(page, width);
    const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    expect(sw).toBeLessThanOrEqual(iw);
    const notes = await page.locator('p.chart-source').evaluateAll((ps) =>
      ps.map((p) => [...p.querySelectorAll('a')].map((a) => ({ left: a.getBoundingClientRect().left, top: a.getBoundingClientRect().top, lines: a.getClientRects().length }))),
    );
    expect(notes).toHaveLength(1);
    for (const links of notes) {
      expect(links).toHaveLength(2);
      const [first, second] = links as [(typeof links)[number], (typeof links)[number]];
      // Cada enlace es una sola caja; el segundo queda a la derecha del primero o en una línea posterior.
      expect(first.lines).toBe(1);
      expect(second.lines).toBe(1);
      expect(second.top > first.top || (second.top === first.top && second.left > first.left)).toBe(true);
    }
  });
}
