import type { AddressInfo } from 'node:net';
import { JSDOM } from 'jsdom';
import { beforeAll, describe, expect, it } from 'vitest';
import { abrirVista, PLAZO_PREPARAR, prepararVistas, cuenta } from '../tests/vistas-dom.js';
import { createApp } from './server.js';
import { FAVICON_PATH, FICHA_STYLE, FOOTER, PAGE_STYLE, TYPE_STYLE } from './render.js';
import { DISPERSION_VISTA, RELACIONES_STYLE } from './relaciones-page.js';
import { PIRAMIDE_HUECO } from './piramide-page.js';
import { AREAS_STYLE } from './ocupados-page.js';
import { VISTAS, VISTAS_NAV_STYLE, navVistas } from './vistas-nav.js';
import { HISTORIAL_SNIPPET } from './historial.js';
import { VISTA_STYLE, VISTAS_DOCS, VISTAS_PAGINAS, vistaDoc } from './vistas-page.js';
import { LANG_SCRIPT } from '../tests/lang-dom.js';
import { conAyudantesDeMutacion } from '../tests/stryker-jsdom.js';

beforeAll(prepararVistas, PLAZO_PREPARAR);

// FACT-94: una página propia por vista, con la navegación entre las seis vistas y solo los scripts de la suya.
const MARCAS = ['filtro-territorio', 'filtro-periodo', 'filtro-tramo', 'vista-principal', 'mensaje-error'];

describe('navegación entre vistas', () => {
  it('seis enlaces relativos, sin filtros, con su marca; la página actual va marcada', () => {
    expect(VISTAS.map(([t, h]) => `${t}:${h}`)).toEqual(['nav-ipc:ipc.html', 'nav-dispersion:dispersion.html', 'nav-calor:calor.html', 'nav-areas:areas.html', 'nav-piramide:piramide.html', 'nav-explorador:explorador.html']);
    expect(navVistas('calor.html')).toBe(
      '<nav class="vistas-nav" aria-label="Vistas"><a href="ipc.html" data-testid="nav-ipc">IPC</a><a href="dispersion.html" data-testid="nav-dispersion">Renta y paro</a>' +
        '<a href="calor.html" data-testid="nav-calor" aria-current="page">Paro por trimestre</a><a href="areas.html" data-testid="nav-areas">Empleo por sector</a>' +
        '<a href="piramide.html" data-testid="nav-piramide">Pirámide de población</a><a href="explorador.html" data-testid="nav-explorador">Explorador</a></nav>',
    );
    expect(navVistas('otra.html')).not.toContain('aria-current');
    expect(VISTAS_NAV_STYLE).toBe(
      '<style>.vistas-nav{display:flex;flex-wrap:wrap;gap:var(--space-2) var(--space-4);margin-block:var(--space-0) var(--space-4);padding-block:var(--space-2)}' +
        '.vistas-nav a{min-width:0}.vistas-nav a[aria-current="page"]{color:var(--color-text);font-weight:700;text-decoration-thickness:2px}</style>',
    );
  });
});

describe('páginas de las vistas', () => {
  it('el documento es exacto: cabecera, navegación, título, entradilla, hueco de la vista y sus scripts', () => {
    const v = { path: '/calor.html', titulo: 'Título', lede: 'Entrada', cuerpo: '<div id="h"></div>', scripts: ['/a.js', '/b.js'] };
    expect(vistaDoc(v)).toBe(
      '<!doctype html>\n<html lang="es">\n' +
        '<head><script src="sin-conexion.js"></script><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="description" content="Entrada"><meta name="theme-color" content="#121416">' +
        `<link rel="icon" type="image/svg+xml" href="${FAVICON_PATH.slice(1)}">${TYPE_STYLE}<title>Título · ine-explorer</title>${PAGE_STYLE}${FICHA_STYLE}${RELACIONES_STYLE}${AREAS_STYLE}${VISTAS_NAV_STYLE}${VISTA_STYLE}</head>\n` +
        '<body><header class="site-header"><a class="brand" href="./">ine-explorer</a><nav aria-label="Páginas"><a href="./">Portada</a><a href="relaciones.html">Relaciones</a><a href="explorador.html">Explorador</a></nav></header>' +
        `<main>${navVistas('calor.html')}<section class="headline"><h1>Título</h1><p class="lede">Entrada</p></section><div id="h"></div></main>${FOOTER}<script src="a.js" defer></script><script src="b.js" defer></script><script src="lang.js" defer></script><script>${HISTORIAL_SNIPPET}</script></body>\n</html>\n`,
    );
    expect(VISTA_STYLE).toBe('<style>.vista-filtros{display:flex;flex-wrap:wrap;gap:var(--space-4);min-width:0}.vista-filtros:empty{display:none}.oc-hueco[data-testid="vista-principal"]{display:grid;gap:var(--space-4);min-width:0}</style>');
  });
  it('cinco páginas, cada una con solo los scripts de su vista y como mucho una marca de cada filtro', () => {
    expect(VISTAS_DOCS.map(([p]) => p)).toEqual(['/ipc.html', '/dispersion.html', '/calor.html', '/areas.html', '/piramide.html']);
    const scripts = VISTAS_DOCS.map(([, html]) => Array.from(new JSDOM(html).window.document.querySelectorAll('script[src]'), (s) => s.getAttribute('src')).join(','));
    expect(scripts).toEqual(['sin-conexion.js,ipc-portada.js,ipc-filtros.js,lang.js', 'sin-conexion.js,relaciones-dispersion.js,relaciones-filtros.js,lang.js', 'sin-conexion.js,heatmap-portada.js,lang.js', 'sin-conexion.js,relaciones-areas.js,lang.js', 'sin-conexion.js,relaciones-piramide.js,lang.js']);
    for (const [p, html] of VISTAS_DOCS) {
      const primero = new JSDOM(html).window.document.head.firstElementChild;
      expect([primero?.tagName, primero?.getAttribute('src'), primero?.hasAttribute('defer')], p).toEqual(['SCRIPT', 'sin-conexion.js', false]);
    }
    for (const [p, html] of VISTAS_DOCS) {
      const doc = new JSDOM(html).window.document;
      for (const m of MARCAS) expect(cuenta(doc, m), `${p} ${m}`).toBeLessThanOrEqual(1);
      expect(cuenta(doc, 'nav-ipc'), p).toBe(1);
      expect(doc.querySelector('h1')?.textContent).toBe(VISTAS_PAGINAS.find((v) => v.path === p)?.titulo);
    }
  });
  it('huecos de cada vista: la calor en #vista-calor, las áreas con su lista del periodo y la pirámide en «Relaciones»', () => {
    const doc = (p: string): Document => new JSDOM(VISTAS_DOCS.find(([x]) => x === p)?.[1]).window.document;
    expect(doc('/calor.html').querySelector('#vista-calor #relaciones-calor')).not.toBeNull();
    expect(doc('/areas.html').querySelector('#vista-areas #areas-periodo + #relaciones-ocupados')).not.toBeNull();
    expect(doc('/piramide.html').querySelector('#relaciones #relaciones-piramide')).not.toBeNull();
    expect(doc('/piramide.html').querySelector('#relaciones-titulo')?.textContent).toBe('Relaciones');
    expect(doc('/dispersion.html').querySelectorAll('#rel-dispersion-anio')).toHaveLength(1);
  });
});

describe('páginas de las vistas servidas por la app', () => {
  it('cada página responde 200 con su documento, con y sin extensión', async () => {
    const app = createApp({ url: 'u', fetcher: () => Promise.reject(new Error('sin INE')) });
    await new Promise<void>((r) => app.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
    try {
      for (const [p, html] of VISTAS_DOCS) {
        for (const ruta of [p, p.replace('.html', '')]) {
          const r = await fetch(`${base}${ruta}`);
          expect([r.status, r.headers.get('content-type'), await r.text()], ruta).toEqual([200, 'text/html; charset=utf-8', html]);
        }
      }
    } finally {
      app.close();
    }
  });
});

describe('montadas con sus scripts', () => {
  it('la del IPC tiene una sola marca de cada filtro y sin error', async () => {
    const v = await abrirVista('/ipc.html', '?territorio=territorio-inexistente', (d) => d.querySelectorAll('[data-testid="filtro-periodo"] option').length > 1);
    for (const m of ['filtro-territorio', 'filtro-periodo', 'vista-principal']) expect(cuenta(v.doc, m), m).toBe(1);
    expect(cuenta(v.doc, 'mensaje-error')).toBe(0);
    expect((v.doc.querySelector('[data-testid="filtro-territorio"]') as HTMLSelectElement).value).toBe('España');
  });
});

const tarjeta = (id: string, titulo: string, contenido: string): string =>
  `<section class="oc-section" id="${id}" aria-labelledby="${id}-titulo"><div class="oc-card"><h2 id="${id}-titulo">${titulo}</h2>${contenido}</div></section>`;

describe('selector de idioma en cada vista (FACT-100)', () => {
  it.each(VISTAS_DOCS.map(([p, html]) => [p, html]))('%s: lang.js pone el selector en su cabecera común, con Español y English', (_p, html) => {
    const dom = new JSDOM(html, { runScripts: 'outside-only' });
    const w = dom.window as unknown as { eval(s: string): void };
    conAyudantesDeMutacion(w, LANG_SCRIPT);
    w.eval(LANG_SCRIPT);
    const d = dom.window.document;
    const botones = [...d.querySelectorAll('header.site-header[data-testid="site-header"] [data-testid="lang-selector"] button')];
    expect(botones.map((b) => b.textContent)).toEqual(['Español', 'English']);
    expect(d.querySelectorAll('[data-testid="lang-selector"]')).toHaveLength(1);
    expect(d.querySelectorAll('[data-testid="page-content"]')).toHaveLength(1);
    expect(d.documentElement.lang).toBe('es');
    (d.querySelector('[data-testid="lang-option-en"]') as HTMLElement).click();
    expect(d.documentElement.lang).toBe('en');
  });
  it('montada con todos sus scripts, la dispersión lleva un solo selector', async () => {
    const v = await abrirVista('/dispersion.html', '', (d) => d.querySelector('[data-testid="lang-selector"]') !== null);
    expect(cuenta(v.doc, 'lang-selector')).toBe(1);
    expect(v.doc.querySelector('header.site-header [data-testid="lang-selector"]')).not.toBeNull();
  });
});

describe('títulos, entradillas y huecos de cada vista', () => {
  it('son exactamente los de cada página', () => {
    expect(VISTAS_PAGINAS.map((v) => [v.titulo, v.lede])).toEqual([
      ['IPC general de España', 'Variación anual del IPC general, mes a mes, por territorio y periodo.'],
      ['Renta y paro por comunidad autónoma', 'Renta neta media por persona frente a la tasa de paro, un punto por territorio.'],
      ['Tasa de paro por comunidad y trimestre', 'Cuadrícula de calor de la tasa de paro de cada comunidad autónoma, trimestre a trimestre.'],
      ['Empleo por sector económico', 'Ocupados por sector (agricultura, industria, construcción y servicios), trimestre a trimestre.'],
      ['Pirámide de población', 'Población por sexo y edad, de un territorio, entre dos años.'],
    ]);
    expect(VISTAS_PAGINAS.map((v) => v.cuerpo)).toEqual([
      '',
      `<section class="rel-card" aria-label="Renta y paro por comunidad autónoma"><div class="rel-card">${DISPERSION_VISTA}</div></section>`,
      tarjeta('vista-calor', 'Cuadrícula de calor del paro', '<div class="oc-hueco" id="relaciones-calor"></div>'),
      tarjeta('vista-areas', 'Áreas apiladas por sector', '<div class="vista-filtros" id="areas-periodo"></div><div class="oc-hueco" id="relaciones-ocupados"></div>'),
      tarjeta('relaciones', 'Relaciones', PIRAMIDE_HUECO),
    ]);
  });
});
