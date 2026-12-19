import { expect, test, type Page } from '@playwright/test';
import { after, serve } from '../baseline.js';

// FACT-35 (REQ-MOV-1): aunque el gráfico quede fuera de la pantalla al cargar, a los 600 ms
// las dos líneas llegan a 2026 sin que nadie haga scroll.
test('sin reduce y fuera de pantalla: a los 600 ms las dos series están dibujadas enteras', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const html = (await after('larga')).toString();
  await page.setContent(html.replace('<section class="chart-section"', '<div style="height:3000px"></div><section class="chart-section"'));
  const deadline = Date.now() + 600;
  const clips = (): Promise<string[]> => page.locator('svg.chart .series').evaluateAll((gs) => gs.map((g) => getComputedStyle(g).clipPath));
  await expect(page.locator('svg.chart')).toHaveClass(/drawn/, { timeout: 600 });
  await expect.poll(clips, { timeout: Math.max(1, deadline - Date.now()), intervals: [20] }).toEqual(['inset(-20px)', 'inset(-20px)']);
});

interface DrawState { clips: string[]; running: number; lastYears: (string | null)[]; reach: boolean[] }

/** Estado del dibujo: recorte de cada serie, animaciones en curso y si el final de cada línea llega al punto de su último año. */
const state = (page: Page): Promise<DrawState> =>
  page.evaluate(() => {
    const groups = [...document.querySelectorAll('svg.chart .series')];
    const last = (g: Element): Element | undefined => [...g.querySelectorAll('.point')].at(-1);
    const reaches = (g: Element): boolean => {
      const line = g.querySelector('polyline')?.getBoundingClientRect();
      const point = last(g)?.getBoundingClientRect();
      return line !== undefined && point !== undefined && line.right >= point.left;
    };
    return {
      clips: groups.map((g) => getComputedStyle(g).clipPath),
      running: document.getAnimations().length,
      lastYears: groups.map((g) => last(g)?.getAttribute('data-anio') ?? null),
      reach: groups.map(reaches),
    };
  });

/** Espera hasta que hayan pasado `ms` desde `start`: las mediciones del criterio son a instantes fijos tras la carga. */
const at = (start: number, ms: number): Promise<void> => new Promise((done) => setTimeout(done, Math.max(0, start + ms - Date.now())));

const DRAWN: DrawState = { clips: ['inset(-20px)', 'inset(-20px)'], running: 0, lastYears: ['2026', '2026'], reach: [true, true] };

// REQ-MOV-1 sobre la portada servida (navegación real, no setContent): a los 600 ms y a los 2000 ms de la carga
// las dos líneas están enteras hasta 2026, en móvil, tableta y escritorio.
for (const [width, height] of [[375, 667], [768, 1024], [1280, 720]] as const) {
  test(`${width} px, sin reduce: a los 600 y a los 2000 ms de la carga las dos líneas llegan a 2026`, async ({ page }) => {
    const served = await serve({ portada: await after('larga') });
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(`${served.url}portada`);
    const loaded = Date.now();
    await at(loaded, 600);
    expect(await state(page)).toEqual(DRAWN);
    await at(loaded, 2000);
    expect(await state(page)).toEqual(DRAWN);
    served.close();
  });
}

// REQ-MOV-2: con reduce, el primer estado observable ya es el final, sin recorte ni animación.
test('con reduce, desde el primer pintado las dos líneas llegan a 2026 sin animaciones', async ({ page }) => {
  const served = await serve({ portada: await after('larga') });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${served.url}portada`, { waitUntil: 'commit' });
  await page.locator('svg.chart .series').nth(1).waitFor({ state: 'attached' });
  const first = await state(page);
  expect(first).toEqual({ ...DRAWN, clips: ['none', 'none'] });
  served.close();
});
