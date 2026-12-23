import { describe, expect, it, vi } from 'vitest';
import {
  HEAT_FUNCTIONS,
  HEAT_LOADER,
  heatCell,
  heatColor,
  heatEsc,
  heatGrid,
  heatHead,
  heatHtml,
  heatLegend,
  heatRow,
  heatValue,
  isQuarter,
  lastQuarters,
  mountHeatmap,
  type HeatGrid,
  type HeatNodo,
} from './heatmap-view.js';

const quarters = (n: number): string[] => Array.from({ length: n }, (_, i) => `${2023 + Math.floor((i + 2) / 4)}T${((i + 2) % 4) + 1}`);
const response = (names: string[], n: number): unknown => ({
  territorios: names.map((nombre, t) => ({ codigo: `c${t}`, nombre, datos: quarters(n).map((periodo, i) => ({ periodo, valor: t * 10 + i + 0.5 })) })),
});

describe('trimestres', () => {
  it('solo acepta AAAATn con n de 1 a 4', () => {
    for (const ok of ['2026T1', '2026T4']) expect(isQuarter(ok)).toBe(true);
    for (const bad of ['2026T0', '2026T5', '2026-03', 'x2026T1', '2026T1x', '026T1', 2026, null, undefined]) expect(isQuarter(bad)).toBe(false);
  });
  it('lastQuarters devuelve los n más recientes, ordenados, sin repetir y sin periodos que no son trimestres', () => {
    const t = [{ datos: [{ periodo: '2025T2' }, { periodo: '2024T4' }, { periodo: '2025-01' }] }, { datos: [{ periodo: '2025T3' }, { periodo: '2025T2' }] }];
    expect(lastQuarters(t, 2)).toEqual(['2025T2', '2025T3']);
    expect(lastQuarters(t, 10)).toEqual(['2024T4', '2025T2', '2025T3']);
  });
});

describe('heatGrid', () => {
  it('toma los 12 últimos trimestres y calcula el mínimo y el máximo solo de lo mostrado', () => {
    const g = heatGrid(response(['A', 'B'], 15));
    expect(g.periodos).toEqual(quarters(15).slice(3));
    expect(g.periodos).toHaveLength(12);
    expect(g.filas.map((f) => f.nombre)).toEqual(['A', 'B']);
    expect(g.filas[0]?.valores).toHaveLength(12);
    expect(g.filas[0]?.valores[0]).toBe(3.5);
    expect(g.min).toBe(3.5);
    expect(g.max).toBe(10 + 14 + 0.5);
  });
  it('un valor ausente o no numérico queda sin dato y no cuenta para el mínimo', () => {
    const data = { territorios: [{ nombre: 'A', datos: [{ periodo: '2026T1', valor: 5 }, { periodo: '2026T2', valor: 'x' }, { periodo: '2026T3', valor: Infinity }] }, { nombre: 'B', datos: [{ periodo: '2026T1', valor: 9 }] }] };
    const g = heatGrid(data);
    expect(g.filas[0]?.valores).toEqual([5, undefined, undefined]);
    expect(g.filas[1]?.valores).toEqual([9, undefined, undefined]);
    expect([g.min, g.max]).toEqual([5, 9]);
  });
  it('un territorio sin lista de datos queda sin celdas con dato', () => {
    const g = heatGrid({ territorios: [{ nombre: 'A', datos: [{ periodo: '2026T1', valor: 5 }] }, { nombre: 'B' }] });
    expect(g.filas[1]?.valores).toEqual([undefined]);
  });
  it('rechaza lo que no es una respuesta con territorios y tasas', () => {
    for (const bad of [null, undefined, {}, { territorios: [] }, { territorios: 'x' }, { territorios: [{ nombre: 'A', datos: [] }] }, { territorios: [{ nombre: 'A', datos: [{ periodo: '2026-01', valor: 1 }] }] }]) {
      expect(() => heatGrid(bad)).toThrow();
    }
  });
  it('respeta el número de trimestres pedido', () => {
    expect(heatGrid(response(['A'], 15), 5).periodos).toHaveLength(5);
  });
});

describe('piezas de la cuadrícula', () => {
  const g: HeatGrid = { periodos: ['2025T4', '2026T1'], filas: [{ nombre: 'Aragón & <Co>', valores: [4, undefined] }], min: 4, max: 8 };

  it('escapa el texto', () => {
    expect(heatEsc('a&b<c>"d"')).toBe('a&amp;b&lt;c&gt;&quot;d&quot;');
  });
  it('el color va del 10 % al 90 % entre el mínimo y el máximo, y al 50 % si son iguales', () => {
    expect(heatColor(4, 4, 8)).toBe('color-mix(in srgb, var(--color-series-ipc) 10%, var(--color-surface))');
    expect(heatColor(8, 4, 8)).toBe('color-mix(in srgb, var(--color-series-ipc) 90%, var(--color-surface))');
    expect(heatColor(6, 4, 8)).toContain(' 50%,');
    expect(heatColor(3, 3, 3)).toContain(' 50%,');
  });
  it('el valor lleva punto decimal y %', () => {
    expect(heatValue(12.34)).toBe('12.34 %');
  });
  it('la celda lleva territorio, trimestre y valor', () => {
    const c = heatCell('Ceuta', '2026T3', 12.34, 4, 20);
    expect(c).toContain('data-testid="heatmap-cell"');
    expect(c).toContain('data-territory="Ceuta"');
    expect(c).toContain('data-period="2026T3"');
    expect(c).toContain('data-value="12.34"');
    expect(c).toContain('title="Ceuta, 2026T3: 12.34 %"');
    expect(c).toContain(`style="background:${heatColor(12.34, 4, 20)}"`);
  });
  it('la celda sin dato no lleva color ni valor', () => {
    const c = heatCell('Ceuta', '2026T3', undefined, 4, 20);
    expect(c).toContain('data-value=""');
    expect(c).toContain('sin dato');
    expect(c).not.toContain('style=');
  });
  it('la fila trae el nombre escapado y una celda por trimestre', () => {
    const r = heatRow(g.filas[0]!, g);
    expect(r).toContain('data-testid="heatmap-row"');
    expect(r).toContain('<span class="heat-label" title="Aragón &amp; &lt;Co&gt;">Aragón &amp; &lt;Co&gt;</span>');
    expect(r.match(/data-testid="heatmap-cell"/g)).toHaveLength(2);
    expect(r).toContain('data-period="2025T4"');
    expect(r).toContain('data-period="2026T1"');
  });
});

describe('cabecera, cuadrícula y leyenda', () => {
  const g: HeatGrid = { periodos: ['2025T4', '2026T1'], filas: [{ nombre: 'Aragón & <Co>', valores: [4, undefined] }], min: 4, max: 8 };

  it('la cabecera pone el año solo en los primeros trimestres', () => {
    const h = heatHead(['2025T4', '2026T1']);
    expect(h).toContain('<span class="heat-col" title="2025T4"></span>');
    expect(h).toContain('<span class="heat-col" title="2026T1">2026</span>');
    expect(h).toContain('aria-hidden="true"');
  });
  it('la cuadrícula tiene su marca, su nombre accesible y la cabecera antes de las filas', () => {
    const h = heatHtml(g);
    expect(h).toContain('data-testid="heatmap" role="img" aria-label="Tasa de paro por comunidad autónoma, del 2025T4 al 2026T1"');
    expect(h.indexOf('heat-head')).toBeLessThan(h.indexOf('heatmap-row'));
  });
  it('la leyenda trae el mínimo y el máximo mostrados', () => {
    const l = heatLegend(g);
    expect(l).toContain('data-testid="heatmap-legend"');
    expect(l).toContain('<span data-testid="heatmap-legend-min">4 %</span>');
    expect(l).toContain('<span data-testid="heatmap-legend-max">8 %</span>');
    expect(l.indexOf('legend-min')).toBeLessThan(l.indexOf('legend-max'));
  });
});

describe('mountHeatmap', () => {
  const node = (): HeatNodo => ({ innerHTML: 'x' });
  const doc = (grid: HeatNodo | null, legend: HeatNodo | null) => ({ getElementById: (id: string) => (id === 'heat-grid' ? grid : id === 'heat-legend' ? legend : null) });

  it('pide la consulta «comparar territorios» una vez y pinta 19 filas × 12 columnas con su leyenda', async () => {
    const [grid, legend] = [node(), node()];
    const load = vi.fn().mockResolvedValue(response(Array.from({ length: 19 }, (_, i) => `T${i}`), 15));
    await mountHeatmap(doc(grid, legend), load);
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith('data/comparar/paro-ccaa.json');
    expect(grid.innerHTML.match(/data-testid="heatmap-row"/g)).toHaveLength(19);
    expect(grid.innerHTML.match(/data-testid="heatmap-cell"/g)).toHaveLength(228);
    expect(legend.innerHTML).toContain('heatmap-legend-min');
  });
  it('usa la dirección que se le da', async () => {
    const load = vi.fn().mockResolvedValue(response(['A'], 2));
    await mountHeatmap(doc(node(), node()), load, 'otra.json');
    expect(load).toHaveBeenCalledWith('otra.json');
  });
  it('si la consulta falla, lo dice y deja la leyenda vacía', async () => {
    const [grid, legend] = [node(), { innerHTML: 'previo' }];
    await mountHeatmap(doc(grid, legend), () => Promise.reject(new Error('HTTP 500')));
    expect(grid.innerHTML).toContain('No se han podido cargar los datos de la tasa de paro');
    expect(legend.innerHTML).toBe('');
  });
  it('si los datos no sirven, también lo dice', async () => {
    const grid = node();
    await mountHeatmap(doc(grid, node()), () => Promise.resolve({}));
    expect(grid.innerHTML).toContain('No se han podido cargar');
  });
  it('sin sitio donde pintar, no pide nada', async () => {
    const load = vi.fn();
    await mountHeatmap(doc(null, node()), load);
    await mountHeatmap(doc(node(), null), load);
    expect(load).not.toHaveBeenCalled();
  });
});

describe('script', () => {
  it('lista las funciones del script y un lector que no toca el estado del IPC', () => {
    expect(HEAT_FUNCTIONS.map((f) => f.name)).toEqual(['isQuarter', 'heatEsc', 'lastQuarters', 'heatGrid', 'heatColor', 'heatValue', 'heatCell', 'heatRow', 'heatHead', 'heatHtml', 'heatLegend', 'mountHeatmap']);
    expect(HEAT_LOADER).toContain('fetch(u)');
    expect(HEAT_LOADER).toContain("throw new Error('HTTP '+r.status)");
    expect(HEAT_LOADER).not.toContain('ipcEstado');
  });
});
