import { describe, expect, it } from 'vitest';
import { JSDOM } from 'jsdom';
import type { AddressInfo } from 'node:net';
import { createApp } from './server.js';
import { LANG } from './fonts.js';
import { conSelector, LANG_LOADER, LANG_PATH, LANG_SELECTOR } from './i18n.js';
import { EXPLORADOR_HTML } from './explorador-page.js';
import { RELACIONES_HTML } from './relaciones-page.js';

const docOf = (html: string): Document => new JSDOM(html).window.document;

describe('selector de idioma', () => {
  it('tiene solo las dos opciones, con sus marcas y el estado de la elegida', () => {
    const d = docOf(LANG_SELECTOR);
    const botones = [...d.querySelectorAll('[data-testid="lang-selector"] button')];
    expect(botones.map((b) => b.textContent)).toEqual(['Español', 'English']);
    expect(botones.map((b) => b.getAttribute('data-testid'))).toEqual(['lang-option-es', 'lang-option-en']);
    expect(botones.map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    expect(botones.map((b) => b.getAttribute('type'))).toEqual(['button', 'button']);
  });
  it('el cargador pide lang.js con ruta relativa y no lleva src', () => {
    expect(LANG_PATH).toBe('/lang.js');
    expect(LANG_LOADER).toContain("s.src='lang.js'");
    expect(LANG_LOADER.startsWith('<script>')).toBe(true);
  });
  it('conSelector marca la cabecera y pone el selector al final de ella, una vez', () => {
    const h = conSelector('<header class="site-header"><a>x</a></header>');
    expect(h).toBe(`<header class="site-header" data-testid="site-header"><a>x</a>${LANG_SELECTOR}</header>`);
  });
  it.each([
    ['Relaciones', RELACIONES_HTML],
    ['Explorador', EXPLORADOR_HTML],
  ])('la página %s lleva cabecera común con selector, contenido marcado y el cargador', (_n, html) => {
    const d = docOf(html);
    expect(d.querySelectorAll('[data-testid="site-header"] [data-testid="lang-selector"]')).toHaveLength(1);
    expect(d.querySelectorAll('[data-testid="page-content"]')).toHaveLength(1);
    expect(d.querySelector('[data-testid="page-content"] [data-testid="lang-selector"]')).toBeNull();
    expect(html.endsWith(`${LANG_LOADER}</body>\n</html>\n`)).toBe(true);
    expect(d.documentElement.lang).toBe('es');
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
