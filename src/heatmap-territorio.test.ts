import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { heatAplicar, heatConectar, heatConTerritorio, heatControls, heatDesdeUrl, heatFilas, heatGrid, heatGuardar, heatLeerSel, heatMensaje, mountHeatmap } from './heatmap-view.js';
import type { HeatDoc, HeatFiltros, HeatWin } from './heatmap-view.js';

// FACT-94: en la página propia de la cuadrícula (la que tiene #vista-calor), una lista de territorio («Todos» o uno) que va
// a la dirección como `territorio`; las listas de trimestres llevan el código de trimestre como valor, y cada cambio se
// escribe en la dirección aunque el filtro no valga.
const P = ['2025T1', '2025T2', '2025T3', '2025T4'];
const full = heatGrid({ territorios: ['Andalucía', 'Madrid, Comunidad de', 'Ceuta'].map((nombre, t) => ({ nombre, datos: P.map((periodo, i) => ({ periodo, valor: t * 10 + i })) })) }, 1000);

function win(search: string): { w: HeatWin; urls: string[] } {
  const urls: string[] = [];
  return { urls, w: { addEventListener: () => undefined, location: { pathname: '/calor.html', search, hash: '' }, history: { pushState: (_s, _t, u) => urls.push(u) } } };
}

describe('lista de territorio de la cuadrícula', () => {
  it('heatControls la pone con «Todos» y un territorio por fila, con el elegido marcado', () => {
    expect(heatControls(full, 0, 3, undefined, 'Madrid')).toContain(
      '<label>Territorio <select data-testid="filtro-territorio"><option value="">Todos</option><option value="Andalucía">Andalucía</option><option value="Madrid" selected>Madrid</option><option value="Ceuta">Ceuta</option></select></label><button',
    );
    expect(heatControls(full, 0, 3, undefined, '')).toContain('<option value="" selected>Todos</option>');
    expect(heatControls(full, 1, 2)).toContain('<option value="2025T2" selected>T2 2025</option>');
  });
  it('heatLeerSel convierte los códigos en posiciones y lee el territorio de la tercera lista', () => {
    const caja = (listas: string[]): HeatFiltros => ({ innerHTML: '', addEventListener: vi.fn(), querySelectorAll: (s: string) => (s === 'select' ? listas.map((value) => ({ value })) : [{ checked: true, value: '' }]) });
    expect(heatLeerSel(caja(['2025T2', '2025T4', 'Ceuta']), P)).toEqual({ idx: [0], desde: 1, hasta: 3, territorio: 'Ceuta' });
    expect(heatLeerSel(caja(['2025T1', 'x', '']), P)).toEqual({ idx: [0], desde: 0, hasta: -1, territorio: '' });
    expect('territorio' in heatLeerSel(caja(['2025T1', '2025T2']), P)).toBe(false);
  });
  it('heatFilas: el territorio elegido manda sobre las casillas; «Todos» o ninguno deja las casillas', () => {
    expect(heatFilas(full, { idx: [0, 2], desde: 0, hasta: 1, territorio: 'Ceuta' })).toEqual([2]);
    expect(heatFilas(full, { idx: [0, 2], desde: 0, hasta: 1, territorio: '' })).toEqual([0, 2]);
    expect(heatFilas(full, { idx: [1], desde: 0, hasta: 1 })).toEqual([1]);
    expect(heatFilas(full, { idx: [1, 2], desde: 0, hasta: 1, territorio: 'Andalucía' })).toEqual([0]);
  });
  it('heatAplicar: con el inicio después del fin dibuja el tramo entre los dos', () => {
    const g = heatAplicar(full, { idx: [0, 1, 2], desde: 3, hasta: 1, territorio: 'Madrid' });
    expect(g.periodos).toEqual(['2025T2', '2025T3', '2025T4']);
    expect(g.filas.map((f) => f.nombre)).toEqual(['Madrid, Comunidad de']);
    expect(heatAplicar(full, { idx: [0], desde: 1, hasta: 2 }).periodos).toEqual(['2025T2', '2025T3']);
  });
  it('heatMensaje: sin casillas pero con un territorio elegido, vale', () => {
    expect(heatMensaje({ idx: [], desde: 0, hasta: 1, territorio: 'Ceuta' })).toBe('');
    expect(heatMensaje({ idx: [], desde: 0, hasta: 1, territorio: '' })).toBe('Elige al menos 1 territorio.');
  });
});

describe('territorio de la cuadrícula en la dirección', () => {
  it('heatDesdeUrl lo lee solo con la lista; uno que no existe (o mal formado) es «Todos» y no toca el resto', () => {
    expect(heatDesdeUrl('?territorio=Ceuta&paro_desde=2025T2', full, true)).toEqual({ idx: [0, 1, 2], desde: 1, hasta: 3, territorio: 'Ceuta' });
    expect(heatDesdeUrl('?territorio=territorio-inexistente&paro_desde=2025T2', full, true)).toEqual({ idx: [0, 1, 2], desde: 1, hasta: 3, territorio: '' });
    expect(heatDesdeUrl('?territorio=%%%&paro_hasta=valor-inexistente', full, true)).toEqual({ idx: [0, 1, 2], desde: 0, hasta: 3, territorio: '' });
    expect(heatDesdeUrl('?territorio=Ceuta', full)).toEqual({ idx: [0, 1, 2], desde: 0, hasta: 3 });
  });
  it('heatGuardar escribe el territorio elegido, lo quita con «Todos» y sin la lista no lo toca', () => {
    const a = win('?territorio=Madrid&x=1');
    heatGuardar(a.w, full, { idx: [0, 1, 2], desde: 0, hasta: 1, territorio: 'Ceuta' });
    heatGuardar(a.w, full, { idx: [0, 1, 2], desde: 0, hasta: 1, territorio: '' });
    heatGuardar(a.w, full, { idx: [0, 1, 2], desde: 0, hasta: 1 });
    expect(a.urls).toEqual([
      '/calor.html?territorio=Ceuta&x=1&paro_desde=2025T1&paro_hasta=2025T2',
      '/calor.html?x=1&paro_desde=2025T1&paro_hasta=2025T2',
      '/calor.html?territorio=Madrid&x=1&paro_desde=2025T1&paro_hasta=2025T2',
    ]);
  });
  it('heatConTerritorio: solo la página con #vista-calor', () => {
    expect(heatConTerritorio(new JSDOM('<div id="vista-calor"></div>').window.document as unknown as HeatDoc)).toBe(true);
    expect(heatConTerritorio(new JSDOM('<div id="relaciones"></div>').window.document as unknown as HeatDoc)).toBe(false);
  });
});

describe('cuadrícula de la página propia con un DOM real', () => {
  const pagina = (): Document => new JSDOM('<body><section id="vista-calor"><div id="heat-filtros"></div><p id="heat-mensaje" hidden></p><div id="heat-grid"></div></section></body>').window.document;
  it('elegir un territorio lo escribe en la dirección y deja solo su fila', async () => {
    const doc = pagina();
    const { w, urls } = win('?territorio=territorio-inexistente');
    await mountHeatmap(doc, () => Promise.resolve({ territorios: full.filas.map((f) => ({ nombre: f.nombre, datos: P.map((periodo, i) => ({ periodo, valor: f.valores[i] })) })) }), w, () => null);
    const lista = doc.querySelector('[data-testid="filtro-territorio"]') as HTMLSelectElement;
    expect(lista.value).toBe('');
    expect(doc.querySelectorAll('[data-testid="heatmap-row"]')).toHaveLength(3);
    lista.value = 'Madrid';
    lista.dispatchEvent(new doc.defaultView!.Event('change', { bubbles: true }));
    expect(urls).toEqual(['/calor.html?territorio=Madrid&paro_desde=2025T1&paro_hasta=2025T4']);
    expect(doc.querySelectorAll('[data-testid="heatmap-row"]')).toHaveLength(1);
  });
  it('un tramo que no vale se escribe igualmente, avisa y conserva la cuadrícula', () => {
    const doc = pagina();
    const { w, urls } = win('');
    const aplica = vi.fn();
    heatConectar(doc, full, aplica, w);
    const hasta = doc.querySelector('[data-testid="filtro-tramo"]') as HTMLSelectElement;
    hasta.value = '2025T1';
    (doc.querySelector('[data-testid="filtro-periodo"]') as HTMLSelectElement).value = '2025T3';
    hasta.dispatchEvent(new doc.defaultView!.Event('change', { bubbles: true }));
    expect(urls).toEqual(['/calor.html?paro_desde=2025T3&paro_hasta=2025T1']);
    expect(aplica).not.toHaveBeenCalled();
    expect((doc.getElementById('heat-mensaje') as HTMLElement).hidden).toBe(false);
  });
});
