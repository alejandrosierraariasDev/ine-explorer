import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { abrirVista, cuenta, elegir, filtro } from '../tests/vistas-dom.js';
import { bloquearPeriodo, corregirPeriodo, leerFiltros, periodoAreasHtml, ponerPeriodoAreas, type Fila, type WinAreas } from './ocupados-view.js';

// FACT-94: la página propia de las áreas apiladas (areas.html) tiene, además del territorio, la lista del periodo: «Toda la
// serie» o un año; se escribe en la dirección como `periodo` y uno que no existe abre con «Toda la serie», sin error.
const fila = (periodo: string): Fila => ({ periodo, agricultura: 1, industria: 2, construccion: 3, servicios: 4 });
const FILAS = ['2024-T1', '2024-T2', '2025-T1', '2025-T2', '2026-T1'].map(fila);
const lista = (doc: Document): boolean => doc.querySelectorAll('[data-testid="filtro-periodo"] option').length > 1 && doc.querySelector('[data-testid="filtro-territorio"]') !== null;

describe('lista del periodo de las áreas', () => {
  it('«Toda la serie» y los años con al menos dos trimestres; el elegido marcado', () => {
    expect(periodoAreasHtml(FILAS, '2025')).toBe(
      '<label class="oc-territorio">Periodo <select class="oc-select" id="oc-periodo" data-testid="filtro-periodo"><option value="">Toda la serie</option><option value="2024">2024</option><option value="2025" selected>2025</option></select></label>',
    );
  });
  it('un tramo que no es un año va como una opción más, elegida', () => {
    const html = periodoAreasHtml(FILAS, '2024T2-2025T1');
    expect(html).toContain('<option value="">Toda la serie</option>');
    expect(html).toContain('<option value="2024T2-2025T1" selected>2024T2-2025T1</option></select>');
    expect(periodoAreasHtml(FILAS, '')).toContain('<option value="" selected>Toda la serie</option><option value="2024">');
  });
  it('sin su hueco (portada y «Relaciones») no pone nada', () => {
    const doc = new JSDOM('<div id="otro"></div>').window.document;
    ponerPeriodoAreas(doc, FILAS, '', () => undefined);
    expect(doc.querySelector('[data-testid="filtro-periodo"]')).toBeNull();
  });
  it('en su hueco, elegir avisa con el periodo elegido', () => {
    const dom = new JSDOM('<div id="areas-periodo"></div>');
    const elegidos: string[] = [];
    ponerPeriodoAreas(dom.window.document, FILAS, '2024', (p) => elegidos.push(p));
    const sel = dom.window.document.querySelector('select') as HTMLSelectElement;
    expect(sel.value).toBe('2024');
    sel.value = '2025';
    sel.dispatchEvent(new dom.window.Event('change'));
    expect(elegidos).toEqual(['2025']);
  });
  it('el territorio de la dirección vale por su nombre y por el valor de su opción', () => {
    const t = [{ nombre: 'España', slug: 'espana' }, { nombre: 'Andalucía', slug: 'andalucia' }];
    const de = (search: string): string => leerFiltros({ location: { search } } as unknown as WinAreas, t).slug;
    expect([de('?territorio=andalucia'), de('?territorio=Andalucía'), de('?territorio=territorio-inexistente'), de('?territorio=%%%')]).toEqual(['andalucia', 'andalucia', 'espana', 'espana']);
  });
});

describe('página de las áreas con su lista del periodo', () => {
  it('elegir un año lo escribe en la dirección y lo conserva; volver a «Toda la serie» lo quita', async () => {
    const v = await abrirVista('/areas.html', '', lista);
    expect(filtro(v.doc, 'filtro-periodo').value).toBe('');
    elegir(v, 'filtro-periodo', '2025');
    expect(v.dom.window.location.search).toBe('?periodo=2025');
    expect(filtro(v.doc, 'filtro-periodo').value).toBe('2025');
    elegir(v, 'filtro-periodo', '');
    expect(v.dom.window.location.search).toBe('');
    expect(cuenta(v.doc, 'mensaje-error')).toBe(0);
  });
  it('un periodo de la dirección que no existe abre con «Toda la serie»; uno válido, con él', async () => {
    for (const [search, valor] of [['?periodo=valor-inexistente', ''], ['?periodo=%%%', ''], ['?periodo=2025&territorio=Madrid', '2025']] as const) {
      const v = await abrirVista('/areas.html', search, lista);
      expect(filtro(v.doc, 'filtro-periodo').value, search).toBe(valor);
      expect(cuenta(v.doc, 'mensaje-error')).toBe(0);
    }
  });
  it('cambiar el tramo en el gráfico («Ver todos los trimestres») vuelve a poner la lista con el periodo nuevo', async () => {
    const v = await abrirVista('/areas.html', '?periodo=2025', lista);
    expect(filtro(v.doc, 'filtro-periodo').value).toBe('2025');
    (v.doc.querySelector('[data-testid="tramo-ver-todos"]') as HTMLButtonElement).click();
    expect(filtro(v.doc, 'filtro-periodo').value).toBe('');
    expect(new URLSearchParams(v.dom.window.location.search).get('periodo')).toBeNull();
  });
});

describe('lista del periodo de las áreas al cambiar de territorio', () => {
  const win = (search: string): { w: WinAreas; urls: string[] } => {
    const urls: string[] = [];
    const location = { pathname: '/areas.html', search, hash: '' };
    const w = { location, history: { pushState: (_e: unknown, _t: string, u: string) => urls.push(u) }, document: { title: '' } } as unknown as WinAreas;
    return { w, urls };
  };
  it('bloquearPeriodo deshabilita la lista; sin lista no hace nada', () => {
    const doc = new JSDOM('<div id="areas-periodo"></div>').window.document;
    ponerPeriodoAreas(doc, FILAS, '2024', () => undefined);
    bloquearPeriodo(doc);
    expect((doc.getElementById('oc-periodo') as HTMLSelectElement).disabled).toBe(true);
    const vacio = new JSDOM('<div></div>').window.document;
    bloquearPeriodo(vacio);
    expect(vacio.body.innerHTML).toBe('<div></div>');
  });
  it('corregirPeriodo pasa a «Toda la serie» un año que el territorio no tiene y lo quita de la dirección', () => {
    const { w, urls } = win('?territorio=Madrid&periodo=2022');
    const filtros = { slug: 'madrid', periodo: '2022', serie: '' };
    corregirPeriodo(w, FILAS, filtros);
    expect(filtros.periodo).toBe('');
    expect(urls).toEqual(['/areas.html?territorio=Madrid']);
  });
  it('corregirPeriodo deja el periodo válido (año o tramo) y no toca la dirección; sin datos tampoco', () => {
    for (const periodo of ['2025', '2024T2-2025T1', '']) {
      const { w, urls } = win(`?periodo=${periodo}`);
      const filtros = { slug: 'espana', periodo, serie: '' };
      corregirPeriodo(w, FILAS, filtros);
      expect([filtros.periodo, urls.length]).toEqual([periodo, 0]);
    }
    const { w, urls } = win('?periodo=2022');
    const filtros = { slug: 'madrid', periodo: '2022', serie: '' };
    corregirPeriodo(w, [], filtros);
    expect([filtros.periodo, urls.length]).toEqual(['2022', 0]);
  });
  it('en la página, la lista queda bloqueada mientras llegan los datos del territorio y luego conserva el año', async () => {
    const v = await abrirVista('/areas.html', '?periodo=2025', lista);
    elegir(v, 'filtro-territorio', 'cataluna');
    expect(filtro(v.doc, 'filtro-periodo').disabled).toBe(true);
    await vi.waitFor(() => expect(filtro(v.doc, 'filtro-periodo').disabled).toBe(false), { timeout: 2000, interval: 10 });
    expect(filtro(v.doc, 'filtro-periodo').value).toBe('2025');
    expect(new URLSearchParams(v.dom.window.location.search).get('periodo')).toBe('2025');
    expect(cuenta(v.doc, 'mensaje-error')).toBe(0);
  });
});
