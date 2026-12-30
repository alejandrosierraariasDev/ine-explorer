import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { fakeMcp, fixtures } from '../tests/fake.js';
import { DISPERSION, LANG_ALT, OCUPADOS, RELACIONES_HTML, RELACIONES_SCRIPT_PATH, RELACIONES_STYLE, TABLE } from './relaciones-page.js';
import { DISPERSION_DETALLE_STYLE, DISPERSION_SCRIPT, DISPERSION_SCRIPT_PATH, dispersionDetalle } from './dispersion-view.js';
import { PORTADA_IPC_SCRIPT } from './ipc-portada-page.js';
import { chart, CLIENT_SCRIPT } from './relaciones-view.js';
import { FOOTER, PAGE_STYLE, PAGES_LINK, RELACIONES_PATH, renderPage } from './render.js';
import { createApp } from './server.js';
import { RESPALDO_HEAD } from './offline.js';

const between = (html: string, a: string, b: string): string => html.slice(html.indexOf(a), html.indexOf(b));

describe('enlace «Relaciones» de la portada', () => {
  const page = renderPage('frase', '<figure></figure>');
  it('va una sola vez en la cabecera, detrás del nav de anclas, hacia la página de Relaciones', () => {
    expect(PAGES_LINK).toBe('<a href=relaciones.html>Relaciones</a>');
    expect(RELACIONES_PATH).toBe(`/${'relaciones.html'}`);
    expect(page.split('>Relaciones</a>')).toHaveLength(2);
    expect(page).toContain(`</nav>${PAGES_LINK}</header>`);
  });
  it('la marca parte de 12rem y crece: en móvil el nav y «Relaciones» bajan juntos a una segunda fila', () => {
    expect(PAGE_STYLE).toContain('.brand{font-weight:700;color:var(--color-accent);flex:1 12rem}');
  });
});

describe('tabla de la portada en móvil', () => {
  it('mide 24rem o, si su caja es más estrecha, el 101 % de la caja: se desplaza sin ocultar cabeceras ni cifras', () => {
    expect(PAGE_STYLE).toContain('table{min-width:var(--table-min-width);');
    expect(PAGE_STYLE).toContain('border-collapse:collapse;width:100%;min-width:min(24rem,101%)}');
    expect(PAGE_STYLE).toContain(';--table-min-width:24rem;');
  });
});

describe('página «Relaciones»', () => {
  it('es un documento en español con su título, su descripción y el icono relativo', () => {
    expect(RELACIONES_HTML.startsWith(`<!doctype html>\n<html lang="es">\n<head>${RESPALDO_HEAD}<meta charset="utf-8">`)).toBe(true);
    expect(RELACIONES_HTML).toContain('<script src="relaciones-filtros.js" defer></script></main>');
    expect(RELACIONES_HTML).not.toContain('src="/relaciones-filtros.js"');
    expect(RELACIONES_HTML).toContain('<title>Relaciones · IPC general de España, mes a mes</title>');
    expect(RELACIONES_HTML).toContain('<meta name="description" content="Variación anual del IPC general de España, mes a mes, con datos del INE">');
    expect(RELACIONES_HTML).toContain('<link rel="icon" type="image/svg+xml" href="favicon.svg">');
    expect(RELACIONES_HTML).toContain(`${RELACIONES_STYLE}</head>`);
  });
  it('enlaza la portada y se marca a sí misma en la navegación', () => {
    expect(RELACIONES_HTML).toContain('<header class="site-header"><a class="brand" href="./">ine-explorer</a><nav aria-label="Páginas"><a href="./">Portada</a><a href="relaciones.html" aria-current="page">Relaciones</a><a href="explorador.html">Explorador</a></nav><a class="lang-alt" href="relaciones.html?lang=en" hreflang="en" lang="en">English version</a></header>');
  });
  it('lleva un enlace fijo a su versión en inglés, que se oculta con la página ya en inglés', () => {
    expect(LANG_ALT).toBe('<a class="lang-alt" href="relaciones.html?lang=en" hreflang="en" lang="en">English version</a>');
    expect(RELACIONES_HTML).toContain(`</nav>${LANG_ALT}</header>`);
    expect(RELACIONES_STYLE).toContain('.lang-alt{font-size:var(--font-size-small)}html[lang="en"] .lang-alt{display:none}');
  });
  it('pone la frase encima del gráfico y la fuente del INE debajo, dentro de la figura', () => {
    const figure = between(RELACIONES_HTML, '<figure', '</figure>');
    expect(figure.indexOf('id="rel-frase"')).toBeLessThan(figure.indexOf('id="rel-grafico"'));
    expect(figure.indexOf('id="rel-grafico"')).toBeLessThan(figure.indexOf('rel-source'));
    expect(figure).toContain('<a href="https://www.ine.es/jaxiT3/Tabla.htm?t=76125">INE – Índice de Precios de Consumo</a>');
    expect(figure).toContain('<figcaption class="conclusion" data-testid="frase-conclusion"><span id="rel-frase" data-testid="chart-conclusion" aria-live="polite">Cargando los datos del IPC…</span></figcaption><div class="rel-chart" id="rel-grafico"></div>');
    expect(RELACIONES_HTML).toContain('Variación anual en %, un punto por mes.</span></p></figure>');
    expect(RELACIONES_HTML).toContain('<section class="rel-card" aria-label="IPC general de España" data-testid="ipc-chart"><h2>IPC general de España</h2><figure');
  });
  it('lleva la lista oculta de periodos y valores marcados, fuera de la figura', () => {
    expect(RELACIONES_HTML).toContain('</figure><ul class="rel-datos" id="rel-marcas" aria-hidden="true"></ul><button');
  });
  it('lleva el botón «Ver tabla de datos» y la tabla oculta con título y las dos cabeceras', () => {
    expect(RELACIONES_HTML).toContain('<button type="button" class="rel-toggle" id="rel-boton" aria-expanded="false" aria-controls="rel-tabla">Ver tabla de datos</button>');
    const table = between(RELACIONES_HTML.slice(RELACIONES_HTML.indexOf('id="rel-tabla"')), 'id="rel-tabla"', '</table>');
    expect(table).toContain(' hidden>');
    expect(table).toContain('<caption>Variación anual del IPC general de España, por mes</caption>');
    expect(table.match(/<th /g)).toHaveLength(2);
    expect(table).toContain('<th scope="col">Mes</th><th scope="col">Variación anual %</th>');
    expect(table).toContain('<tbody id="rel-filas"></tbody>');
  });
  it('carga su script con ruta relativa y termina con el pie de la portada', () => {
    expect(RELACIONES_SCRIPT_PATH).toBe('/relaciones.js');
    expect(RELACIONES_HTML).toContain(`</main>${FOOTER}<script src="relaciones.js" defer></script></body>\n</html>\n`);
  });
});

describe('hoja de la página «Relaciones»', () => {
  it('su hoja solo usa tokens: ningún color literal y ninguna medida suelta en márgenes y rellenos', () => {
    const css = RELACIONES_STYLE.replace(/:root\{[^}]*\}/, '');
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgb|hsl/i);
    const sizes = [...css.matchAll(/(?:padding|margin|gap|font-size)[a-z-]*:([^;}]*)/g)].map((m) => m[1]);
    expect(sizes.length).toBeGreaterThan(8);
    for (const v of sizes) expect(v).toMatch(/^(var\(--[a-z0-9-]+\) ?)+$/);
    expect(RELACIONES_STYLE).toContain('.rel-card table{min-width:var(--space-0)}');
    expect(RELACIONES_STYLE).toContain('.rel-svg:focus-visible{outline:3px solid var(--color-accent);outline-offset:var(--space-1)}');
    expect(TABLE.endsWith('</table></div></div>')).toBe(true);
    expect(RELACIONES_STYLE).toContain('.rel-toggle{justify-self:start;font:inherit;font-weight:700;color:var(--color-bg);background:var(--color-accent);');
    expect(RELACIONES_STYLE).toContain('var(--color-accent);border:var(--border-width) solid var(--color-accent);border-radius:var(--radius-md);padding-block:var(--space-2);padding-inline:var(--space-4);cursor:pointer}');
    expect(RELACIONES_STYLE).toContain('@media (prefers-reduced-motion:no-preference)');
  });
  it('oculta la lista de datos a la vista y anuncia los avisos junto al gráfico', () => {
    expect(RELACIONES_STYLE).toContain('.rel-datos{position:absolute;width:var(--border-width);height:var(--border-width);overflow:hidden;clip-path:inset(50%);margin:var(--space-0);padding:var(--space-0)}');
    expect(RELACIONES_STYLE).toContain('.rel-avisos{min-width:0}.rel-aviso{max-width:var(--rel-measure);margin-block:var(--space-4) var(--space-0)}');
    expect(RELACIONES_HTML).toContain('<div class="rel-chart" id="rel-grafico"></div><div class="rel-tip" id="rel-tip" data-testid="ipc-chart-tooltip" role="status" hidden></div><ul class="rel-datos" id="rel-datos" aria-hidden="true"></ul><div class="rel-avisos" id="rel-avisos" role="status" aria-live="polite"></div><p class="rel-source"');
  });
  it('su hoja da estilo a cada pieza de la página', () => {
    const selectors = [':root{--rel-measure:65ch;', '.rel-chart{', '.rel-grid{', '.rel-axis{', '.punto{', '.rel-toggle:hover{', '.brand{', '.site-header nav a[aria-current]{', '.lede{', '.rel-card{', '.rel-figure{', '.conclusion{', '.rel-svg{', '.rel-zero{', '.rel-axis-y{', '.rel-line{', '.punto-ultimo{', '.rel-end{', '.rel-source{', '.rel-toggle{', '.rel-toggle:focus-visible{', '.rel-card .table-card{', '.rel-card tbody tr:nth-child(even){'];
    for (const sel of selectors) expect(RELACIONES_STYLE).toContain(sel);
    expect(RELACIONES_STYLE.endsWith('}}</style>')).toBe(true);
  });
});

describe('rutas de la página en la app', () => {
  async function get(path: string): Promise<{ status: number; type: string | null; text: string }> {
    const app = createApp({ url: 'u', fetcher: fakeMcp(fixtures).fetcher }).listen(0);
    try {
      const res = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}${path}`);
      return { status: res.status, type: res.headers.get('content-type'), text: await res.text() };
    } finally {
      app.close();
    }
  }
  it('sirve la página en /relaciones.html y en /relaciones', async () => {
    for (const path of ['/relaciones.html', '/relaciones']) {
      const r = await get(path);
      expect(r.status).toBe(200);
      expect(r.type).toBe('text/html; charset=utf-8');
      expect(r.text).toBe(RELACIONES_HTML);
    }
  });
  it('sirve su script en /relaciones.js', async () => {
    const r = await get('/relaciones.js');
    expect(r.status).toBe(200);
    expect(r.type).toBe('text/javascript; charset=utf-8');
    expect(r.text).toBe(CLIENT_SCRIPT);
  });
  it('sirve el script de la dispersión de renta y paro en /relaciones-dispersion.js', async () => {
    const r = await get(DISPERSION_SCRIPT_PATH);
    expect([r.status, r.type, r.text]).toEqual([200, 'text/javascript; charset=utf-8', DISPERSION_SCRIPT]);
  });
  it('sirve el script del gráfico de la portada en /ipc-portada.js', async () => {
    const r = await get('/ipc-portada.js');
    expect(r.status).toBe(200);
    expect(r.type).toBe('text/javascript; charset=utf-8');
    expect(r.text).toBe(PORTADA_IPC_SCRIPT);
  });
});

describe('etiqueta y tabla de la página «Relaciones»', () => {
  it('la etiqueta usa tokens y la tabla cierra sus cajas', () => {
    expect(RELACIONES_STYLE).toContain(
      '.rel-tip{position:absolute;z-index:1;pointer-events:none;white-space:nowrap;max-width:100%;background:var(--color-text);color:var(--color-bg);font-size:var(--font-size-small);font-weight:700;font-variant-numeric:tabular-nums;border-radius:var(--radius-md);padding-block:var(--space-1);padding-inline:var(--space-2)}.rel-tip[hidden]{display:none}.rel-svg:focus-visible{outline:3px solid var(--color-accent);outline-offset:var(--space-1)}.punto-resalte{stroke:var(--color-accent);stroke-width:var(--rel-line-width)}',
    );
    expect(RELACIONES_HTML).toContain('<tbody id="rel-filas"></tbody></table></div></div></section>');
  });
});

describe('animación del gráfico (FACT-61)', () => {
  const anim = RELACIONES_STYLE.slice(RELACIONES_STYLE.indexOf('@media (prefers-reduced-motion:no-preference){@keyframes'));

  it('anima la línea solo sin prefers-reduced-motion: reduce, en 400 ms o menos y sin pasar del valor final', () => {
    expect(anim).toContain('.rel-line{animation:rel-in .3s ease-out}');
    expect(anim).toContain('@keyframes rel-in{from{opacity:.35}to{opacity:1}}');
    expect(RELACIONES_STYLE.match(/animation:/g)).toHaveLength(1);
  });

  it('marca el gráfico con las marcas de prueba de la animación', () => {
    const svg = chart([{ periodo: '2026-01', valor: 1 }, { periodo: '2026-02', valor: 2 }], 640);
    for (const id of ['ipc-chart-series', 'ipc-chart-axis-x', 'ipc-chart-axis-y', 'ipc-chart-legend', 'ipc-chart-label']) {
      expect(svg.split(`data-testid="${id}"`)).toHaveLength(2);
    }
  });
});

describe('hoja y bloque de la dispersión de renta y paro (FACT-62)', () => {
  it('la línea del IPC y la nota de la dispersión tienen su regla', () => {
    expect(RELACIONES_STYLE).toContain('.rel-axis-x{text-anchor:middle}.rel-line{fill:none;stroke:var(--color-series-ipc);stroke-width:var(--rel-line-width);stroke-linejoin:round}.punto{');
    expect(RELACIONES_STYLE).toContain('font-weight:700}.rel-disp-note{margin:var(--space-0);color:var(--color-text-muted);font-size:var(--font-size-small)}.rel-card tbody');
  });
  it('el bloque es una tarjeta con título, la figura del sistema de gráficos y su script relativo a la página', () => {
    expect(DISPERSION).toBe(
      '<section class="rel-card" aria-label="Renta y paro por comunidad autónoma" data-testid="relaciones-seccion"><h2>Renta y paro por comunidad autónoma</h2><div class="rel-card" data-testid="seccion-relaciones">' +
        dispersionDetalle('<div data-testid="vista-principal"><label class="rel-disp-anio" id="rel-dispersion-control" hidden>Año <select id="rel-dispersion-anio" data-testid="dispersion-year-select"></select></label><div class="rel-figure" id="rel-dispersion-figura" data-testid="chart-figure"><div class="rel-chart" id="rel-dispersion" data-testid="relaciones-grafico"></div><div class="rel-disp-tip" id="rel-dispersion-tip" data-testid="chart-tooltip" role="status" hidden></div><p class="rel-disp-note" id="rel-dispersion-aviso" role="status">Cargando los datos de renta y paro…</p></div></div>') +
        '<div class="oc-hueco" id="relaciones-piramide"><div class="pir-cargando" data-testid="piramide-cargando" role="status"><h3>Población por sexo y edad</h3><p class="pir-cargando-texto">Cargando los datos de población…</p></div></div></div></section><script src="relaciones-dispersion.js" defer></script><script src="relaciones-piramide.js" defer></script>',
    );
    expect(RELACIONES_STYLE).toContain(`.rel-card tbody tr:nth-child(even){background:var(--color-bg)}${DISPERSION_DETALLE_STYLE}@media`);
    expect(RELACIONES_HTML).toContain(DISPERSION);
  });
});

describe('ocupados por sector en la página «Relaciones» (FACT-73)', () => {
  it('es una tarjeta con su título y el hueco del bloque, y carga el script de la sección relativo a la página', () => {
    expect(OCUPADOS).toBe(
      '<section class="rel-card" aria-labelledby="rel-ocupados-titulo" data-testid="relaciones-ocupados-seccion"><h2 id="rel-ocupados-titulo">Empleo por sector económico</h2>' +
        '<div class="oc-hueco" id="relaciones-ocupados"></div></section><script src="relaciones-areas.js" defer></script>',
    );
  });
  it('va una sola vez, justo detrás de la dispersión y antes del gráfico del IPC', () => {
    expect(RELACIONES_HTML.split(OCUPADOS)).toHaveLength(2);
    expect(RELACIONES_HTML).toContain(`${DISPERSION}${OCUPADOS}<section class="rel-card" aria-label="IPC general de España"`);
  });
});
