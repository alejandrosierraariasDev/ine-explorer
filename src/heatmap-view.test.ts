import { describe, expect, it, vi } from 'vitest';
import {
  HEAT_BOOT,
  HEAT_FUNCTIONS,
  HEAT_LOADER,
  heatAvisos,
  heatCapas,
  heatFoco,
  heatCell,
  heatColor,
  heatEsc,
  heatGrid,
  heatLayout,
  heatLegend,
  heatLegendSvg,
  heatRow,
  heatSvg,
  heatValue,
  heatXMarks,
  heatColLabels,
  heatConclusion,
  heatMark,
  heatNames,
  heatTable,
  isQuarter,
  lastQuarters,
  mountHeatmap,
  shortName,
  type HeatGrid,
  type HeatNodo,
} from './heatmap-view.js';
import { ejeX, ejeY, etiquetaY, frame, leyenda, n1 } from './relaciones-view.js';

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
  const L = heatLayout(390, 1, 2);

  it('escapa el texto y acorta los nombres por la coma', () => {
    expect(heatEsc('a&b<c>"d"')).toBe('a&amp;b&lt;c&gt;&quot;d&quot;');
    expect(['Madrid, Comunidad de', 'Rioja, La', 'Castilla - La Mancha'].map(shortName)).toEqual(['Madrid', 'Rioja', 'Castilla - La Mancha']);
  });
  it('el color va del 10 % al 90 % entre el mínimo y el máximo, y al 50 % si son iguales', () => {
    expect(heatColor(4, 4, 8)).toBe('color-mix(in srgb, var(--color-series-ipc) 10%, var(--color-surface))');
    expect(heatColor(8, 4, 8)).toBe('color-mix(in srgb, var(--color-series-ipc) 90%, var(--color-surface))');
    expect(heatColor(6, 4, 8)).toContain(' 50%,');
    expect(heatColor(5, 4, 8)).toContain(' 30%,');
    expect(heatColor(3, 3, 3)).toContain(' 50%,');
  });
  it('el valor lleva punto decimal y %', () => {
    expect(heatValue(12.34)).toBe('12.34 %');
  });
  it('la celda es un rectángulo con territorio, trimestre, valor, color y nombre', () => {
    const c = heatCell('Ceuta', '2026T3', 12.34, { x: 140.25, y: 20, L }, { ...g, min: 4, max: 20 });
    expect(c).toBe(
      `<rect data-testid="heatmap-cell" data-territory="Ceuta" data-period="2026T3" data-value="12.34" x="140.3" y="20" width="${n1(L.cw - 2)}" height="${L.ch - 2}" style="fill:${heatColor(12.34, 4, 20)}"><title>12.34 %</title></rect>`,
    );
    expect(heatCell('A & B', '2026T3', 5, { x: 0, y: 0, L }, g)).toContain('data-territory="A &amp; B"');
  });
  it('la celda sin dato no lleva color ni valor', () => {
    const c = heatCell('Ceuta', '2026T3', undefined, { x: 0, y: 0, L }, g);
    expect(c).toContain('data-value=""');
    expect(c).toContain('class="heat-empty"');
    expect(c).toContain('<title>sin dato</title></rect>');
    expect(c).not.toContain('style=');
  });
  it('la fila es un grupo con el territorio escapado y una celda por trimestre, en su altura', () => {
    const r = heatRow(g.filas[0]!, 2, g, L);
    expect(r.startsWith('<g data-testid="heatmap-row" data-territory="Aragón &amp; &lt;Co&gt;"><title>Aragón &amp; &lt;Co&gt;</title><rect')).toBe(true);
    expect(r.endsWith('</rect></g>')).toBe(true);
    expect(r.match(/data-testid="heatmap-cell"/g)).toHaveLength(2);
    expect(r).toContain(`data-period="2025T4" data-value="4" x="136" y="${L.t + 2 * L.ch}"`);
    expect(r).toContain(`data-period="2026T1" data-value="" x="${n1(136 + L.cw)}"`);
  });
});

describe('geometría', () => {
  it('reparte el ancho del sistema de gráficos entre las columnas, con celdas de 16 a 28 px de alto', () => {
    expect(heatLayout(390, 19, 12)).toEqual({ w: frame(390).w, l: 136, t: 4, cw: 250 / 12, ch: 16, gridH: 304, modo: 1, ax: 62, h: 378 });
    expect(heatLayout(0, 19, 12)).toEqual({ w: 640, l: 136, t: 4, cw: 500 / 12, ch: 25, gridH: 475, modo: 1, ax: 62, h: 549 });
    expect(heatLayout(-5, 19, 12).w).toBe(640);
    expect(heatLayout(1280, 19, 12)).toEqual({ w: 1280, l: 136, t: 4, cw: 95, ch: 28, gridH: 532, modo: 0, ax: 22, h: 566 });
    expect(heatLayout(640, 2, 0)).toMatchObject({ cw: 500, ch: 28 });
    expect(heatLayout(100, 1, 12)).toMatchObject({ cw: 1, ch: 16 });
  });
  it('las etiquetas van en horizontal desde columnas de 52 px, giradas desde 18 y alternadas con menos, con su eje', () => {
    expect(heatLayout(192, 1, 1)).toMatchObject({ cw: 52, modo: 0, ax: 22, h: 62 });
    expect(heatLayout(191, 1, 1)).toMatchObject({ cw: 51, modo: 1, ax: 62, h: 102 });
    expect(heatLayout(158, 1, 1)).toMatchObject({ cw: 18, modo: 1, ax: 62, h: 90 });
    expect(heatLayout(157, 1, 1)).toMatchObject({ cw: 17, modo: 2, ax: 118, h: 146 });
  });
  it('el eje X lleva cada trimestre en el centro de su columna, a la altura pedida', () => {
    const periodos = ['2025T3', '2025T4', '2026T1', '2026T2'];
    const wide = heatLayout(1280, 1, 4);
    expect(heatXMarks(periodos, 7, wide)).toEqual(periodos.map((p, j) => ({ x: 136 + j * wide.cw + wide.cw / 2, y: 7, texto: `${p.slice(4)} ${p.slice(0, 4)}` })));
    expect(heatXMarks(['2026T1', '2026T2'], 9, heatLayout(160, 1, 2))).toEqual([{ x: 141, y: 9, texto: 'T1 2026' }, { x: 151, y: 9, texto: 'T2 2026' }]);
  });
});

describe('leyenda', () => {
  const g: HeatGrid = { periodos: ['2026T1'], filas: [{ nombre: 'A', valores: [4] }], min: 4, max: 9 };

  it('es la leyenda del sistema con el mínimo, una rampa de 6 tonos y el máximo', () => {
    const L = heatLayout(390, 19, 12);
    const l = heatLegend(g, L);
    const ramp = [0, 1, 2, 3, 4, 5].map((k) => `<rect x="${52 + k * 40}" y="6" width="40" height="12" style="fill:${heatColor(4 + k, 4, 9)}"/>`).join('');
    const min = '<text class="rel-axis heat-legend-text" data-testid="heatmap-legend-min" x="0" y="12">4 %</text>';
    const max = '<text class="rel-axis heat-legend-text" data-testid="heatmap-legend-max" x="344" y="12" text-anchor="end">9 %</text>';
    expect(l).toBe(leyenda(`${min}<g aria-hidden="true">${ramp}</g>${max}`, 'heatmap-legend'));
  });
  it('va en su propio SVG, fuera de la caja de la cuadrícula, con su nombre accesible', () => {
    expect(heatLegendSvg(g, 390)).toBe(`<svg class="heat-svg heat-legend-svg" viewBox="0 0 390 24" width="390" height="24" role="img" aria-label="Leyenda: de 4 % a 9 %">${heatLegend(g, heatLayout(390, 0, 1))}</svg>`);
    expect(heatLegendSvg(g, 0)).toContain('viewBox="0 0 640 24" width="640"');
  });
  it('la rampa se estrecha con la caja, entre 48 y 240 px', () => {
    expect(heatLegend(g, heatLayout(320, 19, 12))).toContain('data-testid="heatmap-legend-max" x="320"');
    expect(heatLegend(g, heatLayout(320, 19, 12))).toContain('width="36"');
    expect(heatLegend(g, { ...heatLayout(320, 19, 12), w: 100 })).toContain('width="8"');
  });
});

describe('SVG de la cuadrícula', () => {
  const names = Array.from({ length: 19 }, (_, i) => (i === 0 ? 'Madrid, Comunidad de' : `T${i}`));
  const g = heatGrid(response(names, 15));

  it('es un SVG del sistema de gráficos al ancho de su caja, con su nombre accesible', () => {
    const svg = heatSvg(g, 390);
    const L = heatLayout(390, 19, 12);
    expect(svg.startsWith(`<svg class="heat-svg" viewBox="0 0 390 ${L.h}" width="390" height="${L.h}" role="graphics-document" aria-roledescription="mapa de calor" aria-label="Tasa de paro por comunidad autónoma, del 2024T2 al 2027T1" data-testid="heatmap">`)).toBe(true);
    expect(svg.endsWith(`${heatColLabels(g.periodos, L)}${heatCapas(g, L)}</svg>`)).toBe(true);
    expect(svg).not.toContain('heatmap-legend');
    expect(svg).toContain(heatColLabels(g.periodos, L));
    expect(svg).toContain(ejeY(g.filas.map((f, i) => heatMark(etiquetaY(128, 4 + i * 16 + 7, shortName(f.nombre)), 'heatmap-row-label')).join(''), 'heatmap-axis-y'));
    expect(svg).toContain('<text data-testid="heatmap-row-label" class="rel-axis rel-axis-y" x="128" y="11">Madrid</text>');
  });
  it('tiene 19 filas de 12 celdas, en el orden de la respuesta', () => {
    const svg = heatSvg(g, 1280);
    expect(svg.match(/data-testid="heatmap-row"/g)).toHaveLength(19);
    expect(svg.match(/data-testid="heatmap-cell"/g)).toHaveLength(228);
    expect(svg.indexOf('data-territory="Madrid, Comunidad de"')).toBeLessThan(svg.indexOf('data-territory="T1"'));
    expect(heatSvg(g, 0)).toContain('viewBox="0 0 640 ');
  });
  it('el único número del texto de cada celda es su tasa, y el mínimo y el máximo de la leyenda salen de esos textos', () => {
    const svg = heatSvg(g, 768);
    const cells = [...svg.matchAll(/data-testid="heatmap-cell"[^>]*data-value="([^"]*)"[^>]*><title>([^<]*)<\/title>/g)];
    expect(cells).toHaveLength(228);
    for (const [, value, text] of cells) expect(text!.match(/-?\d+(?:\.\d+)?/g)).toEqual([value]);
    const shown = cells.map(([, , text]) => parseFloat(text!));
    const ley = heatLegendSvg(g, 768);
    expect(ley).toContain(`data-testid="heatmap-legend-min" x="0" y="12">${Math.min(...shown)} %</text>`);
    expect(ley).toContain(`>${Math.max(...shown)} %</text>`);
  });
});

describe('avisos de la descarga', () => {
  it('avisa del último dato bueno si la descarga falló; si no, nada', () => {
    expect(heatAvisos(JSON.stringify({ ultima_descarga: '2026-12-20', fallo: true, cambios: [] }))).toBe(
      '<div data-testid="notice-last-good"><p class="notice rel-aviso" data-testid="heatmap-aviso"><span data-testid="aviso-datos">Mostrando el último dato disponible del 20/12/2026: no se pudo actualizar desde el INE</span></p></div>',
    );
    expect(heatAvisos(JSON.stringify({ ultima_descarga: '2026-12-20', fallo: false, cambios: [{ tipo: 'nuevo', periodo: '2026T3' }] }))).toBe('');
    expect(heatAvisos(null)).toBe('');
    expect(heatAvisos('no es json')).toBe('');
  });
});

const node = (clientWidth = 390): HeatNodo => ({ innerHTML: 'x', clientWidth });
const doc = (grid: HeatNodo | null, avisos: HeatNodo | null = null) => {
  const nodes: Record<string, HeatNodo | null> = { 'heat-grid': grid, 'heat-avisos': avisos };
  return { getElementById: (id: string) => nodes[id] ?? null };
};
const win = () => {
  const listeners: Array<[string, () => void]> = [];
  return { listeners, addEventListener: (t: string, l: () => void) => listeners.push([t, l]) };
};
const data = response(Array.from({ length: 19 }, (_, i) => `T${i}`), 15);

describe('mountHeatmap: dibujo', () => {
  it('pide la consulta «comparar territorios» una vez y dibuja 19 × 12 al ancho de su caja, con su leyenda', async () => {
    const grid = node(390);
    const load = vi.fn().mockResolvedValue(data);
    await mountHeatmap(doc(grid), load, win(), () => null);
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith('comparar/paro-ccaa.json');
    expect(grid.innerHTML).toBe(heatFoco(heatSvg(heatGrid(data), 390), heatGrid(data)));
  });
  it('vuelve a dibujar al cambiar el ancho', async () => {
    const grid = node(390);
    const w = win();
    await mountHeatmap(doc(grid), () => Promise.resolve(data), w, () => null);
    expect(w.listeners.map(([t]) => t)).toEqual(['resize']);
    grid.clientWidth = 1280;
    w.listeners[0]?.[1]();
    expect(grid.innerHTML).toBe(heatFoco(heatSvg(heatGrid(data), 1280), heatGrid(data)));
  });
  it('conecta la interacción una sola vez si la caja escucha eventos', async () => {
    const grid = Object.assign(node(390), { addEventListener: vi.fn(), querySelector: () => null, querySelectorAll: () => [] });
    const w = win();
    await mountHeatmap(doc(grid), () => Promise.resolve(data), w, () => null);
    const tipos = (): unknown[] => grid.addEventListener.mock.calls.map((c: unknown[]) => c[0]);
    expect(tipos()).toEqual(['mouseover', 'click', 'mouseleave', 'focusin', 'focusout', 'keydown']);
    w.listeners[0]?.[1]();
    expect(tipos()).toHaveLength(6);
  });
  it('pinta el aviso de la descarga, si la sección tiene dónde', async () => {
    const avisos = node();
    const estado = JSON.stringify({ ultima_descarga: '2026-12-20', fallo: true, cambios: [] });
    await mountHeatmap(doc(node(), avisos), () => Promise.resolve(data), win(), () => estado);
    expect(avisos.innerHTML).toBe(heatAvisos(estado));
  });
});

describe('mountHeatmap: dirección y errores', () => {
  it('usa la dirección que se le da y, sin ancho, el del sistema', async () => {
    const load = vi.fn().mockResolvedValue(data);
    const grid = { innerHTML: '' };
    await mountHeatmap(doc(grid), load, win(), () => null, 'otra.json');
    expect(load).toHaveBeenCalledWith('otra.json');
    expect(grid.innerHTML).toContain('viewBox="0 0 640 ');
  });
  it('si la consulta falla o los datos no sirven, lo dice y no escucha el ancho', async () => {
    for (const load of [() => Promise.reject(new Error('HTTP 500')), () => Promise.resolve({})]) {
      const [grid, w] = [node(), win()];
      await mountHeatmap(doc(grid), load, w, () => null);
      expect(grid.innerHTML).toBe('<p class="notice">No se han podido cargar los datos de la tasa de paro. Vuelve a intentarlo más tarde.</p>');
      expect(w.listeners).toEqual([]);
    }
  });
  it('sin sitio donde pintar, no pide nada', async () => {
    const load = vi.fn();
    await mountHeatmap(doc(null, node()), load, win(), () => null);
    expect(load).not.toHaveBeenCalled();
  });
});

describe('script', () => {
  it('publica las piezas del sistema de gráficos y las del mapa de calor, con un lector propio del estado', () => {
    expect(HEAT_FUNCTIONS.map((f) => f.name)).toEqual(['n1', 'frame', 'ejeX', 'etiquetaY', 'ejeY', 'leyenda', 'dmy', 'leerEstado', 'avisoFallo', 'heatNum', 'isQuarter', 'heatEsc', 'lastQuarters', 'heatGrid', 'heatColor', 'heatValue', 'shortName', 'heatLayout', 'heatCell', 'heatRow', 'heatXMarks', 'heatLegend', 'heatLegendSvg', 'heatSvg', 'heatAvisos', 'heatMark', 'heatColLabels', 'heatNames', 'heatTable', 'heatConclusion', 'heatHuecos', 'heatFilter', 'heatMensaje', 'heatControls', 'heatLeerSel', 'heatFilas', 'heatAplicar', 'heatDesdeUrl', 'heatConTerritorio', 'heatGuardar', 'heatConectar', 'heatComa', 'heatCapas', 'heatFoco', 'heatTexto', 'heatMarcar', 'heatColocar', 'heatIndicador', 'heatMostrar', 'heatPintar', 'heatMover', 'heatInteractuar', 'mountHeatmap']);
    expect(HEAT_LOADER).toBe("function(u){return fetch(u).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);heatEstado=r.headers.get('x-ipc-estado');return r.json()})}");
    expect(HEAT_BOOT).toBe(`var heatEstado=null;mountHeatmap(document,${HEAT_LOADER},window,function(){return heatEstado});`);
    expect(HEAT_LOADER).not.toContain('ipcEstado');
  });
});

const mk = (vals: Array<[string, number[]]>) => ({
  territorios: vals.map(([nombre, v]) => ({ nombre, datos: v.map((valor, i) => ({ periodo: `2026T${i + 1}`, valor })) })),
});
const g4 = heatGrid(mk([['A, x', [1, 2]], ['B', [3, 9.5]], ['C', [4, 1]], ['D<', [5, 9.5]]]), 2);

describe('tabla y conclusión', () => {
  const g = g4;

  it('heatMark marca cada texto', () => {
    expect(heatMark('<text a>1</text><text b>2</text>', 'x')).toBe('<text data-testid="x" a>1</text><text data-testid="x" b>2</text>');
  });
  it('heatNames une con comas y «y»', () => {
    expect(heatNames([])).toBe('');
    expect(heatNames(['A'])).toBe('A');
    expect(heatNames(['A', 'B'])).toBe('A y B');
    expect(heatNames(['A', 'B', 'C'])).toBe('A, B y C');
  });
  it('la tabla tiene encabezados de fila y columna y los mismos valores', () => {
    const t = heatTable(g);
    expect(t).toContain('<table class="heat-tabla" data-testid="heatmap-table"><caption>Tasa de paro por comunidad autónoma y trimestre, en %</caption>');
    expect(t).toContain('<thead><tr><th scope="col">Territorio</th><th scope="col" data-testid="heatmap-table-col">T1 2026</th><th scope="col" data-testid="heatmap-table-col">T2 2026</th></tr></thead>');
    expect(t).toContain('<tr data-testid="heatmap-table-row"><th scope="row" data-testid="heatmap-table-row-label">A</th><td data-testid="heatmap-table-cell">1 %</td><td data-testid="heatmap-table-cell">2 %</td></tr>');
    expect(t).toContain('<tr data-testid="heatmap-table-row"><th scope="row" data-testid="heatmap-table-row-label">D&lt;</th><td data-testid="heatmap-table-cell">5 %</td><td data-testid="heatmap-table-cell">9.5 %</td></tr>');
    expect(t.startsWith('<div class="heat-tabla-caja" role="region" aria-label="Tabla de datos de la tasa de paro" tabindex="0" data-testid="unemployment-table">')).toBe(true);
    const vacio = heatTable({ ...g, filas: [{ nombre: 'Z', valores: [undefined, 1] }] });
    expect(vacio).toContain('<th scope="row" data-testid="heatmap-table-row-label">Z</th><td data-testid="heatmap-table-cell">sin dato</td><td data-testid="heatmap-table-cell">1 %</td>');
  });
  it('la conclusión nombra a todos los empatados del último trimestre', () => {
    expect(heatConclusion(g)).toBe(
      '<span data-testid="conclusion">En T2 2026, el paro es más alto en <strong data-testid="conclusion-max">B y D&lt;</strong> (9.5 %) y más bajo en <strong data-testid="conclusion-min">C</strong> (1 %).</span>',
    );
    const h = heatGrid(mk([['A', [1, 5]], ['B', [1, 2]], ['C', [1, 2]]]), 2);
    expect(heatConclusion(h)).toContain('<strong data-testid="conclusion-max">A</strong> (5 %)');
    expect(heatConclusion(h)).toContain('<strong data-testid="conclusion-min">B y C</strong> (2 %)');
    const u = heatGrid({ territorios: [{ nombre: 'A', datos: [{ periodo: '2026T1', valor: 1 }, { periodo: '2026T2', valor: 4 }] }, { nombre: 'B', datos: [{ periodo: '2026T1', valor: 9 }] }] }, 2);
    expect(heatConclusion(u)).toContain('<strong data-testid="conclusion-max">A</strong> (4 %)');
  });
});

describe('etiquetas y montaje', () => {
  it('etiquetas de columna: horizontales con sitio; giradas −90° sin él, sin capas ocultas', () => {
    const wide = heatLayout(1280, 19, 12);
    const ps = Array.from({ length: 12 }, (_, i) => `${2024 + Math.floor(i / 4)}T${(i % 4) + 1}`);
    const w = heatColLabels(ps, wide);
    expect(w).toBe(heatMark(ejeX(heatXMarks(ps, 4 + 532 + 14, wide), 'heatmap-axis-x'), 'heatmap-col-label'));
    expect(w.match(/data-testid="heatmap-col-label"/g)).toHaveLength(12);
    expect(w).toContain('<text data-testid="heatmap-col-label" class="rel-axis rel-axis-x" x="183.5" y="550">T1 2024</text>');
    const n = heatColLabels(['2026T1', '2026T2', '2026T3'], heatLayout(170, 1, 3));
    expect(n).toBe(
      '<g data-testid="heatmap-axis-x">' +
        '<line class="heat-tick" x1="141" x2="141" y1="21" y2="24"/>' +
        '<text data-testid="heatmap-col-label" class="rel-axis heat-axis-rot" x="141" y="26" transform="rotate(-90 141 26)">T1 2026</text>' +
        '<line class="heat-tick" x1="151" x2="151" y1="21" y2="80"/>' +
        '<text data-testid="heatmap-col-label" class="rel-axis heat-axis-rot" x="151" y="82" transform="rotate(-90 151 82)">T2 2026</text>' +
        '<line class="heat-tick" x1="161" x2="161" y1="21" y2="24"/>' +
        '<text data-testid="heatmap-col-label" class="rel-axis heat-axis-rot" x="161" y="26" transform="rotate(-90 161 26)">T3 2026</text></g>',
    );
    const r = heatColLabels(ps, heatLayout(375, 19, 12));
    expect(r.match(/data-testid="heatmap-col-label"/g)).toHaveLength(12);
    expect(r).not.toContain('opacity');
  });
  it('mountHeatmap rellena la tabla y la conclusión si la página las trae', async () => {
    const tabla = node();
    const frase = node();
    const nodes: Record<string, HeatNodo | null> = { 'heat-grid': node(), 'heat-avisos': null, 'heat-tabla': tabla, 'heat-conclusion': frase };
    await mountHeatmap({ getElementById: (id: string) => nodes[id] ?? null }, () => Promise.resolve(data), win(), () => null);
    expect(tabla.innerHTML).toBe(heatTable(heatGrid(data)));
    expect(frase.innerHTML).toBe(heatConclusion(heatGrid(data)));
  });
});

describe('heatGrid: mensajes de error', () => {
  it('dice qué falta en la respuesta', () => {
    for (const bad of [null, {}, { territorios: [] }]) expect(() => heatGrid(bad)).toThrow(new Error('La respuesta no trae territorios'));
    expect(() => heatGrid({ territorios: [{ nombre: 'A', datos: [{ periodo: '2026T1', valor: 'x' }] }] })).toThrow(new Error('La respuesta no trae tasas de paro'));
  });
});

describe('montaje exacto de filas, SVG y etiquetas', () => {
  const g = heatGrid(mk([['A', [1, 2]], ['B', [3, 4]]]), 2);
  const L = heatLayout(390, 2, 2);
  it('la fila une sus celdas sin nada entre ellas', () => {
    const f = g.filas[0]!;
    const c0 = heatCell('A', '2026T1', 1, { x: L.l, y: L.t, L }, g);
    const c1 = heatCell('A', '2026T2', 2, { x: L.l + L.cw, y: L.t, L }, g);
    expect(heatRow(f, 0, g, L)).toBe('<g data-testid="heatmap-row" data-territory="A"><title>A</title>' + c0 + c1 + '</g>');
  });
  it('el SVG une las filas sin nada entre ellas', () => {
    expect(heatSvg(g, 390)).toContain(heatRow(g.filas[0]!, 0, g, L) + heatRow(g.filas[1]!, 1, g, L) + heatColLabels(g.periodos, L));
  });
  it('con sitio, las etiquetas de columna son el eje X marcado', () => {
    const ps = ['2026T1', '2026T2'];
    const wide = heatLayout(1280, 2, 2);
    const w = heatColLabels(ps, wide);
    expect(w).toBe(heatMark(ejeX(heatXMarks(ps, 4 + 56 + 14, wide), 'heatmap-axis-x'), 'heatmap-col-label'));
    expect(w).toContain('<g data-testid="heatmap-axis-x">');
    expect(w).toContain('y="74">T1 2026</text>');
  });
  it('sin sitio, cada trimestre completo y girado bajo su columna, sin capas ocultas', () => {
    const L2 = { w: 300, l: 100, t: 4, cw: 20, ch: 16, gridH: 32, modo: 1, ax: 62, h: 134 };
    expect(heatColLabels(['2026T1', '2026T2'], L2)).toBe(
      '<g data-testid="heatmap-axis-x">' +
        '<line class="heat-tick" x1="110" x2="110" y1="37" y2="40"/>' +
        '<text data-testid="heatmap-col-label" class="rel-axis heat-axis-rot" x="110" y="42" transform="rotate(-90 110 42)">T1 2026</text>' +
        '<line class="heat-tick" x1="130" x2="130" y1="37" y2="40"/>' +
        '<text data-testid="heatmap-col-label" class="rel-axis heat-axis-rot" x="130" y="42" transform="rotate(-90 130 42)">T2 2026</text></g>',
    );
  });
  it('la tabla completa, con su caja, título, encabezados y valores', () => {
    const t = heatGrid({ territorios: [{ nombre: 'A, x', datos: [{ periodo: '2026T1', valor: 1 }, { periodo: '2026T2', valor: 2.5 }] }, { nombre: 'B', datos: [{ periodo: '2026T2', valor: 3 }] }] }, 2);
    expect(heatTable(t)).toBe(
      '<div class="heat-tabla-caja" role="region" aria-label="Tabla de datos de la tasa de paro" tabindex="0" data-testid="unemployment-table">' +
        '<table class="heat-tabla" data-testid="heatmap-table"><caption>Tasa de paro por comunidad autónoma y trimestre, en %</caption>' +
        '<thead><tr><th scope="col">Territorio</th><th scope="col" data-testid="heatmap-table-col">T1 2026</th><th scope="col" data-testid="heatmap-table-col">T2 2026</th></tr></thead>' +
        '<tbody><tr data-testid="heatmap-table-row"><th scope="row" data-testid="heatmap-table-row-label">A</th><td data-testid="heatmap-table-cell">1 %</td><td data-testid="heatmap-table-cell">2.5 %</td></tr><tr data-testid="heatmap-table-row"><th scope="row" data-testid="heatmap-table-row-label">B</th><td data-testid="heatmap-table-cell">sin dato</td><td data-testid="heatmap-table-cell">3 %</td></tr></tbody></table></div>',
    );
  });
  it('la conclusión con tres empatados y nombres acortados', () => {
    const h = heatGrid(mk([['A, x', [1, 7]], ['B', [1, 7]], ['C', [1, 7]], ['D', [1, 2]]]), 2);
    expect(heatConclusion(h)).toBe(
      '<span data-testid="conclusion">En T2 2026, el paro es más alto en <strong data-testid="conclusion-max">A, B y C</strong> (7 %) y más bajo en <strong data-testid="conclusion-min">D</strong> (2 %).</span>',
    );
  });
});
