import { describe, expect, it } from 'vitest';
import { GRID_STYLE, PAGE_STYLE, renderPage } from './render.js';

const rules = GRID_STYLE.replace(/<\/?style>/g, '');
const tokenPx = (name: string): number => Number(new RegExp(`:root\\{[^}]*${name}:(\\d+)px`).exec(PAGE_STYLE)?.[1]);

describe('rejilla de tarjetas', () => {
  it('es exactamente la hoja medida: sección en filas, gráfico y nota a fila entera, fuentes y tabla a medias', () => {
    expect(GRID_STYLE).toBe(
      '<style>.phrase+section{display:flex;flex-flow:wrap;gap:var(--space-4)}' +
        'figure,figure~p,.sources{flex:100%;min-width:0}' +
        '.sources{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,20em),1fr));gap:var(--space-4)}' +
        '.sources .source,.sources+div{margin:0}' +
        'p a{display:inline-block}</style>',
    );
  });
  it('separa las tarjetas con un token de espaciado, sin px literales', () => {
    expect(rules).toContain('.phrase+section{display:flex;flex-flow:wrap;gap:var(--space-4)}');
    expect(rules.match(/gap:/g)).toHaveLength(2);
    expect(rules).not.toMatch(/\dpx/);
    expect(rules).not.toMatch(/(gap|margin|padding)[a-z-]*:[^;}]*\d(px|r?em|%)/);
  });
  it('el token de separación está en :root y es múltiplo de 4 px', () => {
    expect(tokenPx('--space-4')).toBe(16);
    expect(tokenPx('--space-4') % 4).toBe(0);
  });
  it('la cifra clave se separa del gráfico con márgenes de token, también múltiplos de 4 px', () => {
    expect(PAGE_STYLE).toContain('section{padding-block:var(--space-6)}');
    expect(PAGE_STYLE).toMatch(/\.phrase\{[^}]*margin-block:var\(--space-4\)\}/);
    expect(tokenPx('--space-6') % 4).toBe(0);
    expect(tokenPx('--space-6')).toBeGreaterThan(0);
  });
  it('no reordena visualmente: sin order, grid-area, posiciones explícitas, *-reverse ni display:contents', () => {
    expect(rules).not.toMatch(/order:|grid-area|grid-row|grid-column|reverse|position:|float:|contents/);
    expect(renderPage('x', '<svg></svg>')).not.toMatch(/tabindex="[1-9]/);
  });
  it('tabla y fuentes ocupan fila entera, las fichas se reparten en columnas iguales sin media query', () => {
    expect(rules).toContain('.sources{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,20em),1fr))');
    expect(rules).toContain('.sources .source,.sources+div{margin:0}');
    expect(rules).not.toContain('@media');
  });
  it('gana a los márgenes de la tarjeta de la tabla, que la hoja general declara después', () => {
    // .sources+div pesa más que .table-card, así que el orden de los bloques no decide.
    expect(PAGE_STYLE).toMatch(/\.table-card\{[^}]*margin-block:var\(--space-4\)/);
    expect(rules).not.toContain('.table-card');
  });
  it('no nombra la clase de la sección del gráfico: la portada sin gráfico no puede contenerla', () => {
    expect(GRID_STYLE).not.toContain('chart-section');
    expect(renderPage('x')).not.toContain('chart-section');
  });
  it('los enlaces de la nota de la fuente bajan enteros de línea', () => {
    expect(rules.endsWith('}p a{display:inline-block}')).toBe(true);
  });
});

describe('forma de la hoja de la rejilla', () => {
  it('no usa el selector universal: encarece el cálculo de estilos de toda la portada', () => {
    expect(rules).not.toContain('*');
  });
  it('no convierte main en contenedor flexible: cada contenedor añadido encarece la maquetación', () => {
    expect(rules).not.toContain('main');
    expect(rules.match(/display:flex/g)).toHaveLength(1);
  });
  it('es un único bloque de estilo y va antes de la hoja general en la portada', () => {
    expect(GRID_STYLE.match(/<style>/g)).toHaveLength(1);
    expect(GRID_STYLE.match(/<\/style>/g)).toHaveLength(1);
    const html = renderPage('x');
    expect(html).toContain(`</title>${GRID_STYLE}${PAGE_STYLE}`);
    expect(html.split(GRID_STYLE)).toHaveLength(2);
  });
});
