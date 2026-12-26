import { expect, test, type Page } from '@playwright/test';

// FACT-75: tramo de trimestres del gráfico de ocupados (ratón, dedo, teclado) y animación breve.
async function open(page: Page, width = 1280, ruta = './'): Promise<void> {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(ruta);
  await expect(page.getByTestId('grafico-trimestres').locator('svg')).toBeVisible();
  await expect(page.getByTestId('eje-x-etiqueta').first()).toBeVisible();
}

const ticks = (page: Page): Promise<string[]> => page.getByTestId('eje-x-etiqueta').allTextContents();

/** Etiquetas del eje X que se ven (las que el eje no muestra no tienen caja). */
async function visibles(page: Page): Promise<string[]> {
  const todas = page.getByTestId('eje-x-etiqueta');
  const out: string[] = [];
  for (let k = 0; k < (await todas.count()); k++) if (await todas.nth(k).isVisible()) out.push(((await todas.nth(k).textContent()) ?? '').trim());
  return out;
}

/** Trimestres de la serie completa, en el formato del eje («2022T1»), leídos de la tabla («T1 2022»). */
async function serie(page: Page): Promise<string[]> {
  const filas = await page.getByTestId('grafico-ocupados-tabla').locator('tbody th').allTextContents();
  return filas.map((t) => t.trim().replace(/^(T\d) (\d{4})$/, '$2$1'));
}

/** Punto de la zona de selección donde cae el trimestre `i` de `n` (la zona va del primero al último). */
async function punto(page: Page, i: number, n: number): Promise<{ x: number; y: number }> {
  await page.getByTestId('tramo-zona').scrollIntoViewIfNeeded();
  const zona = (await page.getByTestId('tramo-zona').boundingBox()) as { x: number; y: number; width: number; height: number };
  return { x: zona.x + (zona.width * i) / (n - 1), y: zona.y + zona.height / 2 };
}

const EJEMPLO = ['2022T1', '2022T2', '2022T3', '2022T4', '2023T1', '2023T2', '2023T3', '2023T4'];

/**
 * Tramo de 8 trimestres que se elige: el de la spec (2022T1–2023T4) si la serie servida lo tiene; si no (los datos
 * vivos del INE pueden empezar más tarde), los 8 trimestres que siguen al primero, para que ambos extremos se muevan.
 */
function tramoDe(todos: string[]): string[] {
  return EJEMPLO.every((t) => todos.includes(t)) ? EJEMPLO : todos.slice(1, 1 + EJEMPLO.length);
}

test('hay un solo gráfico y sus marcas del eje se escriben AAAATn', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('grafico-trimestres')).toHaveCount(1);
  await expect(page.getByTestId('grafico-trimestres').locator('svg')).toHaveCount(1);
  for (const t of await ticks(page)) expect(t).toMatch(/^\d{4}T[1-4]$/);
  await expect(page.getByTestId('sector-conmutador')).toHaveCount(4);
});

test('con el ratón: arrastrar sobre el gráfico de 2022T1 a 2023T4 deja ese tramo y se puede volver', async ({ page }) => {
  await open(page);
  const todos = await serie(page);
  const TRAMO = tramoDe(todos);
  const [DESDE, HASTA] = [TRAMO[0] as string, TRAMO[TRAMO.length - 1] as string];
  const a = await punto(page, todos.indexOf(DESDE), todos.length);
  const b = await punto(page, todos.indexOf(HASTA), todos.length);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 10 });
  await page.mouse.up();
  await expect(page.getByTestId('eje-x-etiqueta')).toHaveText(TRAMO);
  await expect(page.getByTestId('tramo-desde')).toHaveAttribute('aria-valuetext', DESDE);
  await expect(page.getByTestId('tramo-hasta')).toHaveAttribute('aria-valuetext', HASTA);
  await expect(page.getByTestId('grafico-ocupados-detalle')).toBeHidden();
  await page.getByTestId('tramo-ver-todos').click();
  await expect(page.getByTestId('tramo-ver-todos')).toHaveCount(0);
  expect((await ticks(page)).length).toBeGreaterThan(TRAMO.length);
});

/** Huecos en px entre cada etiqueta visible del eje X y la siguiente (negativo si se pisan). */
async function huecos(page: Page): Promise<number[]> {
  return page.getByTestId('eje-x-etiqueta').evaluateAll((els) => {
    const cajas = els.map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
    return cajas.slice(1).map((r, k) => r.left - (cajas[k] as DOMRect).right);
  });
}

for (const ancho of [360, 375, 768, 1024, 1280]) {
  test(`a ${ancho} px las etiquetas del eje de la serie completa se leen: en orden, sin pisarse y sin scroll horizontal`, async ({ page }) => {
    await open(page, ancho);
    const vistos = await visibles(page);
    const todos = await serie(page);
    expect(vistos.length).toBeGreaterThan(1);
    expect(vistos[0]).toBe(todos[0]);
    expect(vistos.every((t, k) => k === 0 || todos.indexOf(t) > todos.indexOf(vistos[k - 1] as string))).toBe(true);
    for (const h of await huecos(page)) expect(h).toBeGreaterThanOrEqual(8);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(ancho);
  });
}

test('a 375 px, con el tramo 2022T1–2023T4, se ven sus 8 trimestres sin pisarse', async ({ page }) => {
  await open(page, 375);
  const todos = await serie(page);
  const TRAMO = tramoDe(todos);
  const [DESDE, HASTA] = [TRAMO[0] as string, TRAMO[TRAMO.length - 1] as string];
  const desde = page.getByTestId('tramo-desde');
  await desde.focus();
  for (let k = 0; k < todos.indexOf(DESDE); k++) await page.keyboard.press('ArrowRight');
  const hasta = page.getByTestId('tramo-hasta');
  await hasta.focus();
  for (let k = todos.length - 1; k > todos.indexOf(HASTA); k--) await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('eje-x-etiqueta')).toHaveText(TRAMO);
  expect(await visibles(page)).toEqual(TRAMO);
  for (const h of await huecos(page)) expect(h).toBeGreaterThanOrEqual(8);
});

test('con el ratón: arrastrar los extremos «Desde» y «Hasta» también elige el tramo', async ({ page }) => {
  await open(page);
  const todos = await serie(page);
  const TRAMO = tramoDe(todos);
  const [DESDE, HASTA] = [TRAMO[0] as string, TRAMO[TRAMO.length - 1] as string];
  const arrastrar = async (id: string, objetivo: string): Promise<void> => {
    const asa = page.getByTestId(id);
    for (let k = 0; k < 6; k++) {
      const actual = todos.indexOf((await asa.getAttribute('aria-valuetext')) ?? '');
      const falta = (await punto(page, todos.indexOf(objetivo), todos.length)).x - (await punto(page, actual, todos.length)).x;
      if (Math.abs(falta) < 1) return;
      await asa.scrollIntoViewIfNeeded();
      const caja = (await asa.boundingBox()) as { x: number; y: number; width: number; height: number };
      await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
      await page.mouse.down();
      await page.mouse.move(caja.x + caja.width / 2 + falta, caja.y + caja.height / 2, { steps: 8 });
      await page.mouse.up();
    }
  };
  await arrastrar('tramo-desde', DESDE);
  await arrastrar('tramo-hasta', HASTA);
  await expect(page.getByTestId('tramo-desde')).toHaveAttribute('aria-valuetext', DESDE);
  await expect(page.getByTestId('eje-x-etiqueta')).toHaveText(TRAMO);
});

test('un clic sobre el gráfico sigue mostrando el detalle del trimestre y no elige tramo', async ({ page }) => {
  await open(page);
  const todos = await serie(page);
  const TRAMO = tramoDe(todos);
  const DESDE = TRAMO[0] as string;
  const p = await punto(page, todos.indexOf(DESDE), todos.length);
  await page.mouse.click(p.x, p.y);
  await expect(page.getByTestId('grafico-ocupados-detalle-trimestre')).toHaveText(DESDE.replace(/^(\d{4})(T\d)$/, '$2 $1'));
  await expect(page.getByTestId('tramo-ver-todos')).toHaveCount(0);
});

test('con el teclado: las flechas de los extremos llegan a 2022T1–2023T4 y se aplica al momento', async ({ page }) => {
  await open(page);
  const todos = await serie(page);
  const TRAMO = tramoDe(todos);
  const [DESDE, HASTA] = [TRAMO[0] as string, TRAMO[TRAMO.length - 1] as string];
  const ini = page.getByTestId('tramo-desde');
  const fin = page.getByTestId('tramo-hasta');
  await expect(ini).toHaveAttribute('aria-valuetext', todos[0] as string);
  await expect(fin).toHaveAttribute('aria-valuetext', todos[todos.length - 1] as string);
  await ini.focus();
  for (let k = 0; k < todos.indexOf(DESDE); k++) await page.keyboard.press('ArrowRight');
  await fin.focus();
  for (let k = todos.length - 1; k > todos.indexOf(HASTA); k--) await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('eje-x-etiqueta')).toHaveText(TRAMO);
  await page.getByTestId('tramo-ver-todos').press('Enter');
  await expect(ini).toHaveAttribute('aria-valuetext', todos[0] as string);
});

test('con el dedo: deslizar sobre el gráfico de 2022T1 a 2023T4 selecciona el tramo', async ({ browser }) => {
  const contexto = await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true });
  const page = await contexto.newPage();
  await page.goto('./');
  await expect(page.getByTestId('eje-x-etiqueta').first()).toBeVisible();
  await page.getByTestId('tramo-zona').scrollIntoViewIfNeeded();
  const todos = await serie(page);
  const TRAMO = tramoDe(todos);
  const [DESDE, HASTA] = [TRAMO[0] as string, TRAMO[TRAMO.length - 1] as string];
  const a = await punto(page, todos.indexOf(DESDE), todos.length);
  const b = await punto(page, todos.indexOf(HASTA), todos.length);
  const sesion = await contexto.newCDPSession(page);
  const toque = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number): Promise<unknown> => sesion.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: a.y }] });
  await toque('touchStart', a.x);
  for (let k = 1; k <= 8; k++) await toque('touchMove', a.x + ((b.x - a.x) * k) / 8);
  await toque('touchEnd', b.x);
  await expect(page.getByTestId('eje-x-etiqueta')).toHaveText(TRAMO);
  await expect(page.getByTestId('tramo-ver-todos')).toBeVisible();
  await contexto.close();
});

test('la transición es de 400 ms o menos, única, y con prefers-reduced-motion: reduce no hay animación', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page);
  const duraciones = (): Promise<number[]> =>
    page.getByTestId('grafico-trimestres').evaluate((e) => e.getAnimations({ subtree: true }).map((a) => Number(a.effect?.getComputedTiming().endTime ?? 0)));
  expect(Math.max(0, ...(await duraciones()))).toBeLessThanOrEqual(400);
  await page.getByTestId('tramo-desde').focus();
  await page.keyboard.press('ArrowRight');
  expect(Math.max(0, ...(await duraciones()))).toBeLessThanOrEqual(400);
  await expect.poll(duraciones, { timeout: 500 }).toEqual([]);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.keyboard.press('ArrowRight');
  expect(await duraciones()).toEqual([]);
});
