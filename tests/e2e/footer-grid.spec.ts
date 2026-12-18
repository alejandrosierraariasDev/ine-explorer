import { expect, test, type Page } from '@playwright/test';
import { after } from '../baseline.js';

// Pie en la retícula (AC-LNK-3-2, AC-LNK-7-1): con la portada real (respuestas grabadas del INE), el contenido
// del pie comparte borde izquierdo y derecho con la tabla y con las fichas, y la página no desborda.
let portada: Promise<string> | undefined;
const html = (): Promise<string> => (portada ??= after().then((page) => page.toString('utf8')));

async function open(page: Page, width: number): Promise<void> {
  await page.setViewportSize({ width, height: 800 });
  await page.setContent(await html());
  await expect(page.getByTestId('pie-contenido')).toBeVisible();
}

const edges = (page: Page, id: string): Promise<{ left: number; right: number }> =>
  page.getByTestId(id).evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { left: r.left, right: r.right };
  });

test('a 1280 px el contenido del pie se alinea con la tabla y con las fichas', async ({ page }) => {
  await open(page, 1280);
  const pie = await edges(page, 'pie-contenido');
  for (const id of ['tabla-datos', 'fichas-fuentes']) {
    const other = await edges(page, id);
    expect(Math.abs(other.left - pie.left), `${id} izquierda`).toBeLessThanOrEqual(1);
    expect(Math.abs(other.right - pie.right), `${id} derecha`).toBeLessThanOrEqual(1);
  }
});

for (const width of [375, 768, 1280]) {
  test(`sin scroll horizontal con el pie a ${width} px`, async ({ page }) => {
    await open(page, width);
    const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(sw).toBeLessThanOrEqual(cw);
  });
}
