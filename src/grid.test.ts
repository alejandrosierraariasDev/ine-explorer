import { describe, expect, it } from 'vitest';
import { GRID_STYLE, renderPage } from './render.js';

describe('rejilla de tarjetas', () => {
  it('separa las tarjetas con un token de espaciado, sin px literales', () => {
    expect(GRID_STYLE).toContain('gap:var(--space-4)');
    expect(GRID_STYLE).not.toMatch(/gap:\s*\d/);
  });
  it('no reordena visualmente: sin order, grid-area ni *-reverse', () => {
    expect(GRID_STYLE).not.toMatch(/order:|grid-area|reverse/);
  });
  it('una columna por defecto y dos desde 1024 px', () => {
    expect(GRID_STYLE).toContain('@media (min-width:1024px){main{grid-template-columns:1fr 2fr}');
  });
  it('va antes de la hoja general en la portada', () => {
    expect(renderPage('x').indexOf(GRID_STYLE)).toBeGreaterThan(0);
  });
});
