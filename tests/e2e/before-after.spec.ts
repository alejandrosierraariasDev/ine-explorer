import { expect, test, type Page } from '@playwright/test';
import { after, beforeRedesign, DATASET_NAMES } from '../baseline.js';

// FACT-31 (REQ-DIS-9): el rediseño visual no cambia lo que la portada dice ni cómo la lee un lector de pantalla.
// «Antes» es la portada de `dev` justo antes del rediseño (tests/fixtures/baseline/portada-dev*.html) y «después»
// la que genera ahora el servidor con las mismas respuestas grabadas del INE y la misma fecha. Las dos se montan
// con setContent: la web estática contra la que corre esta suite no lleva gráfico ni datos.

/** Lo que se lee en pantalla: cifra clave, frase y celdas de la tabla, tal como las pinta el navegador. */
const shown = (page: Page): Promise<{ figure: string; phrase: string; caption: string; cells: string[][] }> =>
  page.evaluate(() => {
    const text = (e: Element | null): string => (e?.textContent ?? '').trim();
    return {
      figure: text(document.querySelector('.key-figure')),
      phrase: text(document.querySelector('.phrase > p:last-child')),
      caption: text(document.querySelector('caption')),
      cells: [...document.querySelectorAll('table tr')].map((row) => [...row.children].map(text)),
    };
  });

/** La navegación de la cabecera en el árbol de accesibilidad (FACT-32): un landmark con sus tres enlaces, dentro del banner. */
const NAV_TREE = ['- navigation:', '  - link "Gráfico":', '    - /url: "#grafico"', '  - link "Datos":', '    - /url: "#datos"', '  - link "Fuentes":', '    - /url: "#fuentes"']
  .map((line) => `  ${line}\n`)
  .join('');

/** El enlace a la página «Relaciones» (FACT-42), detrás del nav en la cabecera: lo otro que el árbol de ahora tiene de más. */
const PAGES_TREE = '  - link "Relaciones":\n    - /url: relaciones.html\n';

/** El enlace a la página «Explorador» (FACT-80), al final del main: lo único más que el árbol de ahora tiene en el main. */
const EXPLORADOR_TREE = '  - paragraph:\n    - link "Explorador":\n      - /url: explorador.html\n';

for (const dataset of DATASET_NAMES) {
  test(`serie ${dataset}: el árbol de accesibilidad (roles y nombres) es idéntico al de antes del rediseño`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.setContent(beforeRedesign(dataset).toString());
    const old = await page.locator('body').ariaSnapshot();
    await page.setContent((await after(dataset)).toString());
    const now = await page.locator('body').ariaSnapshot();
    // La comparación tiene contenido: el árbol lleva el titular, el gráfico con sus puntos, las fichas y la tabla.
    for (const part of ['heading "IPC frente a salarios" [level=1]', 'group "IPC frente a salarios, base 100 en', 'region "Tabla de datos"', 'region "Fuente de los datos"', 'contentinfo']) {
      expect(old).toContain(part);
    }
    expect(old.split('\n').length).toBeGreaterThan(40);
    // FACT-32 añade a la cabecera la navegación por anclas: es lo único que el árbol de ahora tiene de más. Se
    // comprueba que está, tal cual y una sola vez, justo detrás de la marca, y el resto se compara con el de antes.
    expect(now.split(NAV_TREE)).toHaveLength(2);
    expect(now).toContain(`- paragraph: ine-explorer\n${NAV_TREE}${PAGES_TREE}`);
    expect(old).not.toContain('navigation');
    expect(old).not.toContain('Relaciones');
    // FACT-80 añade el enlace al Explorador al final del main: está una sola vez y lo demás sigue igual que antes.
    expect(now.split(EXPLORADOR_TREE)).toHaveLength(2);
    expect(old).not.toContain('Explorador');
    expect(now.replace(NAV_TREE + PAGES_TREE, '').replace(EXPLORADOR_TREE, '')).toBe(old);
  });

  test(`serie ${dataset}: la cifra clave, la frase y la tabla que se ven son las de antes del rediseño`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.setContent(beforeRedesign(dataset).toString());
    const old = await shown(page);
    await page.setContent((await after(dataset)).toString());
    const now = await shown(page);
    expect(old.figure).toMatch(/^[+−-]\d+,\d %$/);
    expect(old.cells.length).toBeGreaterThanOrEqual(4);
    expect(old.cells[0]).toEqual(['Año', 'IPC', 'Salarios']);
    expect(now).toEqual(old);
    await expect(page.getByTestId('dato-clave')).toHaveText(old.figure);
    await expect(page.getByTestId('descripcion')).toHaveText(old.phrase);
  });
}

// La animación de entrada dibuja las líneas de izquierda a derecha. Tiene que acabar enseguida: con la serie
// larga, quien mire (o capture) la portada medio segundo después de abrirla ve las líneas hasta el último año.
test('la animación de entrada es breve y, al acabar, las líneas llegan al último año de la tabla', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setContent((await after('larga')).toString());
  const series = page.locator('svg.chart .series');
  await expect(series).toHaveCount(2);
  const durations = await series.evaluateAll((els) => els.map((e) => ({ property: getComputedStyle(e).transitionProperty, seconds: parseFloat(getComputedStyle(e).transitionDuration), delay: parseFloat(getComputedStyle(e).transitionDelay) })));
  for (const d of durations) {
    expect(d.property).toBe('clip-path');
    expect(d.seconds).toBeGreaterThan(0);
    expect(d.seconds).toBeLessThanOrEqual(0.3);
    expect(d.delay).toBe(0);
  }
  await expect(page.locator('svg.chart')).toHaveClass(/drawn/);
  // Al terminar, el recorte deja ver el grupo entero (con margen para los marcadores): ninguna línea queda cortada.
  await expect.poll(() => series.evaluateAll((els) => els.map((e) => getComputedStyle(e).clipPath))).toEqual(['inset(-20px)', 'inset(-20px)']);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  const reach = await page.evaluate(() => {
    const right = (sel: string): number[] => [...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect().right);
    const lastYear = [...document.querySelectorAll('svg.chart .point')].filter((p) => p.getAttribute('data-anio') === '2026').map((p) => p.getBoundingClientRect().left);
    return { lines: right('svg.chart polyline'), lastYear, rows: [...document.querySelectorAll('tbody th')].map((th) => th.textContent) };
  });
  expect(reach.rows.at(-1)).toBe('2026');
  expect(reach.lastYear).toHaveLength(2);
  for (const line of reach.lines) expect(line).toBeGreaterThanOrEqual(Math.min(...reach.lastYear));
});

test('con prefers-reduced-motion la portada no anima nada y las líneas están completas desde el principio', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setContent((await after('larga')).toString());
  await expect(page.locator('svg.chart')).not.toHaveClass(/js-draw/);
  expect(await page.locator('svg.chart .series').evaluateAll((els) => els.map((e) => getComputedStyle(e).clipPath))).toEqual(['none', 'none']);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});
