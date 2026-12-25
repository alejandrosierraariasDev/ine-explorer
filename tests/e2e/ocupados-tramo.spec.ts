import { expect, test, type Page } from '@playwright/test';

// FACT-75: tramo de trimestres del gráfico de ocupados (ratón, dedo, teclado) y animación breve.
async function open(page: Page, width = 1280): Promise<void> {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('./');
  await expect(page.getByTestId('chart')).toBeVisible();
  await expect(page.getByTestId('chart-x-tick').first()).toBeVisible();
}

const ticks = (page: Page): Promise<string[]> => page.getByTestId('chart-x-tick').allTextContents();

async function xDe(page: Page, i: number): Promise<number> {
  const caja = await page.getByTestId('chart-x-tick').nth(i).boundingBox();
  return (caja?.x ?? 0) + (caja?.width ?? 0) / 2;
}

test('hay un solo gráfico y sus marcas del eje se escriben AAAATn', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('chart')).toHaveCount(1);
  for (const t of await ticks(page)) expect(t).toMatch(/^\d{4}T[1-4]$/);
});

test('con el ratón: arrastrar de un trimestre a otro deja ese tramo con sus dos extremos y se puede volver', async ({ page }) => {
  await open(page);
  const todos = await ticks(page);
  expect(todos.length).toBeGreaterThan(4);
  const brush = (await page.getByTestId('range-brush').boundingBox()) as { y: number; height: number };
  const y = brush.y + brush.height / 2;
  const a = await xDe(page, 1);
  const b = await xDe(page, 3);
  await page.mouse.move(a, y);
  await page.mouse.down();
  await page.mouse.move((a + b) / 2, y, { steps: 4 });
  await page.mouse.move(b, y, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByTestId('chart-x-tick')).toHaveText(todos.slice(1, 4));
  await expect(page.getByTestId('range-reset')).toBeVisible();
  await page.getByTestId('range-reset').click();
  await expect(page.getByTestId('chart-x-tick')).toHaveText(todos);
});

test('con el teclado: las flechas de los extremos acortan el tramo y se aplica al momento', async ({ page }) => {
  await open(page);
  const todos = await ticks(page);
  const ini = page.getByTestId('range-start-handle');
  const fin = page.getByTestId('range-end-handle');
  await expect(ini).toHaveAttribute('aria-valuetext', todos[0] as string);
  await expect(fin).toHaveAttribute('aria-valuetext', todos[todos.length - 1] as string);
  await ini.focus();
  await page.keyboard.press('ArrowRight');
  await expect(ini).toHaveAttribute('aria-valuetext', todos[1] as string);
  await fin.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('chart-x-tick')).toHaveText(todos.slice(1, todos.length - 1));
});

test('con el dedo: arrastrar sobre la pista selecciona el tramo', async ({ browser }) => {
  const contexto = await browser.newContext({ viewport: { width: 768, height: 900 }, hasTouch: true });
  const page = await contexto.newPage();
  await page.goto('./');
  await expect(page.getByTestId('chart-x-tick').first()).toBeVisible();
  const todos = await ticks(page);
  const caja = (await page.getByTestId('range-brush').boundingBox()) as { x: number; y: number; width: number; height: number };
  const y = caja.y + caja.height / 2;
  const sesion = await contexto.newCDPSession(page);
  const toque = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number): Promise<unknown> => sesion.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await toque('touchStart', caja.x + 1);
  await toque('touchMove', caja.x + caja.width / 4);
  await toque('touchMove', caja.x + caja.width / 2);
  await toque('touchEnd', caja.x + caja.width / 2);
  await expect(page.getByTestId('range-reset')).toBeVisible();
  expect((await ticks(page)).length).toBeLessThan(todos.length);
  await contexto.close();
});

test('la transición es de 400 ms o menos, única, y con prefers-reduced-motion: reduce no hay animación', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page);
  const duraciones = (): Promise<number[]> =>
    page.getByTestId('chart').evaluate((e) => e.getAnimations({ subtree: true }).map((a) => Number(a.effect?.getComputedTiming().endTime ?? 0)));
  expect(Math.max(0, ...(await duraciones()))).toBeLessThanOrEqual(400);
  await page.getByTestId('range-start-handle').focus();
  await page.keyboard.press('ArrowRight');
  expect(Math.max(0, ...(await duraciones()))).toBeLessThanOrEqual(400);
  await page.waitForTimeout(500);
  expect(await duraciones()).toEqual([]);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.keyboard.press('ArrowRight');
  expect(await duraciones()).toEqual([]);
});
