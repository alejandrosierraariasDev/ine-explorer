import { describe, expect, it, vi } from 'vitest';
import { fakeEpaMcp } from '../tests/fake.js';
import { HEAT_SECTION, HEAT_STYLE, HEAT_TITLE, heatFigure } from './heatmap-page.js';
import { conCalor, HEAT_DATA_PATH, HEAT_PORTADA_ESTILO, HEAT_PORTADA_FUNCTIONS, HEAT_PORTADA_HTML, HEAT_PORTADA_PATH, HEAT_PORTADA_SCRIPT, HEAT_PORTADA_STYLE, HEAT_PORTADA_TAG } from './heatmap-portada-page.js';
import { HEAT_FUNCTIONS, HEAT_LOADER } from './heatmap-view.js';
import { HEADER_RULES } from './ipc-portada-page.js';
import { downloadParo, paroCompararOf } from './paro-data.js';
import { RELACIONES_STYLE } from './relaciones-page.js';
import { AREAS_STYLE, SECCION_RELACIONES } from './ocupados-page.js';
import { enRelaciones } from './relaciones-portada.js';
import { montarCalor, scriptOf, type HeatDocPortada } from './relaciones-view.js';
import { EXPLORE_TAG, renderPage } from './render.js';

describe('tarjeta de la cuadrícula', () => {
  it('es la misma en «Relaciones» (h2) y en la portada (h3)', () => {
    expect(heatFigure('h3')).toBe(heatFigure('h2').replace('<h2 id="heat-titulo">', '<h3 id="heat-titulo">').replace('</h2>', '</h3>'));
    expect(heatFigure('h2')).toContain(`<h2 id="heat-titulo">${HEAT_TITLE}</h2>`);
    expect(HEAT_SECTION).toContain(heatFigure('h2', true));
    expect(HEAT_TITLE).toBe('Tasa de paro por comunidad autónoma, en los últimos 12 trimestres');
  });
});

describe('sección «Relaciones» de la portada', () => {
  it('es un bloque con la marca de la zona y la tarjeta de la cuadrícula, sin script propio, para la sección común', () => {
    expect(HEAT_PORTADA_HTML).toBe(`<div class="rel-card heat-card oc-bloque" data-testid="heatmap-section">${heatFigure('h3', true)}</div>`);
    expect(HEAT_PORTADA_HTML).not.toContain('id="relaciones"');
    expect(HEAT_PORTADA_HTML).not.toContain('<script');
    for (const id of ['id="heat-conclusion"', 'id="heat-tabla"', 'data-testid="source"']) expect(HEAT_PORTADA_HTML).toContain(id);
  });
  it('sus hojas son las de «Relaciones» sin la cabecera, la de la cuadrícula y los ajustes de la portada', () => {
    expect(HEAT_PORTADA_ESTILO).toBe(RELACIONES_STYLE.replace(HEADER_RULES, '') + HEAT_STYLE + HEAT_PORTADA_STYLE + AREAS_STYLE);
    expect(HEAT_PORTADA_ESTILO).not.toContain(HEADER_RULES);
  });
  it('los ajustes solo usan los tamaños de la portada (12,8 px en el SVG, el base en el resto)', () => {
    expect(HEAT_PORTADA_STYLE).toBe(
      '<style>#relaciones{--ipc-font-size-chart:.8rem}' +
        '#relaciones h2,#relaciones h3{font-size:var(--font-size-base);font-weight:700;color:var(--color-text);margin:var(--space-0)}' +
        '#relaciones .conclusion{font-size:var(--font-size-base);margin-bottom:var(--space-2)}' +
        '#relaciones .heat-svg{font-size:var(--ipc-font-size-chart)}#relaciones .rel-axis{font-size:inherit}' +
        '#relaciones .rel-source,#relaciones .heat-conclusion,#relaciones .heat-tabla{font-size:var(--font-size-base)}</style>',
    );
    expect(HEAT_PORTADA_STYLE).not.toMatch(/\dpx|#[0-9a-f]{3,8}\b/i);
  });
});

describe('script de la cuadrícula de la portada', () => {
  it('son las funciones del mapa de calor y el montaje, y arranca con «comparar territorios» relativa a la portada', () => {
    expect(HEAT_PORTADA_PATH).toBe('/heatmap-portada.js');
    expect(HEAT_DATA_PATH).toBe('data/comparar/paro-ccaa.json');
    expect(HEAT_PORTADA_FUNCTIONS).toEqual([...HEAT_FUNCTIONS, enRelaciones, montarCalor]);
    const boot = `var heatEstado=null;montarCalor(document,${JSON.stringify({ estilo: HEAT_PORTADA_ESTILO, html: HEAT_PORTADA_HTML, url: 'data/comparar/paro-ccaa.json', seccion: SECCION_RELACIONES })},${HEAT_LOADER},window,function(){return heatEstado});`;
    expect(HEAT_PORTADA_SCRIPT).toBe(scriptOf(HEAT_PORTADA_FUNCTIONS, boot));
  });
  it('la única URL de datos del script es la de «comparar territorios»', () => {
    const urls = [...(HEAT_PORTADA_SCRIPT.split('\n').at(-2) ?? '').matchAll(/"((?:data|comparar|https?:)[^"]*\.json)"/g)].map((m) => m[1]);
    expect(urls).toEqual(['data/comparar/paro-ccaa.json']);
  });
  it('la etiqueta pide el script con ruta relativa a la portada', () => {
    expect(HEAT_PORTADA_TAG).toBe('<script src="heatmap-portada.js" defer></script>');
  });
});

describe('conCalor', () => {
  it('sin script de exploración añade la etiqueta antes de </body>, una vez y tal cual', () => {
    expect(conCalor('<body><main>$&</main></body>\n</html>')).toBe('<body><main>$&</main><script src="heatmap-portada.js" defer></script></body>\n</html>');
    const html = conCalor(renderPage('Datos no disponibles: el INE no responde en este momento.'));
    expect(html.split(HEAT_PORTADA_TAG)).toHaveLength(2);
  });
  it('con el script de exploración no añade nada: ese script ya la carga', () => {
    const html = `<body><main></main>${EXPLORE_TAG}</body>`;
    expect(conCalor(html)).toBe(html);
  });
});

/** Documento mínimo de la portada: registra lo que se añade y dónde. */
function portada(conIpc: boolean, conSeccion = false): { doc: HeatDocPortada; log: string[]; grid: { innerHTML: string; clientWidth: number } } {
  const log: string[] = [];
  const grid = { innerHTML: '', clientWidth: 390 };
  const sitio = (donde: string) => ({ innerHTML: '', insertAdjacentHTML: (pos: string, html: string) => log.push(`${donde}:${pos}:${html}`) });
  const nodes: Record<string, unknown> = { main: sitio('main'), ...(conIpc ? { '#ipc': sitio('ipc') } : {}), ...(conSeccion ? { '#relaciones-calor': sitio('calor') } : {}) };
  const doc: HeatDocPortada = {
    head: { insertAdjacentHTML: (pos, html) => log.push(`head:${pos}:${html}`), appendChild: (n) => log.push(`script:${n.src}`) },
    createElement: () => ({ src: '' }),
    querySelector: (s) => (nodes[s] ?? null) as ReturnType<HeatDocPortada['querySelector']>,
    getElementById: (id) => (id === 'heat-grid' ? grid : null) as ReturnType<HeatDocPortada['getElementById']>,
  };
  return { doc, log, grid };
}

const SECCION = { marco: '<s>[<!--relaciones-calor-->]</s>', script: 'd.js' };

describe('montarCalor', () => {
  const datos = async (): Promise<unknown> => paroCompararOf(await downloadParo({ url: 'u', fetcher: fakeEpaMcp().fetcher }));

  it('sin sección del IPC añade la hoja y la sección común con el bloque al final de <main> y dibuja las 228 celdas', async () => {
    const { doc, log, grid } = portada(false);
    const data = await datos();
    const asked: string[] = [];
    await montarCalor(doc, { estilo: 'E', html: 'H', url: 'data/x.json', seccion: SECCION }, (u) => (asked.push(u), Promise.resolve(data)), { addEventListener: vi.fn() }, () => null);
    expect(log).toEqual(['head:beforeend:E', 'main:beforeend:<s>[H]</s>', 'script:d.js']);
    expect(asked).toEqual(['data/x.json']);
    expect(grid.innerHTML.match(/data-testid="heatmap-cell"/g)).toHaveLength(228);
  });
  it('con la sección del IPC ya puesta, la añade justo antes: la del IPC sigue siendo la última', async () => {
    const { doc, log } = portada(true);
    await montarCalor(doc, { estilo: 'E', html: 'H', url: 'u', seccion: SECCION }, () => Promise.resolve(null), { addEventListener: vi.fn() }, () => null);
    expect(log).toEqual(['head:beforeend:E', 'ipc:beforebegin:<s>[H]</s>', 'script:d.js']);
  });
  it('si la sección común ya está (la puso el otro script), solo pone el bloque en su hueco', async () => {
    const { doc, log } = portada(true, true);
    await montarCalor(doc, { estilo: 'E', html: 'H', url: 'u', seccion: SECCION }, () => Promise.resolve(null), { addEventListener: vi.fn() }, () => null);
    expect(log).toEqual(['head:beforeend:E', 'calor:beforeend:H']);
  });
  it('sin <main> no hace nada ni pide datos', async () => {
    const load = vi.fn();
    const log: string[] = [];
    const doc: HeatDocPortada = { head: { insertAdjacentHTML: (_p, h) => log.push(h), appendChild: () => log.push('script') }, createElement: () => ({ src: '' }), querySelector: () => null, getElementById: () => null };
    await montarCalor(doc, { estilo: 'E', html: 'H', url: 'u', seccion: SECCION }, load, { addEventListener: vi.fn() }, () => null);
    expect(load).not.toHaveBeenCalled();
    expect(log).toEqual([]);
  });
});
