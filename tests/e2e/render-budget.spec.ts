import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { after, before, BUDGET, serve, type Served } from '../baseline.js';

// Rendimiento frente a la base B (AC-CHART-8-3). «Antes» es la portada que servía el producto antes del cambio
// (fixture congelada del commit anterior) y «después» la que genera ahora, las dos con los mismos datos grabados
// del INE y servidas por el mismo servidor local con las cabeceras de la aplicación. Se navega a una y a otra
// alternando el orden, para que el ruido de la máquina afecte por igual a las dos.
//  - Tiempo de renderizado: lo que el motor del navegador tarda en calcular estilos, maquetar la portada con su
//    gráfico y ejecutar su script en esa navegación (RecalcStyleDuration + LayoutDuration + ScriptDuration de
//    DevTools, en microsegundos). De cada portada se toma el cuartil inferior: el ruido de la máquina solo suma
//    tiempo, así que los valores bajos son los que describen la página.
//  - Tamaño transferido: transferSize de la navegación (cabeceras y cuerpo que han viajado por la red).
//  - El primer pintado (first-contentful-paint) se anota como dato, sin umbral: Chrome lo redondea a 4 ms, y sobre
//    unos 20 ms ese escalón ya es mayor que el 10 % que se quiere comprobar.
// playwright.config.ts ejecuta este fichero en un proyecto aparte, cuando el resto de la suite ha terminado, para
// que ningún otro test compita por la CPU mientras se mide.
interface Sample {
  render: number;
  paint: number;
  transfer: number;
  points: number;
}

type Name = 'antes' | 'despues';
type Pick = (s: Sample) => number;
const ROUND = 20;
const ROUNDS = 6;
const ORDERS: Name[][] = [['antes', 'despues'], ['despues', 'antes']];
const WORK = ['RecalcStyleDuration', 'LayoutDuration', 'ScriptDuration'];

function lowerQuartile(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return Number(sorted[Math.floor((sorted.length - 1) / 4)]);
}

/** Milisegundos que el motor ha dedicado a estilos, maquetación y script en el documento cargado. */
async function renderWork(devtools: CDPSession): Promise<number> {
  const { metrics } = await devtools.send('Performance.getMetrics');
  const seconds = metrics.filter((m) => WORK.includes(m.name)).map((m) => m.value);
  expect(seconds).toHaveLength(WORK.length);
  return seconds.reduce((sum, value) => sum + value, 0) * 1000;
}

async function sample(page: Page, devtools: CDPSession, url: string): Promise<Sample> {
  await page.goto(url);
  await page.locator('svg.chart').waitFor();
  const painted = await page.evaluate(
    () =>
      new Promise<Omit<Sample, 'render'>>((resolve) => {
        new PerformanceObserver((list, observer) => {
          const paint = list.getEntriesByName('first-contentful-paint')[0];
          if (paint === undefined) return;
          observer.disconnect();
          const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
          resolve({ paint: paint.startTime, transfer: Number(navigation?.transferSize), points: document.querySelectorAll('svg.chart .point').length });
        }).observe({ type: 'paint', buffered: true });
      }),
  );
  return { ...painted, render: await renderWork(devtools) };
}

test.describe('rendimiento frente a la base B de antes del cambio', () => {
  let served: Served;
  test.beforeAll(async () => {
    served = await serve({ antes: before(), despues: await after() });
  });
  test.afterAll(() => served.close());

  test('el gráfico se renderiza y la portada se transfiere en ≤ 1,10 × B', async ({ page }, info) => {
    test.setTimeout(180_000);
    const devtools = await page.context().newCDPSession(page);
    await devtools.send('Performance.enable');
    // Las portadas llevan la caché HTTP de la app (PORTADA_CACHE_CONTROL, vigente unos minutos para abrirlas sin
    // red): sin desactivar la caché del navegador, cada navegación tras la primera saldría de ella con transferSize 0
    // y sin el trabajo de una carga real. Se mide siempre la descarga entera, con las mismas cabeceras de la app.
    await devtools.send('Network.enable');
    await devtools.send('Network.setCacheDisabled', { cacheDisabled: true });
    const samples: Record<Name, Sample[]> = { antes: [], despues: [] };
    const measure = (name: Name, pick: Pick): number => lowerQuartile(samples[name].map(pick));
    const ratio = (pick: Pick): number => measure('despues', pick) / measure('antes', pick);
    const render: Pick = (s) => s.render;
    const paint: Pick = (s) => s.paint;
    const transfer: Pick = (s) => s.transfer;
    // Calentamiento: la primera navegación a cada portada no se cuenta.
    for (const name of ORDERS[0] ?? []) await sample(page, devtools, served.url + name);
    // Si una tanda no basta, se amplía la muestra (no se descarta nada): con más navegaciones la medida converge.
    for (let round = 0; round < ROUNDS && (round === 0 || ratio(render) > BUDGET); round++) {
      for (let i = 0; i < ROUND; i++) {
        for (const name of ORDERS[i % 2] ?? []) samples[name].push(await sample(page, devtools, served.url + name));
      }
    }
    const line = (label: string, unit: string, pick: Pick, digits: number): string =>
      `${label}: B ${measure('antes', pick).toFixed(digits)} ${unit}, después ${measure('despues', pick).toFixed(digits)} ${unit} (×${ratio(pick).toFixed(3)})`;
    info.annotations.push({
      type: 'medida',
      description: `${line('renderizado', 'ms', render, 3)}; ${line('transferido', 'bytes', transfer, 0)}; ${line('primer pintado', 'ms', paint, 0)}; ${samples.antes.length} navegaciones por portada`,
    });
    expect(samples.antes.every((s) => s.points > 0 && s.points === samples.despues[0]?.points)).toBe(true);
    expect(samples.antes.every((s) => s.transfer === samples.antes[0]?.transfer)).toBe(true);
    expect(measure('antes', transfer)).toBeGreaterThan(before().length);
    expect(measure('antes', render)).toBeGreaterThan(0);
    expect(measure('antes', paint)).toBeGreaterThan(0);
    expect(ratio(transfer)).toBeLessThanOrEqual(BUDGET);
    expect(ratio(render)).toBeLessThanOrEqual(BUDGET);
  });
});
