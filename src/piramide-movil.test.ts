import { describe, expect, it } from 'vitest';
import { PIRAMIDE_STYLE } from './piramide-page.js';

// La tabla de la pirámide se lee en móvil y el recuadro de detalle vacío no deja un hueco en blanco.
describe('hoja de la pirámide: tabla legible en móvil y detalle sin hueco vacío', () => {
  it('las cifras no se parten: sin cortes dentro de las celdas, cabeceras solo por espacios', () => {
    expect(PIRAMIDE_STYLE).toContain('.pir-tabla th,.pir-tabla td{white-space:nowrap;overflow-wrap:normal;padding-inline:var(--space-1)}');
    expect(PIRAMIDE_STYLE).toContain('.pir-tabla thead th{white-space:normal;min-width:4.5em}');
  });

  it('en móvil la tabla mantiene el tamaño base de la escala y fija la columna del grupo de edad al desplazarse', () => {
    expect(PIRAMIDE_STYLE).toContain(':root{--pir-tabla-font:var(--font-size-base)}');
    expect(PIRAMIDE_STYLE).not.toContain('.875rem');
    expect(PIRAMIDE_STYLE).toContain('.pir-tabla{font-size:var(--pir-tabla-font)}');
    expect(PIRAMIDE_STYLE).toContain('.pir-tabla tbody th,.pir-tabla thead th:first-child{position:sticky;left:0;z-index:1;min-width:0;background:var(--color-table-head)}');
    expect(PIRAMIDE_STYLE).toContain('@media (min-width:640px){.pir-tabla{font-size:var(--pir-font)}.pir-tabla th,.pir-tabla td{padding-inline:var(--space-2)}}');
  });

  it('el recuadro de detalle no ocupa sitio mientras está vacío y aparece debajo de la pirámide', () => {
    expect(PIRAMIDE_STYLE).toContain('[data-testid="population-pyramid"]{display:flex;flex-direction:column;min-width:0}');
    expect(PIRAMIDE_STYLE).toContain('.pir-detalle{order:1;margin-top:var(--space-4)}.pir-detalle:empty{min-height:0;margin:var(--space-0);padding:var(--space-0);border:0}');
  });

  it('las reglas nuevas van después de las que sustituyen, para que manden en la cascada', () => {
    expect(PIRAMIDE_STYLE.indexOf('.pir-detalle:empty')).toBeGreaterThan(PIRAMIDE_STYLE.indexOf('.pir-detalle{min-height'));
    expect(PIRAMIDE_STYLE.indexOf('.pir-tabla{font-size:var(--pir-tabla-font)}')).toBeGreaterThan(PIRAMIDE_STYLE.indexOf('.pir-tabla{width:100%'));
  });
});
