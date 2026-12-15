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
  it('el padre directo de cada tarjeta es una rejilla de una columna con separación de token', () => {
    expect(GRID_STYLE).toContain(
      '<style>main,main>section:has(>figure),.sources{display:grid;gap:var(--space-4);grid-template-columns:minmax(0,1fr)}',
    );
  });
  it('las tarjetas conservan su caja: sin display:contents, grid-column ni nombre de clase opcional', () => {
    expect(GRID_STYLE).not.toContain('display:contents');
    expect(GRID_STYLE).not.toContain('grid-column');
    expect(GRID_STYLE).not.toContain('chart-section');
  });
  it('las dos fichas de fuentes van lado a lado desde 75rem', () => {
    expect(GRID_STYLE).toContain('@media (min-width:75rem){.sources{grid-template-columns:1fr 1fr}}</style>');
    expect(GRID_STYLE).not.toMatch(/1fr 2fr/);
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
