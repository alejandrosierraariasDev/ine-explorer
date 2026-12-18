import { expect, test, type Page } from '@playwright/test';
import { after } from '../baseline.js';

// Caja de la tabla (AC-GRID-4-1, AC-GRID-5-2) y superficies de fichas y tabla (AC-GRID-6-1).
// Con los datos reales la tabla (Año, IPC, Salarios) cabe entera a 375 px: la página no desborda y la caja no tiene
// nada que desplazar. El mecanismo de desplazamiento se prueba simulando una tabla que no cabe: se inyecta en el
// navegador una celda ancha que no se puede partir. Así la caja demuestra que desplaza su propio contenido sin
// desbordar la página, sin que el producto fuerce un ancho artificial.
let portada: Promise<string> | undefined;
const html = (): Promise<string> => (portada ??= after().then((page) => page.toString('utf8')));

async function open(page: Page, width: number): Promise<void> {
  await page.setViewportSize({ width, height: 800 });
  await page.setContent(await html());
  await expect(page.getByTestId('tabla-caja')).toBeVisible();
}

const pageOverflow = (page: Page): Promise<number> =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Añade a la primera fila de la tabla una celda de 1200 px que no se puede partir. */
const widenTable = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const cell = document.querySelector('[data-testid="tabla-caja"] tbody td')!;
    const wide = document.createElement('span');
    wide.style.display = 'inline-block';
    wide.style.width = '1200px';
    wide.textContent = '0';
    cell.append(wide);
  });

const boxState = (page: Page): Promise<{ sw: number; cw: number; left: number; ox: string; outline: string; focused: boolean }> =>
  page.getByTestId('tabla-caja').evaluate((e) => {
    const cs = getComputedStyle(e);
    return { sw: e.scrollWidth, cw: e.clientWidth, left: e.scrollLeft, ox: cs.overflowX, outline: cs.outlineStyle, focused: document.activeElement === e };
  });

async function tabToBox(page: Page): Promise<void> {
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab');
    if ((await boxState(page)).focused) return;
  }
}

for (const width of [375, 768, 1280]) {
  test(`con los datos reales la página no desborda a ${width} px`, async ({ page }) => {
    await open(page, width);
    expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
    const box = await boxState(page);
    expect(box.sw).toBeLessThanOrEqual(box.cw);
  });
}

test('a 375 px una tabla que no cabe se desplaza dentro de su caja, con teclado y foco visible', async ({ page }) => {
  await open(page, 375);
  await widenTable(page);
  expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
  const before = await boxState(page);
  expect(['auto', 'scroll']).toContain(before.ox);
  expect(before.sw).toBeGreaterThan(before.cw);
  await tabToBox(page);
  const focused = await boxState(page);
  expect(focused.focused).toBe(true);
  expect(focused.outline).not.toBe('none');
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await boxState(page)).left).toBeGreaterThan(0);
  const scopes = await page.locator('[data-testid="tabla-caja"] table th').evaluateAll((ths) => ths.map((th) => th.getAttribute('scope')));
  expect(scopes.length).toBeGreaterThan(0);
  scopes.forEach((scope) => expect(['col', 'row']).toContain(scope));
});

test('fichas y caja de la tabla: superficie escalonada, borde blanco al 8–12 % y sin sombra', async ({ page }) => {
  await open(page, 1280);
  const styles = await page.locator('[data-testid="ficha-ipc"], [data-testid="ficha-salarios"], [data-testid="tabla-caja"]').evaluateAll((els) =>
    els.map((e) => {
      const cs = getComputedStyle(e);
      return { bg: cs.backgroundColor, border: cs.borderTopColor, shadow: cs.boxShadow };
    }),
  );
  expect(styles).toHaveLength(3);
  for (const s of styles) {
    expect(['rgb(27, 30, 33)', 'rgb(36, 40, 44)']).toContain(s.bg);
    const m = /^rgba\(255, 255, 255, ([\d.]+)\)$/.exec(s.border);
    expect(m).not.toBeNull();
    const alpha = Number(m![1]);
    expect(alpha).toBeGreaterThanOrEqual(0.08);
    expect(alpha).toBeLessThanOrEqual(0.12);
    expect(s.shadow).toBe('none');
  }
});
