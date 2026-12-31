import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { LANG_SCRIPT } from '../tests/lang-dom.js';
import { conAyudantesDeMutacion } from '../tests/stryker-jsdom.js';
import { LANG_SELECTOR } from './i18n.js';

function abrir(url: string): JSDOM {
  const dom = new JSDOM(`<!doctype html><html lang="es"><body><header class="site-header">${LANG_SELECTOR}</header><main><h2>Territorio</h2></main></body></html>`, { url, runScripts: 'outside-only' });
  conAyudantesDeMutacion(dom.window as unknown as Record<string, unknown>, LANG_SCRIPT);
  (dom.window as unknown as { eval(s: string): void }).eval(LANG_SCRIPT);
  return dom;
}
const clic = (d: JSDOM, l: string): void => (d.window.document.querySelector(`[data-lang="${l}"]`) as HTMLElement).click();
const lang = (d: JSDOM): string => String(d.window.document.documentElement.getAttribute('lang'));
/** Navega por el historial y espera a su `popstate` (jsdom lo recorre en una tarea aparte; esperar un tiempo fijo es inestable). */
function recorrer(d: JSDOM, paso: 'back' | 'forward'): Promise<void> {
  return new Promise((r) => {
    d.window.addEventListener('popstate', () => { r(); }, { once: true });
    d.window.history[paso]();
  });
}

describe('idioma en la dirección (FACT-101)', () => {
  it('sin idioma abre en español', () => {
    expect(lang(abrir('http://x.test/p.html?sexo=m'))).toBe('es');
  });
  it('el idioma elegido va en la dirección y conserva filtros y ancla', () => {
    const d = abrir('http://x.test/p.html?sexo=m&territorio=Galicia&periodo=2023#a');
    clic(d, 'en');
    const u = new URL(d.window.location.href);
    expect(u.searchParams.get('lang')).toBe('en');
    expect([u.searchParams.get('sexo'), u.searchParams.get('territorio'), u.searchParams.get('periodo'), u.hash]).toEqual(['m', 'Galicia', '2023', '#a']);
    expect(lang(d)).toBe('en');
    clic(d, 'es');
    expect(new URL(d.window.location.href).searchParams.get('lang')).toBe('es');
    expect(d.window.history).toHaveLength(3);
  });
  it('elegir el idioma ya activo no añade entradas', () => {
    const d = abrir('http://x.test/p.html?lang=en');
    clic(d, 'en');
    expect(d.window.history).toHaveLength(1);
  });
  it('un enlace con lang=en abre en inglés y traduce', () => {
    const d = abrir('http://x.test/p.html?lang=en&periodo=2023');
    expect(lang(d)).toBe('en');
    expect(d.window.document.querySelector('h2')?.textContent).toBe('Territory');
  });
  it('atrás y adelante siguen el idioma de la dirección', async () => {
    const d = abrir('http://x.test/p.html?periodo=2023');
    clic(d, 'en');
    await recorrer(d, 'back');
    expect(lang(d)).toBe('es');
    await recorrer(d, 'forward');
    expect(lang(d)).toBe('en');
  });
  it('en un documento sin dirección propia cambia el idioma sin fallar', () => {
    const dom = new JSDOM(`<body>${LANG_SELECTOR}</body>`, { runScripts: 'outside-only' });
    conAyudantesDeMutacion(dom.window as unknown as Record<string, unknown>, LANG_SCRIPT);
  (dom.window as unknown as { eval(s: string): void }).eval(LANG_SCRIPT);
    clic(dom, 'en');
    expect(lang(dom)).toBe('en');
  });
});

describe('indicador del idioma activo', () => {
  it('muestra solo el código del idioma', () => {
    const d = abrir('http://x.test/p.html');
    const t = (): string => String(d.window.document.querySelector('[data-testid="active-language"]')?.textContent);
    expect(t()).toBe('es');
    clic(d, 'en');
    expect(t()).toBe('en');
    expect(d.window.document.querySelectorAll('[data-testid="active-language"]')).toHaveLength(1);
  });
  it('sin selector no hace nada', () => {
    const dom = new JSDOM('<body><main></main></body>', { runScripts: 'outside-only' });
    conAyudantesDeMutacion(dom.window as unknown as Record<string, unknown>, LANG_SCRIPT);
  (dom.window as unknown as { eval(s: string): void }).eval(LANG_SCRIPT);
    expect(dom.window.document.querySelector('[data-testid="active-language"]')).toBeNull();
  });
});

// FACT-106: el idioma elegido se recuerda para las páginas que se abren sin ?lang (enlaces, recargas, sin conexión).
function abrirCon(url: string, guardado: string | null, navegacion?: unknown[]): JSDOM {
  const dom = new JSDOM(`<!doctype html><html lang="es"><body><header class="site-header">${LANG_SELECTOR}</header><main><h2>Territorio</h2></main></body></html>`, { url, runScripts: 'outside-only' });
  if (guardado !== null) dom.window.localStorage.setItem('ine-idioma', guardado);
  if (navegacion !== undefined) {
    Object.defineProperty(dom.window.performance, 'getEntriesByType', { value: (t: string) => (t === 'navigation' ? navegacion : []) });
  }
  conAyudantesDeMutacion(dom.window as unknown as Record<string, unknown>, LANG_SCRIPT);
  (dom.window as unknown as { eval(s: string): void }).eval(LANG_SCRIPT);
  return dom;
}

describe('idioma recordado entre páginas (FACT-106)', () => {
  it('elegir un idioma lo guarda en el navegador', () => {
    const d = abrirCon('http://x.test/p.html', null);
    clic(d, 'en');
    expect(d.window.localStorage.getItem('ine-idioma')).toBe('en');
    clic(d, 'es');
    expect(d.window.localStorage.getItem('ine-idioma')).toBe('es');
  });
  it('otra página sin ?lang y con «en» guardado abre en inglés y lo pone en la dirección sin añadir entradas', () => {
    const d = abrirCon('http://x.test/calor.html?territorio=Galicia#a', 'en');
    expect(lang(d)).toBe('en');
    expect(d.window.document.querySelector('h2')?.textContent).toBe('Territory');
    const u = new URL(d.window.location.href);
    expect([u.pathname, u.searchParams.get('lang'), u.searchParams.get('territorio'), u.hash]).toEqual(['/calor.html', 'en', 'Galicia', '#a']);
    expect(d.window.history).toHaveLength(1);
  });
  it('la dirección manda sobre lo guardado y se guarda', () => {
    const d = abrirCon('http://x.test/p.html?lang=es', 'en');
    expect(lang(d)).toBe('es');
    expect(d.window.localStorage.getItem('ine-idioma')).toBe('es');
    const e = abrirCon('http://x.test/p.html?lang=en', 'es');
    expect(lang(e)).toBe('en');
    expect(e.window.localStorage.getItem('ine-idioma')).toBe('en');
  });
  it('sin preferencia, o con una desconocida, abre en español y no toca la dirección', () => {
    for (const g of [null, 'es', 'EN', 'fr']) {
      const d = abrirCon('http://x.test/p.html?a=1', g);
      expect(lang(d), String(g)).toBe('es');
      expect(d.window.location.href).toBe('http://x.test/p.html?a=1');
    }
    const d = abrirCon('http://x.test/p.html?lang=fr', null);
    expect(lang(d)).toBe('es');
    expect(d.window.localStorage.getItem('ine-idioma')).toBeNull();
  });
  it('atrás a una dirección sin idioma vuelve a español aunque haya preferencia', async () => {
    const d = abrirCon('http://x.test/p.html', null);
    clic(d, 'en');
    await recorrer(d, 'back');
    expect(lang(d)).toBe('es');
  });
});

describe('idioma recordado: recargas, historial y almacenamiento (FACT-106)', () => {
  it('al recargar o volver por el historial a una dirección sin idioma abre en español aunque haya «en» guardado', () => {
    for (const type of ['reload', 'back_forward']) {
      const d = abrirCon('http://x.test/p.html?a=1', 'en', [{ type }]);
      expect(lang(d), type).toBe('es');
      expect(d.window.location.href, type).toBe('http://x.test/p.html?a=1');
      expect(d.window.localStorage.getItem('ine-idioma'), type).toBe('en');
    }
  });
  it('abierta por un enlace (o sin entrada de navegación) con «en» guardado abre en inglés', () => {
    for (const nav of [[{ type: 'navigate' }], [{ type: 'prerender' }], []]) {
      const d = abrirCon('http://x.test/p.html', 'en', nav);
      expect(lang(d), JSON.stringify(nav)).toBe('en');
      expect(new URL(d.window.location.href).searchParams.get('lang')).toBe('en');
    }
  });
  it('con la dirección en inglés, una recarga sigue en inglés', () => {
    expect(lang(abrirCon('http://x.test/p.html?lang=en', 'en', [{ type: 'reload' }]))).toBe('en');
  });
  it('si el almacenamiento falla, todo sigue funcionando', () => {
    const dom = new JSDOM(`<!doctype html><body><header class="site-header">${LANG_SELECTOR}</header></body>`, { url: 'http://x.test/p.html', runScripts: 'outside-only' });
    Object.defineProperty(dom.window, 'localStorage', { get: () => { throw new Error('SecurityError'); } });
    conAyudantesDeMutacion(dom.window as unknown as Record<string, unknown>, LANG_SCRIPT);
    (dom.window as unknown as { eval(s: string): void }).eval(LANG_SCRIPT);
    expect(lang(dom)).toBe('es');
    clic(dom, 'en');
    expect(lang(dom)).toBe('en');
  });
});
