import { expect, test } from '@playwright/test';

// FACT-33: titular, dato clave y gráfico en la primera pantalla; el dato es el texto mayor tras el titular.
test('a 1280×800 titular, dato y gráfico caben sin scroll', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('./');
  for (const box of [await page.locator('h1').boundingBox(), await page.getByTestId('hero-dato').boundingBox(), await page.getByTestId('hero-grafico').boundingBox()]) {
    expect(box).not.toBeNull();
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(800);
    expect(box!.x + box!.width).toBeLessThanOrEqual(1280);
  }
});

for (const width of [375, 1280]) {
  test(`el contexto va justo debajo del dato y nada desborda a ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('./');
    const dato = (await page.getByTestId('hero-dato').boundingBox())!;
    const contexto = (await page.getByTestId('hero-contexto').boundingBox())!;
    expect(contexto.y).toBeGreaterThanOrEqual(dato.y + dato.height);
    expect(contexto.y - (dato.y + dato.height)).toBeLessThanOrEqual(24);
    expect(dato.x + dato.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const sizes = await page.evaluate(() => {
      const px = (e: Element): number => parseFloat(getComputedStyle(e).fontSize);
      const others = [...document.querySelectorAll('body *')].filter((e) => e.tagName !== 'H1' && !e.closest('svg') && !e.closest('[data-testid="hero-dato"]') && ![...e.childNodes].every((n) => n.nodeType !== Node.TEXT_NODE || (n.textContent ?? '').trim() === ''));
      return { dato: px(document.querySelector('[data-testid="hero-dato"]')!), max: Math.max(...others.map(px)) };
    });
    expect(sizes.dato).toBeGreaterThan(sizes.max);
  });
}

test('el h1 es el primer encabezado, con Fraunces fina y sin saltos de nivel', async ({ page }) => {
  await page.goto('./');
  const info = await page.evaluate(() => {
    const hs = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')];
    const cs = getComputedStyle(document.querySelector('h1')!);
    return { levels: hs.map((h) => Number(h.tagName[1])), family: cs.fontFamily, weight: Number(cs.fontWeight) };
  });
  expect(info.levels[0]).toBe(1);
  expect(info.levels.filter((l) => l === 1)).toHaveLength(1);
  info.levels.forEach((l, i) => expect(l - (info.levels[i - 1] ?? 1)).toBeLessThanOrEqual(1));
  expect(info.family.split(',')[0]).toContain('Fraunces');
  expect(info.weight).toBeGreaterThanOrEqual(300);
  expect(info.weight).toBeLessThanOrEqual(400);
});
