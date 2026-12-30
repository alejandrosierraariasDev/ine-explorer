import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { LANG_SELECTOR } from './i18n.js';
import { LANG_SCRIPT } from '../tests/lang-dom.js';

// FACT-103: cada página anuncia su versión en cada idioma con <link rel="alternate" hreflang>, con los demás parámetros
// de la dirección, para que quien recorre la web llegue también a la versión en inglés.

function abrir(url: string): { d: Document; clic: (l: string) => void } {
  const html = `<!doctype html><html lang="es"><head><title>t</title></head><body><header class="site-header">${LANG_SELECTOR}</header><main></main></body></html>`;
  const dom = new JSDOM(html, { url, runScripts: 'outside-only' });
  (dom.window as unknown as { eval(s: string): void }).eval(LANG_SCRIPT);
  const d = dom.window.document;
  return { d, clic: (l) => { (d.querySelector(`[data-lang="${l}"]`) as HTMLElement).click(); } };
}

const alternas = (d: Document): string[][] =>
  [...d.head.querySelectorAll('link[rel="alternate"]')].map((l) => [String(l.getAttribute('hreflang')), String(l.getAttribute('href'))]);

describe('versiones de la página en cada idioma', () => {
  it('en español anuncia la española, la inglesa y la de por defecto, conservando los demás parámetros', () => {
    const p = abrir('https://app.test/repo/relaciones.html?territorio=x#tabla');
    expect(alternas(p.d)).toEqual([
      ['es', 'https://app.test/repo/relaciones.html?territorio=x'],
      ['en', 'https://app.test/repo/relaciones.html?territorio=x&lang=en'],
      ['x-default', 'https://app.test/repo/relaciones.html?territorio=x'],
    ]);
  });
  it('en inglés quita lang de la española y no repite los enlaces al cambiar de idioma', () => {
    const p = abrir('http://app.test/relaciones.html?lang=en');
    expect(alternas(p.d)).toEqual([
      ['es', 'http://app.test/relaciones.html'],
      ['en', 'http://app.test/relaciones.html?lang=en'],
      ['x-default', 'http://app.test/relaciones.html'],
    ]);
    p.clic('es');
    p.clic('en');
    expect(p.d.head.querySelectorAll('link[rel="alternate"]')).toHaveLength(3);
    expect(p.d.documentElement.getAttribute('lang')).toBe('en');
  });
  it('sin dirección web (about:blank, file:) no añade nada', () => {
    expect(alternas(abrir('about:blank').d)).toEqual([]);
    expect(alternas(abrir('file:///tmp/relaciones.html').d)).toEqual([]);
  });
  it('los enlaces que ya trae la página se actualizan, sin duplicarse', () => {
    const html = '<!doctype html><html><head><link rel="alternate" hreflang="en" href="viejo"></head><body></body></html>';
    const dom = new JSDOM(html, { url: 'https://app.test/', runScripts: 'outside-only' });
    (dom.window as unknown as { eval(s: string): void }).eval(LANG_SCRIPT);
    expect(alternas(dom.window.document)).toEqual([
      ['en', 'https://app.test/?lang=en'],
      ['es', 'https://app.test/'],
      ['x-default', 'https://app.test/'],
    ]);
  });
});
