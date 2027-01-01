import { JSDOM } from 'jsdom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { abrirVista, PLAZO_PREPARAR, prepararVistas, cuenta, elegir, filtro, PLAZO_VISTA } from '../tests/vistas-dom.js';
import { readFileSync } from 'node:fs';
import { bloquearPeriodo, corregirPeriodo, leerFiltros, periodoAreasHtml, periodoValido, ponerPeriodoAreas, type Fila, type WinAreas } from './ocupados-view.js';

beforeAll(prepararVistas, PLAZO_PREPARAR);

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
  }, PLAZO_VISTA);
  it('un periodo de la dirección que no existe abre con «Toda la serie»; uno válido, con él', async () => {
    for (const [search, valor] of [['?periodo=valor-inexistente', ''], ['?periodo=%%%', ''], ['?periodo=2025&territorio=Madrid', '2025']] as const) {
      const v = await abrirVista('/areas.html', search, lista);
      expect(filtro(v.doc, 'filtro-periodo').value, search).toBe(valor);
      expect(cuenta(v.doc, 'mensaje-error')).toBe(0);
    }
  }, PLAZO_VISTA);
  it('cambiar el tramo en el gráfico («Ver todos los trimestres») vuelve a poner la lista con el periodo nuevo', async () => {
    const v = await abrirVista('/areas.html', '?periodo=2025', lista);
    expect(filtro(v.doc, 'filtro-periodo').value).toBe('2025');
    (v.doc.querySelector('[data-testid="tramo-ver-todos"]') as HTMLButtonElement).click();
    expect(filtro(v.doc, 'filtro-periodo').value).toBe('');
    expect(new URLSearchParams(v.dom.window.location.search).get('periodo')).toBeNull();
  }, PLAZO_VISTA);
});

const win = (search: string): { w: WinAreas; urls: string[] } => {
  const urls: string[] = [];
  const location = { pathname: '/areas.html', search, hash: '' };
  const w = { location, history: { pushState: (_e: unknown, _t: string, u: string) => urls.push(u) }, document: { title: '' } } as unknown as WinAreas;
  return { w, urls };
};

describe('lista del periodo de las áreas al cambiar de territorio', () => {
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
  }, PLAZO_VISTA);
});

// Un territorio cuyos trimestres son todos de un año: ese año es toda su serie, pero sigue siendo el periodo de la dirección.
const UN_ANIO = ['2026-T1', '2026-T2', '2026-T3'].map(fila);
const espana = JSON.parse(readFileSync(new URL('../public/data/ocupados-sector/espana.json', import.meta.url), 'utf8')) as { datos: Array<{ periodo: string }> };
const cataluna = { ...espana, territorio: 'Cataluña', datos: espana.datos.filter((d) => d.periodo.startsWith('2026')) };

describe('periodo de la dirección cuando un año es toda la serie', () => {
  it('periodoValido conserva un año de la lista, un tramo válido y quita lo que no existe', () => {
    expect(periodoValido(UN_ANIO, '2026')).toBe('2026');
    expect(periodoValido(FILAS, '2025')).toBe('2025');
    expect(periodoValido(FILAS, '2024T2-2025T1')).toBe('2024T2-2025T1');
    expect(periodoValido(UN_ANIO, '2026T1-2026T3')).toBe('');
    expect([periodoValido(FILAS, 'valor-inexistente'), periodoValido(FILAS, '%%%'), periodoValido(FILAS, '')]).toEqual(['', '', '']);
  });
  it('corregirPeriodo no quita de la dirección el año que es toda la serie del territorio', () => {
    const { w, urls } = win('?territorio=Cataluña&periodo=2026');
    const filtros = { slug: 'cataluna', periodo: '2026', serie: '' };
    corregirPeriodo(w, UN_ANIO, filtros);
    expect([filtros.periodo, urls.length]).toEqual(['2026', 0]);
  });
  it('la página abierta con ese territorio y ese año los muestra los dos, sin error', async () => {
    const v = await abrirVista('/areas.html', '?territorio=Catalu%C3%B1a&periodo=2026', lista, { 'data/ocupados-sector/cataluna.json': cataluna });
    expect(filtro(v.doc, 'filtro-territorio').value).toBe('cataluna');
    expect(filtro(v.doc, 'filtro-periodo').value).toBe('2026');
    expect(v.dom.window.location.search).toBe('?territorio=Catalu%C3%B1a&periodo=2026');
    expect(cuenta(v.doc, 'mensaje-error')).toBe(0);
  }, PLAZO_VISTA);
});
