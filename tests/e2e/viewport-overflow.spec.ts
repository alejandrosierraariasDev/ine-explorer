import { expect, test, type Page } from '@playwright/test';

// FACT-40 SL-1 (AC-RESP-1-1, AC-RESP-4-1): con la portada real servida (datos que sirve la app y fuentes
// autoalojadas, sin contenido inyectado), la página no desborda a 375, 768 y 1280 px y, a 375 px, la tabla se
// desplaza dentro de su caja sin mover la página.
async function open(page: Page, width: number): Promise<void> {
  await page.setViewportSize({ width, height: 800 });
  await page.goto('./');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await expect(page.getByTestId('tabla-caja')).toBeVisible();
}

const pageWidth = (page: Page): Promise<{ sw: number; vw: number }> =>
  page.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: window.innerWidth }));

for (const width of [375, 768, 1280]) {
  test(`la portada servida no desborda horizontalmente a ${width} px`, async ({ page }) => {
    await open(page, width);
    const { sw, vw } = await pageWidth(page);
    expect(vw).toBe(width);
    expect(sw).toBeLessThanOrEqual(width);
  });
}

test('a 375 px la tabla se desplaza dentro de su caja y la página no se mueve', async ({ page }) => {
  await open(page, 375);
  const box = page.getByTestId('tabla-caja');
  const before = await box.evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth, left: e.scrollLeft }));
  expect(before.sw).toBeGreaterThan(before.cw);
  expect(before.left).toBe(0);
  await box.evaluate((e) => e.scrollBy(100, 0));
  await expect.poll(() => box.evaluate((e) => e.scrollLeft)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.scrollX)).toBe(0);
  expect((await pageWidth(page)).sw).toBeLessThanOrEqual(375);
});
