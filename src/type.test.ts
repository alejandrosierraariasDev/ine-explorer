import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chartData } from './chart.js';
import { renderChart } from './chart.render.js';
import { FICHA_STYLE, FONT_FILES, GRID_STYLE, PAGE_STYLE, TYPE_STYLE, renderPage, renderSources } from './render.js';

/** Tipografía de la portada (REQ-DIS-4 a REQ-DIS-8): familias autoalojadas, titular, escala modular y cifras tabulares. */
const source = { series: 'ipc', operation: 'O', table: 'T', url: 'https://www.ine.es/t', filters: [], period: { label: 'octubre 2026', iso: '2026-10' } };
const chart = renderChart(chartData(new Map([[2020, 100], [2021, 103]]), new Map([[2020, 1000], [2021, 1020]]))!, renderSources([source]));
const page = renderPage('frase', chart, '', { text: '+1,9 %', trend: 'gain' });
const sheets = [...page.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => String(m[1]));
const css = sheets.join('');
const faces = css.match(/@font-face\{[^}]*\}/g) ?? [];
const rule = (selector: string, sheet: string): string => new RegExp(`(?:^|\\})${selector}\\{([^}]*)\\}`).exec(sheet)?.[1] ?? '';
const rem = (token: string): number => Number(new RegExp(`${token}:(?:clamp\\()?([\\d.]+)rem`).exec(css)?.[1]);

describe('hoja de tipografía', () => {
  it('es exacta: dos @font-face, los tokens de familia y de titular, y la regla del titular', () => {
    expect(TYPE_STYLE).toBe(
      '<style>@font-face{font-family:Fraunces;src:url(fonts/fraunces.woff2) format("woff2");font-weight:100 900;font-display:swap}' +
        '@font-face{font-family:Geist;src:url(fonts/geist.woff2) format("woff2");font-weight:100 900;font-display:swap}' +
        ':root{--font-sans:Geist,system-ui,sans-serif;--font-serif:Fraunces,serif;--font-size-title-min:2.5rem;--font-size-title-fluid:2rem + 2.5vw;--font-size-title-max:3rem}' +
        'h1{font-family:var(--font-serif);font-size:clamp(var(--font-size-title-min),var(--font-size-title-fluid),var(--font-size-title-max));font-weight:300;letter-spacing:-0.03em}' +
        ':root{--font-size-hero:clamp(3.5rem,2rem + 6vw,4.5rem)}' +
        '.site-header{margin-bottom:var(--space-0)}.headline{padding-block:var(--space-2)}' +
        'main .phrase{padding-block:var(--space-2);margin-block:var(--space-2)}' +
        '.phrase .key-figure{font-size:var(--font-size-hero);font-weight:400;line-height:1;letter-spacing:-0.02em;margin-bottom:var(--space-2)}' +
        '.phrase .key-figure>span{display:block}.hero-chart{flex:100%;min-width:0}</style>',
    );
  });
  it('va una sola vez en la cabecera, antes del título y de las demás hojas, con y sin gráfico', () => {
    for (const html of [page, renderPage('x')]) {
      expect(html.split(TYPE_STYLE)).toHaveLength(2);
      expect(html).toContain(`.svg">${TYPE_STYLE}<title>IPC frente a salarios</title>${GRID_STYLE}${PAGE_STYLE}${FICHA_STYLE}</head>`);
    }
  });
});

describe('fuentes autoalojadas (REQ-DIS-5 y REQ-DIS-6)', () => {
  it('solo se declaran Fraunces y Geist, cada una con font-display: swap y su fichero del propio sitio', () => {
    expect(faces).toHaveLength(2);
    expect(faces.map((f) => /font-family:([^;}]*)/.exec(f)?.[1])).toEqual(['Fraunces', 'Geist']);
    expect(Object.keys(FONT_FILES)).toEqual(['Fraunces', 'Geist']);
    for (const face of faces) {
      const family = String(/font-family:([^;}]*)/.exec(face)?.[1]) as keyof typeof FONT_FILES;
      expect(face).toContain('font-display:swap');
      expect(face).toContain(`src:url(fonts/${FONT_FILES[family]}) format("woff2")`);
    }
  });
  it('ninguna hoja carga nada de otro sitio: las url() son rutas relativas a la portada', () => {
    const urls = [...css.matchAll(/url\(([^)]*)\)/g)].map((m) => String(m[1]));
    expect(urls).toEqual(['fonts/fraunces.woff2', 'fonts/geist.woff2']);
    expect(css).not.toContain('@import');
    expect(page).not.toMatch(/<link[^>]*stylesheet/);
  });
  it('cada fichero declarado existe en public/fonts, con la licencia OFL de su familia al lado', () => {
    for (const [family, file] of Object.entries(FONT_FILES)) {
      expect(file).toMatch(/^[a-z]+\.woff2$/);
      expect(existsSync(new URL(`../public/fonts/${file}`, import.meta.url))).toBe(true);
      expect(existsSync(new URL(`../public/fonts/OFL-${family}.txt`, import.meta.url))).toBe(true);
    }
  });
  it('toda familia sale de un token, y detrás de Geist y de Fraunces solo hay familias genéricas', () => {
    const families = [...css.matchAll(/[{;]font-family:([^;}]*)/g)].map((m) => String(m[1]));
    expect(families.filter((f) => !['Fraunces', 'Geist'].includes(f))).toEqual(['var(--font-serif)', 'var(--font-sans)']);
    expect(TYPE_STYLE).toContain(':root{--font-sans:Geist,system-ui,sans-serif;--font-serif:Fraunces,serif;');
    expect(rule('body', PAGE_STYLE.replace('<style>', '').replace(/:root\{[^}]*\}/, ''))).toContain('font-family:var(--font-sans)');
    expect(css).not.toMatch(/Roboto|Segoe|-apple-system|Arial|Helvetica|Georgia|Times/);
  });
});

describe('titular (REQ-DIS-4)', () => {
  const h1 = rule('h1', TYPE_STYLE.replace('<style>', ''));
  it('usa Fraunces fina, con el tamaño en clamp() a partir de tokens y la interletra cerrada', () => {
    expect(h1).toContain('font-family:var(--font-serif)');
    expect(h1).toMatch(/font-size:clamp\(var\(--[a-z-]+\),var\(--[a-z-]+\),var\(--[a-z-]+\)\)/);
    const weight = Number(/font-weight:(\d+)/.exec(h1)?.[1]);
    const tracking = Number(/letter-spacing:(-[\d.]+)em/.exec(h1)?.[1]);
    expect(weight).toBeGreaterThanOrEqual(300);
    expect(weight).toBeLessThanOrEqual(400);
    expect(tracking).toBeGreaterThanOrEqual(-0.04);
    expect(tracking).toBeLessThanOrEqual(-0.02);
  });
  it('es la única regla que da tamaño al titular, y crece de 2,5 a 3 rem', () => {
    expect(css.match(/h1\{[^}]*font-size:/g)).toHaveLength(1);
    expect(rule('h1', PAGE_STYLE)).toBe('line-height:1.1;overflow-wrap:anywhere');
    expect(rem('--font-size-title-min')).toBe(2.5);
    expect(rem('--font-size-title-max')).toBe(3);
    expect(css).toContain('--font-size-title-fluid:2rem + 2.5vw;');
  });
});

describe('escala modular del cuerpo (REQ-DIS-8)', () => {
  const steps = [rem('--font-size-chart'), rem('--font-size-base'), rem('--font-size-figure')];
  it('tiene tres tamaños, y cada uno es 1,25 × el anterior', () => {
    expect(steps).toEqual([0.8, 1, 1.25]);
    expect(Number(steps[1]) / Number(steps[0])).toBeCloseTo(1.25, 10);
    expect(Number(steps[2]) / Number(steps[1])).toBeCloseTo(1.25, 10);
  });
  it('fuera del titular, todo font-size de la portada es uno de esos tres tokens', () => {
    const sizes = [...css.matchAll(/[{;]font-size:([^;}]*)/g)].map((m) => String(m[1])).filter((v) => !v.startsWith('clamp('));
    expect(sizes.length).toBeGreaterThanOrEqual(5);
    expect([...new Set(sizes)].sort((a, b) => a.localeCompare(b))).toEqual(['var(--font-size-base)', 'var(--font-size-chart)', 'var(--font-size-figure)', 'var(--font-size-hero)']);
  });
});

/**
 * El texto del gráfico va en unidades del viewBox y el SVG lo amplía o reduce con la tarjeta: lo que se ve mide
 * (tamaño declarado) × (ancho del SVG / ancho del viewBox). Aquí se calcula ese tamaño pintado con la fórmula del
 * token, igual que la resuelve el navegador (tests/e2e/typography.spec.ts lo mide de verdad).
 */
describe('texto del gráfico a tamaño real (REQ-DIS-8)', () => {
  const ROOT_PX = 16;
  const token = /--font-size-chart:([^;]*);/.exec(css)?.[1] ?? '';
  const parts = /^clamp\(([\d.]+)rem,([\d.]+)rem\/tan\(atan2\(100cqw,var\(--chart-max\)\)\),([\d.]+)rem\)$/.exec(token) ?? [];
  const [min, step, max] = parts.slice(1).map((v) => Number(v) * ROOT_PX);
  const chartMax = Number(/--chart-max:(\d+)px;/.exec(css)?.[1]);
  const viewBox = Number(/viewBox="-?\d+ 0 (\d+) \d+"/.exec(chart)?.[1]);
  /** Ancho interior de la tarjeta del gráfico: la ventana menos los márgenes de la página, el borde y el relleno de la tarjeta. */
  const card = (viewport: number): number => viewport - (viewport <= 640 ? 50 : 66);
  /** Tamaño en unidades del viewBox que resuelve el token cuando la tarjeta mide `width` px. */
  const declared = (width: number): number => Math.min(Math.max(Number(min), Number(step) / Math.tan(Math.atan2(width, chartMax))), Number(max));
  /** Tamaño en px de pantalla: el SVG ocupa la tarjeta hasta --chart-max y escala sus unidades en esa proporción. */
  const painted = (width: number): number => (declared(width) * Math.min(width, chartMax)) / viewBox;

  it('el token divide el tamaño pequeño de la escala por la proporción entre la tarjeta y el ancho del gráfico', () => {
    expect(token).toBe('clamp(.8rem,.8rem/tan(atan2(100cqw,var(--chart-max))),2.1rem)');
    expect([min, step, max]).toEqual([12.8, 12.8, 33.6]);
  });
  it('la tarjeta es el contenedor que mide 100cqw, y el SVG no pasa del ancho de su viewBox: desde ahí 1 unidad = 1 px', () => {
    expect(chartMax).toBe(800);
    expect(viewBox).toBe(chartMax);
    expect(rule('figure\\.chart-card', PAGE_STYLE)).toMatch(/^container-type:inline-size;/);
    expect(rule('svg\\.chart', PAGE_STYLE)).toBe('display:block;width:100%;max-width:var(--chart-max);margin-inline:auto;height:auto;overflow:visible;font-size:var(--font-size-chart)');
  });
  it.each([360, 375, 414, 640, 641, 768, 866, 1024, 1280, 1920])('a %i px de ventana el texto del gráfico se pinta a 12,8 px, el tamaño pequeño de la escala', (viewport) => {
    expect(painted(card(viewport))).toBeCloseTo(12.8, 10);
  });
  it('desde 866 px de ventana el tamaño declarado ya es el pintado (el que lee getComputedStyle): 12,8 px', () => {
    expect(card(866)).toBe(chartMax);
    expect(declared(card(866))).toBeCloseTo(12.8, 10);
    for (const viewport of [867, 1024, 1280, 1920]) expect(declared(card(viewport))).toBeCloseTo(12.8, 12);
    expect(declared(card(768))).toBeGreaterThan(12.8);
  });
  it('por debajo de 355 px de ventana el tamaño declarado se queda en el tope, para que el texto no se salga del gráfico', () => {
    expect(declared(card(320))).toBeCloseTo(33.6, 12);
    expect(painted(card(320))).toBeLessThan(12.8);
    expect(painted(card(320))).toBeGreaterThan(11);
  });
});

describe('cifras tabulares (REQ-DIS-7)', () => {
  it('se declaran en body, de donde las heredan la cifra clave, las fichas, la tabla y el gráfico', () => {
    expect(rule('body', PAGE_STYLE.replace('<style>', '').replace(/:root\{[^}]*\}/, ''))).toMatch(/;font-variant-numeric:tabular-nums$/);
    expect(css).not.toMatch(/font-variant-numeric:(?!tabular-nums)/);
    expect(page).toContain('<time data-testid="ficha-cifra" datetime="2026-10" data-period="2026-10">octubre 2026</time>');
  });
});
