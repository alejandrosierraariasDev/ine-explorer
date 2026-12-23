import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { expect, test, type Page } from '@playwright/test';
import { createDataCache } from '../../src/ipc-route.js';
import { createApp } from '../../src/server.js';
import { ipcMcp } from '../ipc-mcp.js';

// FACT-58 (VISUAL-1): en la portada servida, a 375 y 1280 px, ningún texto se pisa con otro (p. ej. las filas de la
// tabla del IPC con el pie) y la página no desborda en horizontal. Mide las cajas de cada nodo de texto visible
// (Range.getClientRects), sin descontar el recorte de una caja con scroll: una fila oculta en ella cuenta.
type Box = { owner: number; text: string; left: number; top: number; right: number; bottom: number };

let app: Server;
let origin: string;

test.beforeAll(async () => {
  app = createApp({ url: 'http://mcp.test/mcp', fetcher: ipcMcp().fetcher }, undefined, undefined, createDataCache(0));
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
});
test.afterAll(() => {
  app.close();
});

async function open(page: Page, width: number): Promise<void> {
  await page.setViewportSize({ width, height: 800 });
  await page.goto(`${origin}/`);
  await expect(page.getByTestId('seccion-ipc').locator('svg.rel-svg circle').first()).toBeAttached();
  await expect(page.getByTestId('chart-table').locator('tbody tr').first()).toBeAttached();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}

// Recorre los nodos de texto visibles en el navegador y devuelve sus cajas. Se pasa entero a page.evaluate.
function collectTextBoxes(): Box[] {
  const isHidden = (s: CSSStyleDeclaration): boolean => s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0';
  const hidden = (el: Element): boolean => {
    if (el.closest('.rel-datos')) return true;
    for (let e: Element | null = el; e; e = e.parentElement) {
      if (isHidden(getComputedStyle(e))) return true;
    }
    return false;
  };
  const owners = new Map<Element, number>();
  const boxes: Box[] = [];
  const add = (n: Node, el: Element, text: string): void => {
    if (!owners.has(el)) owners.set(el, owners.size);
    const owner = owners.get(el) ?? -1;
    const range = document.createRange();
    range.selectNodeContents(n);
    const line = el.getBoundingClientRect();
    for (const r of Array.from(range.getClientRects())) {
      // La caja del glifo puede pasar de la línea (line-height < 1,3): se recorta a la caja de su elemento.
      const top = Math.max(r.top, line.top);
      const bottom = Math.min(r.bottom, line.bottom);
      if (r.width > 0 && bottom > top) boxes.push({ owner, text, left: r.left, top, right: r.right, bottom });
    }
  };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    const text = (n.textContent ?? '').trim();
    if (el && text && !hidden(el)) add(n, el, text);
  }
  return boxes;
}

const intersects = (a: Box, b: Box): boolean => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;

function overlaps(boxes: Box[]): string[] {
  const found: string[] = [];
  boxes.forEach((a, i) => {
    for (const b of boxes.slice(i + 1)) {
      if (a.owner !== b.owner && intersects(a, b)) found.push(`«${a.text}» / «${b.text}»`);
    }
  });
  return found;
}

for (const width of [375, 1280]) {
  test.describe(`portada a ${width} px`, () => {
    test('ningún texto visible se pisa con otro', async ({ page }) => {
      await open(page, width);
      expect(overlaps(await page.evaluate(collectTextBoxes))).toEqual([]);
    });
    test('la tabla del IPC queda entera por encima del pie y no hay scroll horizontal', async ({ page }) => {
      await open(page, width);
      const table = page.getByTestId('chart-table');
      const top = await table.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
      const lastRowBottom = await table.locator('tbody tr').last().evaluate((el) => el.getBoundingClientRect().bottom + window.scrollY);
      const footerTop = await page.getByTestId('pie-contenido').evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
      expect(top).toBeLessThan(footerTop);
      expect(lastRowBottom).toBeLessThanOrEqual(footerTop);
      const { sw, vw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: window.innerWidth }));
      expect(sw).toBeLessThanOrEqual(vw);
    });
  });
}
