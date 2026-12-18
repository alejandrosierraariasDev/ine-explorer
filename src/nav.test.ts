import { describe, expect, it } from 'vitest';
import { NAV, PAGE_STYLE, renderPage } from './render.js';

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
