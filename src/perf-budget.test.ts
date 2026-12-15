import { describe, expect, it } from 'vitest';
import { after, before, BUDGET, chartOf } from '../tests/baseline.js';
import { FICHA_STYLE, FOOTER } from './render.js';

/**
 * Presupuesto de bytes de AC-CHART-8-3. La base B no es un número escrito a mano: se mide en cada ejecución de
 * la portada de antes del cambio (tests/fixtures/baseline/portada-antes.html), y la de después se genera aquí
 * con los mismos datos grabados y la misma fecha. El tamaño transferido por HTTP se mide en
 * tests/integration/perf.int.test.ts y, con el tiempo de pintado en el navegador, en tests/e2e/performance.spec.ts.
 */
const bytes = (s: string): number => Buffer.byteLength(s, 'utf8');
const points = (html: string): string[] => html.match(/data-series="[^"]*" data-year="\d+" data-value="[^"]*"/g) ?? [];
const names = (html: string): string[] => html.match(/aria-label="[^"]*"/g) ?? [];
const table = (html: string): string => /<table[\s\S]*<\/table>/.exec(html)?.[0] ?? '';
const fichas = (html: string): string => /<section class="sources"[\s\S]*?<\/section>/.exec(html)?.[0] ?? '';

describe('base B: la portada de antes del cambio', () => {
  it('es la portada con el gráfico anterior, sin tarjeta ni etiquetas de serie', () => {
    const html = before().toString('utf8');
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html.endsWith('</html>')).toBe(true);
    expect(chartOf(before())).toContain('<svg');
    expect(html).not.toContain('chart-card');
    expect(html).not.toContain('series-label');
  });
  it('lleva las mismas fichas, la misma hoja de fichas y el mismo pie que la portada de ahora: solo las separa el gráfico', async () => {
    const old = before().toString('utf8');
    const now = (await after()).toString('utf8');
    expect(fichas(old).match(/<article class="source"/g)).toHaveLength(2);
    expect(fichas(old)).toBe(fichas(now));
    expect(old.split(FICHA_STYLE)).toHaveLength(2);
    expect(now.split(FICHA_STYLE)).toHaveLength(2);
    expect(old.endsWith(`</main>${FOOTER}</body>\n</html>`)).toBe(true);
    expect(now.endsWith(`</main>${FOOTER}</body>\n</html>`)).toBe(true);
  });
});

describe('presupuesto de bytes de la portada (≤ 1,10 × B)', () => {
  it('la portada no supera 1,10 × la base', async () => {
    const b = before().length;
    const a = (await after()).length;
    expect(chartOf(await after())).toContain('class="chart-card"');
    expect(b).toBeGreaterThan(0);
    expect(a / b).toBeLessThanOrEqual(BUDGET);
  });
  it('el bloque del gráfico no supera 1,10 × la base', async () => {
    const b = bytes(chartOf(before()));
    const a = bytes(chartOf(await after()));
    expect(b).toBeGreaterThan(0);
    expect(a / b).toBeLessThanOrEqual(BUDGET);
  });
});

describe('puntos y alternativa textual iguales que antes (AC-CHART-6-1)', () => {
  it('dibuja los mismos puntos, con los mismos nombres accesibles, y la misma tabla', async () => {
    const old = chartOf(before());
    const now = chartOf(await after());
    expect(points(old).length).toBeGreaterThan(0);
    expect(points(now)).toEqual(points(old));
    expect(names(now)).toEqual(names(old));
    expect(table(now)).toBe(table(old));
    expect(table(old)).toContain('<caption>');
  });
});
