import { describe, expect, it } from 'vitest';
import { GRID_STYLE, PAGE_STYLE, renderPage } from './render.js';

describe('rejilla de tarjetas', () => {
  it('separa las tarjetas con un token de espaciado, sin px literales', () => {
    expect(GRID_STYLE).toContain('gap:var(--space-4)');
    expect(GRID_STYLE).not.toMatch(/gap:\s*\d/);
  });
  it('no reordena visualmente: sin order, grid-area ni *-reverse', () => {
    expect(GRID_STYLE).not.toMatch(/order:|grid-area|reverse/);
  });
  it('el bloque base es flex con separación de token', () => {
    expect(GRID_STYLE).toContain(
      '<style>main,.phrase~*{display:flex;flex-flow:wrap;gap:var(--space-4)}main>*,main>*>*{flex:100%;min-width:0}a{',
    );
  });
  it('sin display:contents, grid-column, grid-area, order ni chart-section', () => {
    expect(GRID_STYLE).not.toContain('display:contents');
    expect(GRID_STYLE).not.toContain('grid-column');
    expect(GRID_STYLE).not.toContain('grid-area');
    expect(GRID_STYLE).not.toContain('order:');
    expect(GRID_STYLE).not.toContain('reverse');
    expect(GRID_STYLE).not.toContain('chart-section');
  });
  it('fuentes y tabla se reparten una fila desde 75rem', () => {
    expect(GRID_STYLE).toContain('}@media(width>=75rem){.sources,.sources+div{flex:1;margin:0}}</style>');
  });
  it('ningún enlace se parte entre líneas: baja entero a la siguiente', () => {
    expect(GRID_STYLE).toContain('min-width:0}a{display:inline-block}@media(');
  });
  it('el token de separación está en :root y es múltiplo de 4 px', () => {
    const px = /:root\{[^}]*--space-4:(\d+)px/.exec(PAGE_STYLE)?.[1];
    expect(Number(px) % 4).toBe(0);
    expect(Number(px)).toBeGreaterThan(0);
  });
  it('va antes de la hoja general en la portada', () => {
    const html = renderPage('x');
    expect(html.indexOf(GRID_STYLE)).toBeGreaterThan(0);
    expect(html.indexOf(GRID_STYLE)).toBeLessThan(html.indexOf(PAGE_STYLE));
  });
});
