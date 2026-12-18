import { describe, expect, it } from 'vitest';
import { FICHA_STYLE, GRID_STYLE, NAV, PAGE_STYLE, TYPE_STYLE, renderPage } from './render.js';

const page = renderPage('frase', '<figure></figure>');

describe('cabecera con navegación por anclas', () => {
  it('el header lleva la marca y un único nav con Gráfico, Datos y Fuentes en ese orden', () => {
    const header = /<header[^>]*>([\s\S]*?)<\/header>/.exec(page)?.[1] ?? '';
    expect(header).toContain('ine-explorer');
    expect(header.split('<nav')).toHaveLength(2);
    const links = [...NAV.matchAll(/<a href="([^"]*)">([^<]*)<\/a>/g)].map((m) => [m[1], m[2]]);
    expect(links).toEqual([['#grafico', 'Gráfico'], ['#datos', 'Datos'], ['#fuentes', 'Fuentes']]);
  });
  it('el header precede a la sección del gráfico, que lleva el id grafico una sola vez', () => {
    expect(page.indexOf('<header')).toBeLessThan(page.indexOf('id="grafico"'));
    expect(page.split('id="grafico"')).toHaveLength(2);
  });
  it('los estilos de la cabecera no llevan colores literales', () => {
    const rules = PAGE_STYLE.match(/\.site-header[^{]*\{[^}]*\}/g) ?? [];
    expect(rules.length).toBeGreaterThan(1);
    for (const r of rules) expect(r.replace(/var\(--color-[a-z-]+\)/g, '')).not.toMatch(/#[0-9a-f]{3,8}|rgb|hsl/i);
  });
});

/**
 * AC-NAV-5-1 sobre todas las hojas de la portada: de cada regla que alcanza a la cabecera, a la marca, al nav o a
 * sus enlaces (con o sin foco) se miran las declaraciones que pueden llevar un color, también las que solo empiezan
 * por el nombre de una abreviada (outline-width, border-radius…). Ninguna trae un color literal y todo var() que
 * usan es un token --color-*. Por eso el anillo de foco con tokens de ancho y separación de la hoja de las fichas
 * no alcanza a los enlaces del nav: su anillo es el global. En el navegador lo mide tests/e2e/nav.spec.ts.
 */
const HEADER_SELECTORS = ['', 'a', 'p', 'nav', 'header', 'body', '.brand', '.site-header', '.site-header nav'];
const CARRIES_COLOR = /^(color|fill|stroke|box-shadow|[a-z-]+-color|(background|border|outline|text-decoration)(-[a-z-]+)?)$/;
const css = [TYPE_STYLE, GRID_STYLE, PAGE_STYLE, FICHA_STYLE].join('').replace(/<\/?style>/g, '').replace(/@media[^{]*\{/g, '');
const plain = (selector: string): string => selector.replace(/:(focus-visible|focus|hover|active)/g, '').trim();
const rules = css
  .split('}')
  .filter((rule) => rule.includes('{'))
  .map((rule) => ({ selector: rule.slice(0, rule.indexOf('{')), body: rule.slice(rule.indexOf('{') + 1) }));
const declarations = rules
  .filter((rule) => rule.selector.split(',').some((s) => HEADER_SELECTORS.includes(plain(s))))
  .flatMap((rule) => rule.body.split(';').map((d) => ({ selector: rule.selector, prop: d.slice(0, d.indexOf(':')), value: d.slice(d.indexOf(':') + 1) })))
  .filter((d) => CARRIES_COLOR.test(d.prop));
const text = declarations.map((d) => `${d.selector}{${d.prop}:${d.value}}`);

describe('colores de las reglas que alcanzan a la cabecera', () => {
  it('ve las reglas de la marca, de la cabecera, de los enlaces y del anillo de foco global, y ninguna más', () => {
    expect(text).toEqual([
      'body{background:var(--color-bg)}',
      'body{color:var(--color-text)}',
      '.site-header{border-bottom:1px solid var(--color-border)}',
      '.brand{color:var(--color-accent)}',
      'a{color:var(--color-accent)}',
      'a{text-decoration:underline 1px}',
      'a:hover{color:var(--color-text)}',
      ':focus-visible{outline:3px solid var(--color-accent)}',
      ':focus-visible{outline-offset:2px}',
    ]);
  });
  it('ninguna lleva un color literal ni un token que no sea --color-*', () => {
    const tokens = declarations.flatMap((d) => [...d.value.matchAll(/var\((--[a-z0-9-]+)\)/g)].map((m) => String(m[1])));
    // Siete declaraciones llevan un token de color cada una; la última (la separación del anillo) no lleva ninguno.
    expect(tokens).toHaveLength(7);
    expect(tokens.filter((name) => !name.startsWith('--color-'))).toEqual([]);
    for (const d of declarations) expect(d.value).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
  });
  it('los tokens del anillo de foco, que no son de color, solo se usan en una regla y esa no alcanza a la cabecera', () => {
    const ring = rules.filter((rule) => rule.body.includes('var(--focus-ring-')).map((rule) => rule.selector);
    expect(ring).toEqual(['.source a:focus-visible,footer a:focus-visible']);
    expect(ring.flatMap((selector) => selector.split(',')).filter((s) => HEADER_SELECTORS.includes(plain(s)))).toEqual([]);
  });
  it('el token de acento es Aqua Splash', () => {
    expect(PAGE_STYLE).toContain('--color-accent:#85CED1;');
  });
});

describe('anillos de foco: el global para la cabecera y el de tokens para fichas y pie', () => {
  it('el anillo con tokens de ancho y separación es solo de los enlaces de las fichas y del pie, cada token en su propiedad', () => {
    expect(FICHA_STYLE).toContain(
      '}.source a:focus-visible,footer a:focus-visible{outline-width:var(--focus-ring-width);outline-style:solid;outline-color:var(--color-accent);outline-offset:var(--focus-ring-offset)}',
    );
    expect(FICHA_STYLE).not.toMatch(/outline:[^;}]*var\(--focus-ring/);
    expect(FICHA_STYLE.match(/focus-visible/g)).toHaveLength(2);
  });
  it('los dos anillos miden lo mismo: 3 px de ancho y 2 px de separación', () => {
    expect(FICHA_STYLE).toContain('--focus-ring-width:3px;--focus-ring-offset:2px;');
    expect(PAGE_STYLE).toContain(':focus-visible{outline:3px solid var(--color-accent);outline-offset:2px}');
  });
});
