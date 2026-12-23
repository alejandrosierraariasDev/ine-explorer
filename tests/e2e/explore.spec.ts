import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { expect, test, type Page } from '@playwright/test';
import { createApp } from '../../src/server.js';
import { fakeMcpConParo, longFixtures } from '../fake.js';

// FACT-36: gráfico explorable con ratón, toque y teclado. La app efímera de la fase de interfaz es la web estática
// de dist (solo el titular, sin gráfico ni script): como hero.spec.ts, este fichero arranca la aplicación de verdad
// contra el doble del MCP con la serie larga (2018–2026), que incluye 2022 y 2023. Los valores no se fijan: se
// comparan con las celdas de la tabla.
let app: Server | undefined;
let origin = '';

test.beforeAll(async () => {
  const server = createApp({ url: 'http://mcp.test/mcp', fetcher: fakeMcpConParo(longFixtures) });
  app = server;
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});
test.afterAll(() => {
  app?.close();
});

/** Abre la portada servida y devuelve la lista de errores de consola que se vayan registrando. */
async function open(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(origin);
  await expect(page.locator('svg.chart')).toBeVisible();
  return errors;
}

const cell = (page: Page, year: string, col: number): Promise<string> =>
  page.locator('[data-testid="tabla-datos"] tbody tr', { has: page.locator('th', { hasText: year }) }).locator('td').nth(col).innerText();

const rowYear = (page: Page, i: number): Promise<string> => page.locator('[data-testid="tabla-datos"] tbody th').nth(i).innerText();

async function expectShown(page: Page, year: string): Promise<void> {
  await expect(page.getByTestId('chart-tooltip-year')).toHaveText(year);
  await expect(page.getByTestId('chart-tooltip-year')).toBeVisible();
  await expect(page.getByTestId('chart-tooltip-ipc')).toHaveText(await cell(page, year, 0));
  await expect(page.getByTestId('chart-tooltip-salarios')).toHaveText(await cell(page, year, 1));
}

async function expectAnnounced(page: Page, year: string): Promise<void> {
  const live = page.getByTestId('chart-live');
  await expect(live).toHaveAttribute('aria-live', /^(polite|assertive)$/);
  await expect(live).toContainText(year);
  await expect(live).toContainText(await cell(page, year, 0));
  await expect(live).toContainText(await cell(page, year, 1));
}

async function yearX(page: Page, year: string): Promise<{ x: number; y: number }> {
  const box = await page.locator(`[data-testid="marcador-ipc"][data-anio="${year}"]`).boundingBox();
  if (!box) throw new Error('sin marcador');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

const isActive = (page: Page): Promise<boolean> =>
  page.locator('svg.chart').evaluate((e) => e === document.activeElement && e.getAttribute('data-testid') === 'chart');

async function tabToChart(page: Page): Promise<void> {
  for (let i = 0; i < 30 && !(await isActive(page)); i++) await page.keyboard.press('Tab');
  await expect(page.getByTestId('chart')).toBeFocused();
  expect(await isActive(page)).toBe(true);
}

test('ratón: año y valores iguales a la tabla', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const errors = await open(page);
  const p = await yearX(page, '2022');
  await page.mouse.move(p.x, p.y);
  await expectShown(page, '2022');
  const next = await yearX(page, '2023');
  await page.mouse.move(next.x, next.y);
  await expectShown(page, '2023');
  await expect(page.getByTestId('chart-tooltip-year')).not.toHaveText('2022');
  expect(errors).toEqual([]);
});

test('teclado: tabulador enfoca el gráfico, flechas cambian de año y se anuncian', async ({ page }) => {
  const errors = await open(page);
  await tabToChart(page);
  for (let i = 0; i < 20; i++) await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  const first = await rowYear(page, 0);
  await expectShown(page, first);
  await page.keyboard.press('ArrowRight');
  const second = await rowYear(page, 1);
  await expectShown(page, second);
  await expectAnnounced(page, second);
  await page.keyboard.press('ArrowLeft');
  await expectAnnounced(page, first);
  await expect(page.getByTestId('chart-live')).not.toContainText(second);
  expect(errors).toEqual([]);
});

test('teclado: en el último año → sigue mostrando un año de la tabla', async ({ page }) => {
  const errors = await open(page);
  await tabToChart(page);
  for (let i = 0; i < 20; i++) await page.keyboard.press('ArrowRight');
  const last = await page.locator('[data-testid="tabla-datos"] tbody th').last().innerText();
  await expectShown(page, last);
  await page.keyboard.press('ArrowRight');
  // El año va en un <tspan> del SVG: innerText solo existe en elementos HTML, así que se lee textContent.
  const shown = (await page.getByTestId('chart-tooltip-year').textContent()) ?? '';
  expect(await page.locator('[data-testid="tabla-datos"] tbody th').allInnerTexts()).toContain(shown);
  await expectShown(page, shown);
  expect(errors).toEqual([]);
});

test.describe('toque a 375 px', () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 800 } });

  test('tocar 2022 muestra el año y sus dos valores', async ({ page }) => {
    const errors = await open(page);
    const p = await yearX(page, '2022');
    await page.touchscreen.tap(p.x, p.y);
    await expectShown(page, '2022');
    expect(errors).toEqual([]);
  });
});
