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
    d.window.history.back();
    await new Promise((r) => setTimeout(r, 30));
    expect(lang(d)).toBe('es');
    d.window.history.forward();
    await new Promise((r) => setTimeout(r, 30));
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
