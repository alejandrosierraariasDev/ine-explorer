import { describe, expect, it } from 'vitest';
import { escapeHtml, EXPLORADOR_LINK, FICHA_STYLE, FOOTER, PAGE_STYLE, SOURCE_NOTE, TYPE_STYLE, renderPage, renderSources, renderStaleNotice } from './render.js';
import { chartData } from './chart.js';
import { renderChart } from './chart.render.js';

it('escapes', () => {
  expect(escapeHtml('<a href="x">&</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
});
it('renders headline and phrase', () => {
  const html = renderPage('frase');
  expect(html).toContain('<h1>IPC frente a salarios</h1>');
  expect(html).toContain('<p data-testid="descripcion">frase</p>');
  expect(html).toContain('<h1>IPC frente a salarios</h1></section><section class="phrase">');
  expect(html).toContain('<section class="headline"><h1>');
  expect(html).toContain('<section class="phrase"><p data-testid="descripcion">frase</p></section>');
  expect(html).toContain('h1{font-family:var(--font-serif);font-size:clamp(var(--font-size-title-min),var(--font-size-title-fluid),var(--font-size-title-max))');
});
it('puts the source only in the footer, not in the chart section', () => {
  expect(FOOTER).toBe(`<footer data-testid="pie">${SOURCE_NOTE}</footer>`);
  const html = renderPage('frase', '<svg></svg>');
  expect(html).toContain(`<section class="chart-section" id="grafico" data-testid="seccion-grafico"><svg></svg></section>${EXPLORADOR_LINK}</main>`);
  expect(html).toContain(`</main>${FOOTER}</body>`);
  expect(html.match(/<footer /g)).toHaveLength(1);
});
it('keeps the footer when there is no chart', () => {
  const html = renderPage('frase', '');
  expect(html).toContain(`<section class="phrase"><p data-testid="descripcion">frase</p></section>${EXPLORADOR_LINK}</main>${FOOTER}</body>`);
  expect(html).not.toContain('chart-section');
});
it('source note is exact', () => {
  expect(SOURCE_NOTE).toBe(
    '<p class="chart-source" data-testid="pie-contenido">Fuente: <a href="https://www.ine.es/">Instituto Nacional de Estadística (INE)</a>. <a href="https://www.ine.es/dyngs/INEbase/listaoperaciones.htm">Operaciones estadísticas del INE</a></p>',
  );
});

it('renders source blocks with link, period and filters, escaping text', () => {
  const html = renderSources([
    { series: 'ipc', operation: 'Op <x>', table: 'Tabla', url: 'https://www.ine.es/jaxiT3/Tabla.htm?t=1', filters: [{ group: 'G', value: 'V' }], period: { label: 'octubre 2025', iso: '2025-10' } },
    { series: 'otra', operation: 'O', table: 'T2', url: 'javascript:alert(1)', filters: [] },
  ]);
  expect(html).toContain('<a href="https://www.ine.es/jaxiT3/Tabla.htm?t=1">Tabla</a>');
  expect(html).toContain('Op &lt;x&gt;');
  expect(html).toContain('<li class="filter">G: V</li>');
  expect(html).toContain('<div class="pair period"><dt>Último dato</dt><dd><time data-testid="ficha-cifra" datetime="2025-10" data-period="2025-10">octubre 2025</time></dd></div>');
  expect(html).toContain('<div class="pair operation"><dt>Operación</dt><dd>Op &lt;x&gt;</dd></div>');
  expect(html).toContain('<h2>IPC</h2>');
  expect(html).toContain('<h2>otra</h2>');
  expect(html).toContain('<dt>Tabla</dt><dd>T2</dd>');
  expect(html).not.toContain('javascript');
  expect(html.match(/class="pair period"/g)).toHaveLength(1);
  expect(renderSources([])).toBe('');
});

const HTTP = ['http', 'ine.es/t'].join('://');
it('renders exact html for sources without period and with several filters', () => {
  const src = { series: 'salarios', operation: 'O', table: 'T', url: HTTP, filters: [{ group: 'A', value: '1' }, { group: 'B', value: '2' }] };
  const html = renderSources([src, { ...src, series: 'ipc' }]);
  expect(html).toContain('<h2>Salarios</h2>');
  expect(html).toContain(`<a href="${HTTP}">T</a></dd></div><div class="pair filters"><dt>Filtros</dt><dd><ul class="filters" aria-label="Filtros aplicados"><li class="filter">A: 1</li><li class="filter">B: 2</li></ul></dd></div></dl></article><article`);
  expect(renderSources([{ ...src, url: 'file:///t' }])).toContain('<dt>Tabla</dt><dd>T</dd>');
  expect(renderSources([{ ...src, url: 'no es url' }])).toContain('<dt>Tabla</dt><dd>T</dd>');
});
it('renders each card as an exact data sheet with four label–value pairs', () => {
  const src = { series: 'ipc', operation: 'IPC', table: 'T', url: HTTP, filters: [{ group: 'G', value: 'V' }], period: { label: 'mayo 2026', iso: '2026-05' } };
  expect(renderSources([src])).toBe(
    '<section class="sources" id="fuentes" data-testid="fichas-fuentes" aria-label="Fuente de los datos"><article class="source" data-testid="ficha-ipc" data-series="ipc"><h2>IPC</h2><dl class="pairs">' +
      '<div class="pair operation"><dt>Operación</dt><dd>IPC</dd></div>' +
      `<div class="pair table"><dt>Tabla</dt><dd><a href="${HTTP}">T</a></dd></div>` +
      '<div class="pair period"><dt>Último dato</dt><dd><time data-testid="ficha-cifra" datetime="2026-05" data-period="2026-05">mayo 2026</time></dd></div>' +
      '<div class="pair filters"><dt>Filtros</dt><dd><ul class="filters" aria-label="Filtros aplicados"><li class="filter">G: V</li></ul></dd></div>' +
      '</dl></article></section>',
  );
});
it('includes responsive rules for narrow viewports', () => {
  const html = renderPage('frase');
  expect(html).toContain('@media (max-width:640px)');
  expect(html).toContain('}body,.brand,h1,.phrase p,figure{margin:var(--space-0)}figure.chart-card{');
  expect(html).toContain('--space-0:0;');
  expect(html).toContain('--color-focus-chart:#F0EEE9;--color-axis:#A8A6A1;--color-grid:#24282C;');
  expect(html).toContain('svg.chart{display:block;width:100%;max-width:var(--chart-max);margin-inline:auto;height:auto;overflow:visible;font-size:var(--font-size-chart)}body,');
  expect(html).toContain(';--font-size-chart:clamp(.8rem,.8rem/tan(atan2(100cqw,var(--chart-max))),2.1rem);--chart-max:800px;');
  expect(html).not.toContain('svg.chart text{');
  expect(html).toContain('@media (max-width:640px){figure.chart-card{padding:var(--space-2)}.point{transform-box:fill-box;transform-origin:center;scale:1.6}}</style>');
  const rules = (html.match(/(svg\.chart|figure)[^{}]*\{[^}]*\}/g) ?? []).join('');
  expect(rules).toContain('figure.chart-card{container-type:inline-size;text-align:center;background:var(--superficie)');
  expect(rules).not.toMatch(/(margin|padding|gap)[a-z-]*:\s*\d/);
  expect(rules).not.toMatch(/font-size:\d/);
  expect(rules).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(|hsl\(/i);
  expect(html).toContain('overflow-wrap:anywhere');
  expect(html).toContain('table{min-width:var(--table-min-width);font-size:var(--font-size-base)');
  expect(html).toContain(';--table-min-width:24rem;');
  expect(html).not.toContain('table{max-width:100%');
});

it('places the stale notice between headline and phrase, escaped', () => {
  const html = renderPage('frase', '', renderStaleNotice('<b>'));
  expect(html).toContain('</section><p class="notice notice-stale" role="status" data-testid="aviso-datos">Aviso: los datos están desactualizados (datos antiguos). El último dato publicado es de &lt;b&gt;.</p><section class="phrase">');
  expect(renderStaleNotice()).toBe('<p class="notice notice-stale" role="status" data-testid="aviso-datos">Aviso: los datos están desactualizados (datos antiguos).</p>');
  expect(renderPage('frase')).not.toContain('notice-stale');
});

describe('PAGE_STYLE design tokens', () => {
  const outside = PAGE_STYLE.replace(/<\/?style>/g, '').replace(/:root\{[^}]*\}/, '');
  it('define tokens en :root y ningún literal de color fuera', () => {
    expect(PAGE_STYLE).toMatch(/:root\{[^}]*--color-accent:/);
    expect(TYPE_STYLE).toMatch(/h1\{[^}]*font-size:clamp\(/);
    expect(PAGE_STYLE).toContain('--font-size-base:1rem');
    expect(outside).not.toMatch(/#[0-9a-fA-F]{3,8}|rgba?\(|hsla?\(/);
  });
  it('usa Geist con la pila del sistema detrás, body sin margen, listas sin viñetas y tabla colapsada', () => {
    expect(TYPE_STYLE).toContain('--font-sans:Geist,system-ui,sans-serif;');
    expect(outside).toContain('font-family:var(--font-sans);font-size:var(--font-size-base);font-variant-numeric:tabular-nums}');
    expect(outside).toContain('body{padding:var(--space-4);background:var(--color-bg)');
    expect(outside).toContain('body,.brand,h1,.phrase p,figure{margin:var(--space-0)}');
    expect(outside).toContain('ul,ol{list-style:none;padding-left:var(--space-0)}');
    expect(outside).toContain('border-collapse:collapse');
  });
  it('los espacios son múltiplos de 4px', () => {
    const vals = [...PAGE_STYLE.matchAll(/--space-\d+:(\d+)px/g)].map((m) => Number(m[1]));
    expect(vals.length).toBeGreaterThan(0);
    expect(vals.every((v) => v % 4 === 0)).toBe(true);
  });
});

const COLOR_LITERALS = [
  /#[0-9a-fA-F]{3,8}\b/g,
  /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(/g,
  /[:\s](?:white|black|red|blue|gray|grey|green|yellow|orange|purple|navy|silver)\s*[;}!]/g,
];
function colorLiteralsOutsideRoot(html: string): string[] {
  const blocks = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1] ?? '');
  return blocks
    .map((css) => css.replace(/:root\{[^}]*\}/g, ''))
    .flatMap((css) => COLOR_LITERALS.flatMap((re) => [...css.matchAll(re)].map((m) => m[0])));
}

describe('literales de color en todos los bloques <style> de la portada', () => {
  const ipc = new Map([[2020, 100], [2021, 103]]);
  const sal = new Map([[2020, 1000], [2021, 1020]]);
  const html = renderPage('frase', renderChart(chartData(ipc, sal)!));
  it('hay más de un bloque de estilos y ninguno tiene literales fuera de :root', () => {
    expect(html.match(/<style>/g)?.length).toBeGreaterThan(1);
    expect(colorLiteralsOutsideRoot(html)).toEqual([]);
  });
  it('detecta un literal rgba fuera de :root', () => {
    expect(colorLiteralsOutsideRoot('<style>:root{--x:#fff}p{color: rgba(0,0,0,.5)}</style>')).toHaveLength(1);
    expect(colorLiteralsOutsideRoot('<style>p{color:red}</style>')).toHaveLength(1);
    expect(colorLiteralsOutsideRoot('<style>:root{--x:#fff}</style>')).toEqual([]);
  });
});

describe('cabecera (FACT-18)', () => {
  it('incluye un header con ine-explorer antes de main', () => {
    const html = renderPage('frase');
    const h = html.indexOf('<header');
    expect(h).toBeGreaterThan(-1);
    expect(h).toBeLessThan(html.indexOf('<main'));
    expect(html).toContain('<p class="brand" data-testid="marca">ine-explorer</p>');
  });
});

describe('key figure', () => {
  it('renders a gain figure before the phrase inside the card', () => {
    const html = renderPage('frase', '', '', { text: '+1,9 %', trend: 'gain' });
    expect(html).toContain('<section class="phrase"><p class="key-figure key-figure--gain" data-testid="dato-clave">+1,9 %</p><p data-testid="descripcion">frase</p></section>');
  });
  it('renders a loss figure and escapes its text', () => {
    const html = renderPage('frase', '', '', { text: '\u22121,9 <b>', trend: 'loss' });
    expect(html).toContain('<section class="phrase"><p class="key-figure key-figure--loss" data-testid="dato-clave">\u22121,9 &lt;b&gt;</p><p data-testid="descripcion">frase</p></section>');
  });
  it('omits the figure when absent', () => {
    expect(renderPage('frase')).not.toContain('class="key-figure');
  });
  it('styles the card and figure with tokens only', () => {
    expect(PAGE_STYLE).toContain('--font-size-figure:1.25rem;--border-width:1px}');
    expect(PAGE_STYLE).toContain('.phrase{background:var(--color-surface);color:var(--color-text);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);padding:var(--space-4);margin-block:var(--space-4)}');
    expect(PAGE_STYLE).toContain('.key-figure{font-size:var(--font-size-figure);font-weight:700;line-height:1.1;font-variant-numeric:tabular-nums}');
    expect(PAGE_STYLE).toContain('.key-figure--gain{color:var(--color-gain)}.key-figure--loss{color:var(--color-loss)}');
    expect(PAGE_STYLE).toContain('margin-block:var(--space-4)}.phrase>p:last-child');
    expect(PAGE_STYLE).toContain(',.phrase p,figure{margin:var(--space-0)}');
  });
});

describe('foco visible global', () => {
  it('aplica el anillo con el token de acento', () => {
    expect(PAGE_STYLE).toContain(':focus-visible{outline:3px solid var(--color-accent);outline-offset:2px}');
  });
});

describe('tarjeta del gráfico', () => {
  const fuera = PAGE_STYLE.replace(/<\/?style>/g, '').replace(/:root\{[^}]*\}/, '');
  it('usa el token de superficie, transparente en :root (la tarjeta del gráfico se apoya en el fondo y su borde fino), y no tiene colores literales fuera de :root', () => {
    expect(PAGE_STYLE).toContain('figure.chart-card{container-type:inline-size;text-align:center;background:var(--superficie);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);padding:var(--space-4)}');
    expect(PAGE_STYLE).toMatch(/:root\{[^}]*--superficie:transparent;/);
    expect(PAGE_STYLE).toMatch(/:root\{[^}]*--color-surface:#1B1E21;/);
    expect(PAGE_STYLE).toMatch(/:root\{[^}]*--color-bg:#121416;/);
    expect(fuera).not.toMatch(/#[0-9a-f]{3,8}\b|\b(rgba?|hsla?)\(/i);
  });
  it('toma de tokens todo padding, margin, gap y font-size de la página', () => {
    const decls = [...fuera.matchAll(/[{;]((?:padding|margin|gap|row-gap|column-gap|font-size)[a-z-]*):([^;}]*)/g)];
    expect(decls.length).toBeGreaterThanOrEqual(15);
    // Toda medida sale de un token; la única palabra clave admitida es el margen automático que centra el gráfico.
    const centred = decls.filter((d) => d[2] === 'auto').map((d) => d[0]);
    expect(centred).toEqual([';margin-inline:auto']);
    expect(decls.filter((d) => d[2] !== 'auto' && !/^var\(--[a-z0-9-]+\)$/.test(String(d[2]))).map((d) => d[0])).toEqual([]);
  });
  it('da a cada token de color de :root su valor literal, sin otro token dentro', () => {
    const root = /:root\{([^}]*)\}/.exec(PAGE_STYLE)?.[1] ?? '';
    const colours = root.split(';').filter((d) => /^--color-/.test(d));
    expect(colours.length).toBeGreaterThanOrEqual(17);
    expect(colours.filter((d) => !/^--[a-z-]+:(#[0-9a-f]{6}|#ffffff1a)$/i.test(d))).toEqual([]);
    expect(root).toContain('--color-focus-chart:#F0EEE9;--color-axis:#A8A6A1;');
    expect(root).toContain('--color-text:#F0EEE9;--color-text-muted:#A8A6A1;');
  });
  it('solo usa tokens definidos en :root, aquí o en la hoja de tipografía', () => {
    const root = [PAGE_STYLE, TYPE_STYLE].map((sheet) => /:root\{([^}]*)\}/.exec(sheet)?.[1] ?? '').join(';');
    const defined = new Set(root.split(';').map((d) => d.slice(0, d.indexOf(':'))));
    expect(defined.has('--font-sans')).toBe(true);
    expect(defined.has('--superficie')).toBe(true);
    const used = [...PAGE_STYLE.matchAll(/var\((--[a-z0-9-]+)\)/g)].map((m) => String(m[1]));
    expect(used.length).toBeGreaterThan(30);
    expect(used.filter((u) => !defined.has(u))).toEqual([]);
  });
});

describe('table card styling', () => {
  const css = renderPage('f');
  it('uses surface card, tokens for separators and right-aligned tabular numbers', () => {
    expect(css).toContain('.table-card{background:var(--color-surface);border:var(--border-width) solid var(--color-border)');
    expect(css).toContain('overflow-x:auto');
    expect(css).toContain('overflow-x:auto;max-width:100%;flex:100%}');
    expect(css).toContain('th,td{border-bottom:var(--border-width) solid var(--color-border)');
    expect(css).toContain('thead th{background:var(--color-table-head);font-weight:700');
    expect(css).toContain('padding-inline:var(--space-3);text-align:right;font-variant-numeric:tabular-nums}th:first-child{width:1%;white-space:nowrap}');
    expect(css).not.toContain('text-align:left}thead');
    expect(css).toContain('caption{caption-side:top;text-align:left;color:var(--color-text-muted);padding-block:var(--space-2);padding-inline:var(--space-3);font-weight:700}');
  });
});

describe('orden de encabezados', () => {
  it('no se salta niveles en la portada con gráfico y fuentes', () => {
    const ipc = new Map([[2020, 100], [2021, 103]]);
    const sal = new Map([[2020, 1000], [2021, 1020]]);
    const src = { series: 'ipc', operation: 'O', table: 'T', url: 'https://www.ine.es/t', filters: [] };
    const html = renderPage('x', renderChart(chartData(ipc, sal)!, renderSources([src, { ...src, series: 'salarios' }])));
    const levels = [...html.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));
    expect(levels).toEqual([1, 2, 2]);
    levels.forEach((l, i) => expect(l - (levels[i - 1] ?? 0)).toBeLessThanOrEqual(1));
    expect(html).not.toContain('<h3');
    expect(html).toContain('.source{background:var(--color-surface)');
    expect(html).toContain('a{color:var(--color-accent);text-decoration:underline');
    expect(html).toContain('.source h2{font-size:var(--font-size-base);margin-block:var(--space-2);color:var(--color-text)}');
  });
});

describe('fichas y pie: hoja propia, con foco y tamaños desde tokens', () => {
  const root = /^<style>:root\{([^}]*)\}/.exec(FICHA_STYLE)?.[1] ?? '';
  const rules = FICHA_STYLE.replace(/<\/?style>/g, '').replace(/:root\{[^}]*\}/, '');
  it('la hoja de las fichas es exacta', () => {
    expect(FICHA_STYLE).toBe(
      '<style>:root{--focus-ring-width:3px;--focus-ring-offset:2px;--ficha-label-width:12ch}' +
        '.source{background:var(--color-surface);color:var(--color-text);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);padding:var(--space-4);margin-block:var(--space-4)}' +
        '.pairs{margin:0}.pair{display:grid;gap:var(--space-1);padding-block:var(--space-2);border-bottom:var(--border-width) solid var(--color-border)}.pair:last-child{border-bottom:0}' +
        '.pair dt{color:var(--color-text-muted);font-weight:700}.pair dd{margin:0}' +
        '.source a:focus-visible,footer a:focus-visible{outline-width:var(--focus-ring-width);outline-style:solid;outline-color:var(--color-accent);outline-offset:var(--focus-ring-offset)}' +
        'footer{margin-top:var(--space-6);padding-block:var(--space-4);border-top:var(--border-width) solid var(--color-border);color:var(--color-text-muted);background:var(--color-bg)}' +
        '@media (min-width:641px){.pair{grid-template-columns:var(--ficha-label-width) 1fr;gap:var(--space-4)}}</style>',
    );
  });
  it('va en la cabecera, detrás de la hoja general, con y sin gráfico', () => {
    expect(renderPage('x')).toContain(`${PAGE_STYLE}${FICHA_STYLE}</head>`);
    expect(renderPage('x', '<svg></svg>')).toContain(`${PAGE_STYLE}${FICHA_STYLE}</head>`);
    expect(PAGE_STYLE).not.toContain('.pair');
  });
  it('declara en :root los tokens del anillo de foco y del ancho de etiqueta', () => {
    expect(root).toBe('--focus-ring-width:3px;--focus-ring-offset:2px;--ficha-label-width:12ch');
  });
  it('todo token que usa está declarado en :root, aquí o en la hoja general', () => {
    const roots = [PAGE_STYLE, FICHA_STYLE].map((sheet) => sheet.slice(sheet.indexOf(':root{'), sheet.indexOf('}'))).join(';');
    const used = [...rules.matchAll(/var\((--[a-z0-9-]+)\)/g)].map((m) => String(m[1]));
    expect(used).toHaveLength(23);
    expect(used.filter((name) => !roots.includes(`${name}:`))).toEqual([]);
  });
  it('las reglas de fichas y pie no usan colores sueltos ni px fuera de :root', () => {
    expect(rules.startsWith('.source{background:var(--color-surface)')).toBe(true);
    expect(rules).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
    expect(rules.replace(/@media \((?:min|max)-width:\d+px\)/g, '')).not.toMatch(/\dpx/);
  });
});

describe('fuente única en el pie', () => {
  it('aparece una sola vez, dentro del footer y tras el contenido', () => {
    const html = renderPage('frase', '<figure></figure>');
    expect(html.split('Operaciones estadísticas del INE')).toHaveLength(2);
    expect(html.indexOf('chart-source')).toBeGreaterThan(html.indexOf('</main>'));
  });
});

it('marks only the first card update date, with its ISO datetime and day/month/year text', () => {
  const src = { series: 'ipc', operation: 'O', table: 'T', url: HTTP, filters: [], tableUpdated: { dmy: '19/12/2026', iso: '2026-12-19' } };
  const html = renderSources([src, { ...src, series: 'salarios', tableUpdated: { dmy: '<1>', iso: '"2"' } }]);
  expect(html).toContain('<div class="pair updated"><dt>Actualización</dt><dd><time data-testid="fecha-actualizacion" datetime="2026-12-19">19/12/2026</time></dd></div>');
  expect(html).toContain('<div class="pair updated"><dt>Actualización</dt><dd><time datetime="&quot;2&quot;">&lt;1&gt;</time></dd></div>');
  expect(html.match(/data-testid="fecha-actualizacion"/g)).toHaveLength(1);
  expect(renderSources([{ ...src, tableUpdated: undefined }])).not.toContain('Actualización');
});
