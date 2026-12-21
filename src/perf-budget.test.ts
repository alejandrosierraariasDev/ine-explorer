import { describe, expect, it } from 'vitest';
import { after, before, BUDGET, chartOf } from '../tests/baseline.js';
import { SERIE_DOC_LINK } from './chart.render.js';
import { FAVICON_PATH, FICHA_STYLE, FOOTER, GRID_STYLE, PAGE_STYLE, TYPE_STYLE } from './render.js';

/**
 * Presupuesto de bytes de AC-CHART-8-3. La base B no es un número escrito a mano: se mide en cada ejecución de
 * la portada de antes del cambio (tests/fixtures/baseline/portada-antes.html), y la de después se genera aquí
 * con los mismos datos grabados y la misma fecha. El tamaño transferido por HTTP se mide en
 * tests/integration/perf.int.test.ts y, con el tiempo de pintado en el navegador, en tests/e2e/performance.spec.ts.
 */
const bytes = (s: string): number => Buffer.byteLength(s, 'utf8');
const points = (html: string): string[] => (html.match(/data-(?:anio|year)="\d+" data-(?:valor|value)="[^"]*"/g) ?? []).map((p) => p.replace('anio', 'year').replace('valor', 'value'));
const names = (html: string): string[] => html.match(/aria-label="[^"]*"/g) ?? [];
const table = (html: string): string => (/<table[\s\S]*<\/table>/.exec(html)?.[0] ?? '').replace(' data-testid="tabla-datos"', '');
const fichas = (html: string): string => /<section class="sources"[\s\S]*?<\/section>/.exec(html)?.[0] ?? '';
/** Lo que añadió a la portada la historia del icono, que no toca el gráfico: está igual en la base y en la de ahora. */
const ICON = `<meta name="theme-color" content="#121416"><link rel="icon" type="image/svg+xml" href="${FAVICON_PATH}">`;
const ICON_OLD = ICON.replace('#121416', '#0b1020');
const DESCRIPTION = '<meta name="description" content="IPC y salarios">';
const FOCUS = ':focus-visible{outline:3px solid var(--color-accent);outline-offset:2px}';
/**
 * Bytes de la cabecera de la base (hasta </head>) antes de añadirle la hoja de tipografía: pasos 1 a 3 de
 * tests/baseline.ts. Se mide la cabecera y no el documento entero porque Stryker, al copiar el repositorio a su
 * carpeta de trabajo, añade un comentario dentro de los <script> de los ficheros HTML, y el del gráfico está en el cuerpo.
 */
const BASE_HEAD_BEFORE_TYPE = 4780;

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
    const sinMarcas = (h: string): string => fichas(h).replace(/ data-testid="(ficha-(ipc|salarios|cifra)|fichas-fuentes|pie|pie-contenido|tabla-datos)"/g, '');
    expect(sinMarcas(old)).toBe(sinMarcas(now));
    expect(old.split(FICHA_STYLE)).toHaveLength(2);
    expect(now.split(FICHA_STYLE)).toHaveLength(2);
    expect(old.endsWith(`</main>${FOOTER}</body>\n</html>`)).toBe(true);
    expect(now.endsWith(`</main>${FOOTER}</body>\n</html>`)).toBe(true);
  });
  it('lleva el mismo icono, el mismo theme-color y el mismo anillo de foco global que la portada de ahora, una vez cada uno', async () => {
    const old = before().toString('utf8');
    const now = (await after()).toString('utf8');
    for (const part of [ICON_OLD, DESCRIPTION, FOCUS]) expect(old.split(part)).toHaveLength(2);
    for (const part of [ICON, DESCRIPTION, FOCUS]) expect(now.split(part)).toHaveLength(2);
    expect(old.indexOf(ICON_OLD)).toBe(now.indexOf(ICON));
    expect(PAGE_STYLE.split(FOCUS)).toHaveLength(2);
  });
  it('lleva la misma hoja de tipografía que la portada de ahora, una vez: las fuentes no cuentan contra el presupuesto', async () => {
    const old = before().toString('utf8');
    const now = (await after()).toString('utf8');
    expect(old.split(TYPE_STYLE)).toHaveLength(2);
    expect(now.split(TYPE_STYLE)).toHaveLength(2);
    // En la base va la última de la cabecera, detrás de la hoja antigua, para pisar su familia y su titular.
    expect(old).toContain(`${FICHA_STYLE}${TYPE_STYLE}</head>`);
    expect(old.match(/@font-face/g)).toEqual(now.match(/@font-face/g));
    // Sin ese bloque, la cabecera de la base mide lo mismo que antes de esta historia: no se le ha añadido nada más.
    const head = old.slice(0, old.indexOf('</head>'));
    expect(Buffer.byteLength(head.replace(TYPE_STYLE, ''), 'utf8')).toBe(BASE_HEAD_BEFORE_TYPE + bytes(DESCRIPTION));
    expect(Buffer.byteLength(head, 'utf8')).toBe(BASE_HEAD_BEFORE_TYPE + bytes(DESCRIPTION) + Buffer.byteLength(TYPE_STYLE, 'utf8'));
  });
  it('no lleva la hoja de la rejilla: esa sí cuenta contra el presupuesto', async () => {
    expect(before().toString('utf8')).not.toContain(GRID_STYLE);
    expect((await after()).toString('utf8').split(GRID_STYLE)).toHaveLength(2);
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

describe('enlace a «serie» (FACT-54)', () => {
  it('aparece exactamente una vez en la base y una en la portada de ahora', async () => {
    const count = (html: string): number => html.split(SERIE_DOC_LINK).length - 1;
    expect(count(before().toString('utf8'))).toBe(1);
    expect(count((await after()).toString('utf8'))).toBe(1);
  });
});
