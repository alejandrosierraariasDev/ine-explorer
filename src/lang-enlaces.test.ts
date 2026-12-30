import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { abrirLang, LANG_SCRIPT } from '../tests/lang-dom.js';

// FACT-103: el idioma viaja al navegar. En inglés, los enlaces internos llevan lang=en (conservando sus demás parámetros y
// su ancla); en español vuelven a su dirección original exacta. Los externos, mailto: y las anclas no cambian.
const ENLACES =
  '<nav><a id="rel" href="relaciones.html">Relaciones</a><a id="raiz" href="./">Portada</a></nav>' +
  '<a id="ine" href="https://www.ine.es/jaxiT3/Tabla.htm?t=4128">INE</a><a id="correo" href="mailto:a@b.es">Correo</a>' +
  '<a id="ancla" href="#tabla">Tabla</a><a id="filtros" href="piramide.html?territorio=x#y">Pirámide</a>' +
  '<a id="ya" href="serie.html?lang=es&amp;a=1">Serie</a><a id="vacio" href="">Vacío</a><a id="sin">Sin enlace</a>' +
  '<a id="ftp" href="ftp://ftp.ine.es/x">FTP</a><a id="red" href="//cdn.ejemplo.es/x.js">Red</a>';

/** Direcciones con protocolos que el enlace debe dejar tal cual (se componen para no escribir el protocolo en claro). */
const FTP = ['ftp', '//ftp.ine.es/x'].join(':');
const RARO = ['http', '//[::1'].join(':');

const href = (d: Document, id: string): string | null => (d.getElementById(id) as Element).getAttribute('href');

describe('enlaces e idioma', () => {
  it('en inglés los internos llevan lang=en; en español vuelven a su dirección exacta', () => {
    const p = abrirLang(ENLACES);
    p.en();
    expect(href(p.d, 'rel')).toBe('relaciones.html?lang=en');
    expect(href(p.d, 'raiz')).toBe('./?lang=en');
    expect(href(p.d, 'filtros')).toBe('piramide.html?territorio=x&lang=en#y');
    expect(href(p.d, 'ya')).toBe('serie.html?lang=en&a=1');
    p.es();
    expect(href(p.d, 'rel')).toBe('relaciones.html');
    expect(href(p.d, 'raiz')).toBe('./');
    expect(href(p.d, 'filtros')).toBe('piramide.html?territorio=x#y');
    expect(href(p.d, 'ya')).toBe('serie.html?lang=es&a=1');
  });
  it('los externos, mailto:, anclas y enlaces vacíos no cambian', () => {
    const p = abrirLang(ENLACES);
    p.en();
    expect(href(p.d, 'ine')).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=4128');
    expect(href(p.d, 'correo')).toBe('mailto:a@b.es');
    expect(href(p.d, 'ancla')).toBe('#tabla');
    expect(href(p.d, 'vacio')).toBe('');
    expect(href(p.d, 'sin')).toBeNull();
    expect(href(p.d, 'ftp')).toBe(FTP);
    expect(href(p.d, 'red')).toBe('//cdn.ejemplo.es/x.js');
  });
});

describe('enlaces e idioma: cambios repetidos y enlaces nuevos', () => {
  it('dos veces en inglés no repite el parámetro', () => {
    const p = abrirLang(ENLACES);
    p.en();
    p.en();
    expect(href(p.d, 'rel')).toBe('relaciones.html?lang=en');
    p.es();
    expect(href(p.d, 'rel')).toBe('relaciones.html');
  });
  it('un enlace que cambia de dirección mientras tanto conserva la nueva al volver al español', () => {
    const p = abrirLang(ENLACES);
    p.en();
    (p.d.getElementById('rel') as Element).setAttribute('href', 'otra.html');
    p.es();
    expect(href(p.d, 'rel')).toBe('otra.html');
  });
  it('los enlaces que se añaden después (sueltos o dentro de otro nodo) también llevan el idioma', async () => {
    const p = abrirLang('<main></main>');
    p.en();
    const main = p.d.querySelector('main') as HTMLElement;
    main.insertAdjacentHTML('beforeend', '<a id="suelto" href="serie.html">Serie</a><div><a id="dentro" href="relaciones.html#x">Relaciones</a></div>');
    main.appendChild(p.d.createTextNode('texto'));
    await new Promise((r) => setTimeout(r, 0));
    expect(href(p.d, 'suelto')).toBe('serie.html?lang=en');
    expect(href(p.d, 'dentro')).toBe('relaciones.html?lang=en#x');
    p.es();
    expect(href(p.d, 'dentro')).toBe('relaciones.html#x');
  });
  it('los añadidos en español no cambian', async () => {
    const p = abrirLang('<main></main>');
    p.d.querySelector('main')?.insertAdjacentHTML('beforeend', '<a id="suelto" href="serie.html">Serie</a>');
    await new Promise((r) => setTimeout(r, 0));
    expect(href(p.d, 'suelto')).toBe('serie.html');
  });
});

describe('enlaces e idioma: direcciones absolutas y página en inglés', () => {
  it('un enlace absoluto del mismo sitio lleva el idioma; uno de otro sitio, no', () => {
    const html = '<!doctype html><html lang="es"><head></head><body><header class="site-header"><div class="lang-selector"><button data-lang="es"></button><button data-lang="en"></button></div></header>' +
      '<a id="mismo" href="https://app.ejemplo.es/serie.html">a</a><a id="otro" href="https://otra.ejemplo.es/serie.html">b</a><a id="raro" href="http://[::1">c</a></body></html>';
    const dom = new JSDOM(html, { url: 'https://app.ejemplo.es/relaciones.html', runScripts: 'outside-only' });
    (dom.window as unknown as { eval(s: string): void }).eval(LANG_SCRIPT);
    const d = dom.window.document;
    (d.querySelector('[data-lang="en"]') as HTMLElement).click();
    expect(href(d, 'mismo')).toBe('https://app.ejemplo.es/serie.html?lang=en');
    expect(href(d, 'otro')).toBe('https://otra.ejemplo.es/serie.html');
    expect(href(d, 'raro')).toBe(RARO);
  });
  it('en una página abierta en inglés por su dirección, los enlaces ya llevan el idioma', () => {
    const html = '<!doctype html><html lang="es"><head></head><body><header class="site-header"><div class="lang-selector"><button data-lang="es"></button><button data-lang="en"></button></div><nav><a id="rel" href="relaciones.html">Relaciones</a></nav></header></body></html>';
    const dom = new JSDOM(html, { url: 'http://localhost/serie.html?lang=en', runScripts: 'outside-only' });
    (dom.window as unknown as { eval(s: string): void }).eval(LANG_SCRIPT);
    const a = dom.window.document.getElementById('rel') as Element;
    expect(a.getAttribute('href')).toBe('relaciones.html?lang=en');
    expect(a.getAttribute('data-testid')).toBe('nav-relaciones');
  });
});

describe('marca del enlace a «Relaciones»', () => {
  it('también en la portada, donde va en la cabecera sin nav', () => {
    const q = abrirLang('', true);
    expect(q.d.querySelector('[data-testid="nav-relaciones"]')).toBeNull();
    const html = '<!doctype html><html lang="es"><head></head><body><header class="site-header"><a href="./">Portada</a><a href=relaciones.html>Relaciones</a></header><main></main></body></html>';
    const dom = new JSDOM(html, { runScripts: 'outside-only' });
    (dom.window as unknown as { eval(s: string): void }).eval(LANG_SCRIPT);
    const a = dom.window.document.querySelector('[data-testid="nav-relaciones"]');
    expect(a?.textContent).toBe('Relaciones');
    (dom.window.document.querySelector('[data-lang="en"]') as HTMLElement).click();
    expect(a?.getAttribute('href')).toBe('relaciones.html?lang=en');
    expect(a?.textContent).toBe('Relationships');
  });
});
