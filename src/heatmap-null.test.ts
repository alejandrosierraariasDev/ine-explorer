import { describe, expect, it } from 'vitest';
import { heatCell, heatConclusion, heatFilter, heatGrid, heatHuecos, heatLayout, heatNum, heatTable, mountHeatmap } from './heatmap-view.js';
import type { HeatGrid, HeatNodo } from './heatmap-view.js';

// Dato no disponible: el INE (o la capa de datos) manda el trimestre con `valor: null`.
const quarters = ['2026T1', '2026T2', '2026T3', '2026T4'];
const nombres = ['Andalucía', 'Madrid, Comunidad de', 'Ceuta'];
const data = {
  territorios: nombres.map((nombre, t) => ({
    nombre,
    datos: quarters.map((periodo, i) => ({ periodo, valor: t === 1 && i === 3 ? null : 10 + t * 4 + i })),
  })),
};

describe('heatNum', () => {
  it('solo un número finito es un dato', () => {
    expect([1.5, 0, -2].map(heatNum)).toEqual([true, true, true]);
    expect([null, undefined, Number.NaN, Infinity, -Infinity, '7', {}].map(heatNum)).toEqual([false, false, false, false, false, false, false]);
  });
});

describe('valor null en la respuesta', () => {
  const g = heatGrid(data, 1000);
  it('es un hueco de la cuadrícula, no un número, y no cuenta para el mínimo ni el máximo', () => {
    expect(g.periodos).toEqual(quarters);
    expect(g.filas[1]?.valores).toEqual([14, 15, 16, undefined]);
    expect([g.min, g.max]).toEqual([10, 21]);
  });
  it('si el mismo trimestre viene dos veces, vale el que trae dato', () => {
    const doble = { territorios: [{ nombre: 'Ceuta', datos: [{ periodo: '2026T1', valor: null }, { periodo: '2026T1', valor: 3 }] }] };
    expect(heatGrid(doble).filas[0]?.valores).toEqual([3]);
  });
  it('avisa de que a Madrid le falta el último trimestre', () => {
    expect(heatHuecos(g)).toBe('<p class="notice rel-aviso" data-testid="heatmap-aviso">Dato no disponible en el INE: Madrid (T4 2026).</p>');
  });
  const conNull: HeatGrid = { periodos: ['2026T3', '2026T4'], filas: [{ nombre: 'Madrid, Comunidad de', valores: [8, null] }, { nombre: 'Ceuta', valores: [Number.NaN, 12] }], min: 8, max: 12 };
  it('el aviso, la tabla, la celda y la conclusión tratan null y NaN como «sin dato»', () => {
    expect(heatHuecos(conNull)).toBe('<p class="notice rel-aviso" data-testid="heatmap-aviso">Dato no disponible en el INE: Madrid (T4 2026); Ceuta (T3 2026).</p>');
    const tabla = heatTable(conNull);
    expect(tabla).toContain('<td data-testid="heatmap-table-cell">8 %</td><td data-testid="heatmap-table-cell">sin dato</td>');
    expect(tabla).toContain('<td data-testid="heatmap-table-cell">sin dato</td><td data-testid="heatmap-table-cell">12 %</td>');
    const L = heatLayout(640, 2, 2);
    const vacia = heatCell('Madrid', '2026T4', null, { x: 1, y: 2, L }, conNull);
    expect(vacia).toContain('data-value="" ');
    expect(vacia).toContain(' class="heat-empty"><title>sin dato</title>');
    expect(heatCell('Madrid', '2026T3', 8, { x: 1, y: 2, L }, conNull)).toContain('data-value="8" ');
    expect(heatConclusion(conNull)).toContain('más alto en <strong data-testid="conclusion-max">Ceuta</strong> (12 %) y más bajo en <strong data-testid="conclusion-min">Ceuta</strong> (12 %)');
  });
  it('el filtro no toma null como número para la leyenda', () => {
    const f = heatFilter(conNull, [0], 0, 1);
    expect([f.min, f.max]).toEqual([8, 8]);
    const solo = heatFilter(conNull, [0], 1, 1);
    expect([solo.min, solo.max]).toEqual([0, 0]);
  });
});

describe('mountHeatmap con valor null', () => {
  it('muestra el aviso al cargar y lo conserva tras filtrar', async () => {
    type Escucha = (ev?: { target?: { tagName?: string } }) => void;
    const nodo = (): HeatNodo => ({ innerHTML: '', clientWidth: 640 });
    const escuchas = new Map<string, Escucha>();
    const sel = { marcadas: [false, true, true], desde: '2', hasta: '3' };
    const filtros = {
      ...nodo(),
      addEventListener: (tipo: string, f: Escucha): void => {
        escuchas.set(tipo, f);
      },
      querySelectorAll: (s: string) => (s === 'select' ? [{ value: sel.desde }, { value: sel.hasta }] : sel.marcadas.map((checked) => ({ checked, value: '' }))),
    };
    const nodes: Record<string, HeatNodo> = { 'heat-grid': nodo(), 'heat-avisos': nodo(), 'heat-tabla': nodo(), 'heat-filtros': filtros };
    const doc = { getElementById: (id: string): HeatNodo | null => nodes[id] ?? null };
    await mountHeatmap(doc, () => Promise.resolve(data), { addEventListener: () => undefined }, () => null);
    const aviso = 'Dato no disponible en el INE: Madrid (T4 2026).';
    expect(nodes['heat-avisos']?.innerHTML).toContain(aviso);
    expect(nodes['heat-tabla']?.innerHTML).toContain('sin dato');
    (escuchas.get('click') as Escucha)({ target: { tagName: 'BUTTON' } });
    expect(nodes['heat-grid']?.innerHTML.match(/data-testid="heatmap-row"/g) ?? []).toHaveLength(2);
    expect(nodes['heat-avisos']?.innerHTML).toContain(aviso);
  });
});
