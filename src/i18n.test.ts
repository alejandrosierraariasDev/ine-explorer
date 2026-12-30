import { describe, expect, it } from 'vitest';
import { JSDOM } from 'jsdom';
import type { AddressInfo } from 'node:net';
import { createApp } from './server.js';
import { LANG } from './fonts.js';
import { cargaIdioma, LANG_PATH, LANG_SELECTOR } from './i18n.js';
import { DISPERSION_FILTROS_SCRIPT, RELACIONES_MARCA } from './dispersion-filtros.js';
import { EXPLORADOR_HTML, EXPLORADOR_SCRIPT } from './explorador-page.js';
import { PORTADA_IPC_SCRIPT } from './ipc-portada-page.js';
import { RELACIONES_HTML } from './relaciones-page.js';
import { LANG_SCRIPT } from '../tests/lang-dom.js';

const docOf = (html: string): Document => new JSDOM(html).window.document;

/** Ejecuta `js` en una página con `body` y devuelve los src de los scripts que ha añadido a <head>. */
function cargados(js: string, body: string): string[] {
  const dom = new JSDOM(`<!doctype html><html><head></head><body>${body}</body></html>`, { runScripts: 'outside-only' });
  (dom.window as unknown as { eval(s: string): void }).eval(js);
  return [...dom.window.document.head.querySelectorAll('script')].map((s) => String(s.getAttribute('src')));
}

describe('selector de idioma', () => {
  it('tiene solo las dos opciones, con sus marcas y el estado de la elegida', () => {
    const d = docOf(LANG_SELECTOR);
    const botones = [...d.querySelectorAll('[data-testid="lang-selector"] button')];
    expect(botones.map((b) => b.textContent)).toEqual(['Español', 'English']);
    expect(botones.map((b) => b.getAttribute('data-testid'))).toEqual(['lang-es', 'lang-en']);
    expect(botones.map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    expect(botones.map((b) => b.getAttribute('type'))).toEqual(['button', 'button']);
  });
  it('lang.js se pide con ruta relativa', () => {
    expect(LANG_PATH).toBe('/lang.js');
    expect(cargaIdioma()).toBe("(function(){var s=document.createElement('script');s.src='lang.js';document.head.appendChild(s);})();");
    expect(cargaIdioma('#x')).toBe("(function(){if(document.querySelector(\"#x\")){var s=document.createElement('script');s.src='lang.js';document.head.appendChild(s);}})();");
  });
  it('sin condición carga lang.js siempre; con ella, solo en la página que la cumple', () => {
    expect(cargados(cargaIdioma(), '')).toEqual(['lang.js']);
    expect(cargados(cargaIdioma('#x'), '<p id="x"></p>')).toEqual(['lang.js']);
    expect(cargados(cargaIdioma('#x'), '<p id="y"></p>')).toEqual([]);
  });
});

describe('páginas con selector: lo carga su propio script, sin cambiar su documento', () => {
  it('el Explorador lo carga desde explorador.js, al principio de su arranque (no depende de que lo demás se monte)', () => {
    expect(EXPLORADOR_SCRIPT).toContain(`${cargaIdioma()}montarUrlExp(document,`);
    expect(EXPLORADOR_SCRIPT).not.toContain(`location.search);${cargaIdioma()}`);
    expect(EXPLORADOR_HTML).not.toContain('lang.js');
  });
  it('la portada lo carga desde ipc-portada.js, al principio de su arranque: va en toda portada, con gráfico o sin él', () => {
    expect(PORTADA_IPC_SCRIPT).toContain(`${cargaIdioma()}montarPortada(document,`);
    expect(PORTADA_IPC_SCRIPT.split(cargaIdioma())).toHaveLength(2);
  });
  it('«Relaciones» lo carga desde relaciones-filtros.js, solo en su página', () => {
    expect(RELACIONES_MARCA).toBe('[data-testid="section-relaciones"]');
    expect(DISPERSION_FILTROS_SCRIPT).toContain(`iniciarDispersionFiltros(document,window);${cargaIdioma(RELACIONES_MARCA)}`);
    expect(docOf(RELACIONES_HTML).querySelectorAll(RELACIONES_MARCA)).toHaveLength(1);
    expect(RELACIONES_HTML).not.toContain('lang.js');
  });
});

/** Abre el documento real de una página, ejecuta su script de arranque `js` y, si este lo pide, lang.js. */
function conIdioma(html: string, js: string): Document {
  const dom = new JSDOM(html, { runScripts: 'outside-only' });
  const w = dom.window as unknown as { eval(s: string): void };
  w.eval(js);
  if (dom.window.document.head.querySelector('script[src="lang.js"]') !== null) w.eval(LANG_SCRIPT);
  return dom.window.document;
}

describe('páginas reales con lang.js', () => {
  it.each([
    ['Relaciones', RELACIONES_HTML, cargaIdioma(RELACIONES_MARCA), 'MAIN'],
    ['Explorador', EXPLORADOR_HTML, cargaIdioma(), 'MAIN'],
  ])('%s: selector en la cabecera común, contenido marcado fuera de ella y lang=es', (_n, html, js, padre) => {
    const d = conIdioma(html, js);
    const botones = [...d.querySelectorAll('header.site-header[data-testid="site-header"] [data-testid="lang-selector"] button')];
    expect(botones.map((b) => b.textContent)).toEqual(['Español', 'English']);
    const contenido = d.querySelectorAll('[data-testid="page-content"]');
    expect(contenido).toHaveLength(1);
    expect([contenido[0]?.tagName === 'MAIN' ? 'MAIN' : contenido[0]?.parentElement?.tagName]).toEqual([padre]);
    expect(contenido[0]?.querySelector('h1')).not.toBeNull();
    expect(d.documentElement.lang).toBe('es');
  });
  it('en «Relaciones» conserva su marca y todas sus secciones dentro del contenido', () => {
    const d = conIdioma(RELACIONES_HTML, cargaIdioma(RELACIONES_MARCA));
    const antes = docOf(RELACIONES_HTML).querySelectorAll('main [data-testid]').length;
    expect(d.querySelectorAll('[data-testid="section-relaciones"] > [data-testid="page-content"] [data-testid]:not([data-testid^="rel-chart-"],[data-testid^="rel-conclusion-"],[data-testid="page-relations"],[data-testid="relations-table"],[data-testid="conclusion-text"],[data-testid="data-notice"],[data-testid="chart-last-value"])')).toHaveLength(antes);
  });
});

describe('script del idioma servido por la app', () => {
  it('responde 200 con su tipo JavaScript y el contenido de lang.js', async () => {
    const app = createApp({ url: 'u', fetcher: () => Promise.reject(new Error('sin INE')) }).listen(0);
    try {
      const res = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}${LANG_PATH}`);
      expect([res.status, res.headers.get('content-type'), await res.text()]).toEqual([200, 'text/javascript; charset=utf-8', LANG]);
    } finally {
      app.close();
    }
  });
});
