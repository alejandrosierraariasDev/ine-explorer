import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { createDataCache } from '../../src/ipc-route.js';
import { createApp } from '../../src/server.js';
import { ipcMcp, type IpcMode } from '../ipc-mcp.js';

// FACT-43: avisos de actualización del IPC junto al gráfico de «Relaciones», sobre la app de verdad (src/server.ts)
// con un doble del MCP del INE cuyo modo cambia entre descargas lanzadas con POST /api/ipc/actualizar.
const FALLO = 'Mostrando el último dato disponible del 15/11/2026: no se pudo actualizar desde el INE';
const REVISADO = 'Dato revisado: agosto de 2026, antes 2,1 %, ahora 2,3 %';

let app: Server;
let origin: string;
let mcp: ReturnType<typeof ipcMcp>;

test.beforeEach(async () => {
  mcp = ipcMcp();
  app = createApp({ url: 'http://mcp.test/mcp', fetcher: mcp.fetcher }, undefined, undefined, createDataCache(0), { allowFakeDate: true, deadlineMs: 200 });
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
});
test.afterEach(() => {
  app.close();
});

async function update(request: APIRequestContext, mode: IpcMode, fecha: string): Promise<void> {
  mcp.set(mode);
  const res = await request.post(`${origin}/api/ipc/actualizar`, { data: { fecha } });
  expect(res.status()).toBe(200);
}

async function open(page: Page, width = 1280): Promise<void> {
  await page.route('**/*ine.es/**', (route) => route.abort());
  await page.setViewportSize({ width, height: 800 });
  await page.goto(`${origin}/relaciones.html`);
  await expect(page.getByTestId('ipc-grafico').locator('svg.rel-svg')).toBeVisible();
}

test('tras un HTTP 500 el gráfico conserva los 24 periodos y el aviso sale en una región aria-live', async ({ page, request }) => {
  await update(request, 'ok', '2026-11-15');
  await update(request, 'http500', '2026-11-16');
  await open(page);
  await expect(page.getByTestId('ipc-dato')).toHaveCount(24);
  await expect(page.getByTestId('ipc-dato').filter({ hasText: 'agosto de 2026: 2,1 %' })).toHaveCount(1);
  await expect(page.locator('svg.rel-svg circle')).toHaveCount(24);
  const aviso = page.getByTestId('ipc-aviso');
  await expect(aviso).toHaveText([FALLO]);
  await expect(page.locator('[role="status"][aria-live="polite"]').getByTestId('ipc-aviso')).toHaveCount(1);
  await expect(page.getByTestId('ipc-grafico').getByTestId('ipc-aviso')).toHaveCount(0);
});

test('dato nuevo y revisado se ven junto al gráfico y el nuevo sigue tras recargar', async ({ page, request }) => {
  await update(request, 'ok', '2026-11-15');
  await update(request, 'octubre', '2026-11-16');
  await open(page);
  await expect(page.getByTestId('ipc-aviso')).toHaveText(['Dato nuevo: octubre de 2026']);
  await page.reload();
  await expect(page.getByTestId('ipc-aviso')).toHaveText(['Dato nuevo: octubre de 2026']);
  await update(request, 'octubre', '2026-11-17');
  await page.reload();
  await expect(page.getByTestId('ipc-grafico').locator('svg.rel-svg')).toBeVisible();
  await expect(page.getByTestId('ipc-aviso')).toHaveCount(0);
});

for (const [width, mode, text] of [
  [360, 'revisado', REVISADO],
  [768, 'http500', FALLO],
  [1280, 'http500', FALLO],
] as const) {
  test(`a ${width} px el aviso «${text.slice(0, 12)}…» se lee entero, sin solapar el gráfico ni scroll horizontal`, async ({ page, request }) => {
    await update(request, 'ok', '2026-11-15');
    await update(request, mode, '2026-11-16');
    await open(page, width);
    const aviso = page.getByTestId('ipc-aviso');
    await expect(aviso).toHaveText([text]);
    await expect(aviso).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const box = (await aviso.boundingBox())!;
    const chart = (await page.getByTestId('ipc-grafico').boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y).toBeGreaterThanOrEqual(chart.y + chart.height);
    expect(await aviso.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  });
}
