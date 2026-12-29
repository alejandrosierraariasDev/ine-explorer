import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { mostrarOcupados, periodoAreasHtml, type DocAreas, type Fila, type PiezasAreas, type WinAreas } from './ocupados-view.js';

// FACT-94: la lista del periodo de la página de las áreas, montada con sus datos (o sin ellos).
const fila = (periodo: string): Fila => ({ periodo, agricultura: 1, industria: 2, construccion: 3, servicios: 4 });
const FILAS = ['2024-T1', '2024-T2', '2025-T1', '2025-T2'].map(fila);
const PIEZAS: PiezasAreas = { estilo: '', marco: '', nombres: ['A', 'I', 'C', 'S'], seccion: { marco: '', script: 'd.js' } };

function montar(filas: Fila[]): { dom: JSDOM; filtros: { slug: string; periodo: string; serie: string } } {
  const dom = new JSDOM('<div id="areas-periodo"></div><div id="oc-cuerpo"></div>', { url: 'https://x/areas.html' });
  const filtros = { slug: 'espana', periodo: '', serie: '' };
  const r = { data: { datos: filas }, filas, estado: null };
  const doc: unknown = dom.window.document;
  const win: unknown = dom.window;
  mostrarOcupados(doc as DocAreas, PIEZAS, r, win as WinAreas, { vigente: () => true, filtros });
  return { dom, filtros };
}

describe('mostrarOcupados con la lista del periodo', () => {
  it('elegir un año lo escribe en la dirección y vuelve a pintar los datos con su tramo', () => {
    const { dom, filtros } = montar(FILAS);
    const doc = dom.window.document;
    const cuerpo = doc.getElementById('oc-cuerpo') as HTMLElement;
    expect(cuerpo.innerHTML).toContain('2024-T1');
    cuerpo.innerHTML = '';
    const lista = doc.getElementById('oc-periodo') as HTMLSelectElement;
    lista.value = '2025';
    lista.dispatchEvent(new dom.window.Event('change'));
    expect([filtros.periodo, dom.window.location.search]).toEqual(['2025', '?periodo=2025']);
    expect(cuerpo.innerHTML).toContain('2025-T2');
  });
  it('sin datos muestra el aviso y no pone la lista del periodo', () => {
    const { dom } = montar([]);
    const doc = dom.window.document;
    expect(doc.getElementById('areas-periodo')?.innerHTML).toBe('');
    expect(doc.querySelectorAll('[data-testid="mensaje-error"]')).toHaveLength(1);
  });
});

describe('periodoAreasHtml con «Toda la serie» elegida', () => {
  it('«Toda la serie» va una sola vez, elegida, seguida de los años', () => {
    expect(periodoAreasHtml(FILAS, '')).toBe(
      '<label class="oc-territorio">Periodo <select class="oc-select" id="oc-periodo" data-testid="filtro-periodo"><option value="" selected>Toda la serie</option><option value="2024">2024</option><option value="2025">2025</option></select></label>',
    );
  });
});
