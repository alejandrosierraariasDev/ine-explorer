import { describe, expect, it, vi } from 'vitest';
import { heatConclusion, heatControls, heatFilter, heatGrid, heatHuecos, heatLeerSel, heatMensaje, mountHeatmap } from './heatmap-view.js';
import type { HeatEvento, HeatFiltros, HeatNodo } from './heatmap-view.js';

const quarters = Array.from({ length: 14 }, (_, i) => `${2023 + Math.floor((i + 2) / 4)}T${((i + 2) % 4) + 1}`);
const data = {
  territorios: ['Andalucía', 'Madrid, Comunidad de', 'Ceuta'].map((nombre, t) => ({
    nombre,
    datos: quarters.map((periodo, i) => ({ periodo, valor: t * 10 + i })),
  })),
};
const full = heatGrid(data, 1000);

describe('heatFilter', () => {
  it('se queda con los territorios y trimestres elegidos y recalcula mínimo y máximo', () => {
    const g = heatFilter(full, [1, 2], 3, 5);
    expect(g.filas.map((f) => f.nombre)).toEqual(['Madrid, Comunidad de', 'Ceuta']);
    expect(g.periodos).toEqual(quarters.slice(3, 6));
    expect(g.filas[0]?.valores).toEqual([13, 14, 15]);
    expect([g.min, g.max]).toEqual([13, 25]);
  });
  it('sin datos en lo elegido, mínimo y máximo son 0', () => {
    const vacio = { ...full, filas: [{ nombre: 'Z', valores: full.periodos.map(() => undefined) }] };
    const g = heatFilter(vacio, [0], 0, 1);
    expect([g.min, g.max]).toEqual([0, 0]);
    expect(heatConclusion(g)).toBe('<span data-testid="conclusion">No hay datos de paro en el último trimestre mostrado.</span>');
  });
});

describe('heatMensaje', () => {
  it('explica los dos fallos y es vacío si el filtro vale', () => {
    expect(heatMensaje({ idx: [], desde: 0, hasta: 3 })).toBe('Elige al menos 1 territorio.');
    expect(heatMensaje({ idx: [], desde: 5, hasta: 3 })).toBe('Elige al menos 1 territorio.');
    expect(heatMensaje({ idx: [0], desde: 4, hasta: 3 })).toBe('Rango no válido: el inicio es posterior al fin.');
    expect(heatMensaje({ idx: [0], desde: 3, hasta: 3 })).toBe('');
  });
});

describe('heatControls', () => {
  const html = heatControls(full, 2, 13);
  it('una casilla por territorio con nombre corto y dos listas con las etiquetas de columna', () => {
    expect(html.match(/type="checkbox"/g)).toHaveLength(3);
    expect(html).toContain('<label><input type="checkbox" value="1" checked> Madrid</label>');
    expect(html).toContain('data-testid="territory-filter"');
    expect(html).toContain('<label data-testid="filtro-cambio-calor">Desde <select data-testid="filtro-periodo">');
    expect(html).toContain('<select data-testid="filtro-tramo">');
    expect(html).toContain(`<option value="${quarters[2]}" selected>${quarters[2]?.slice(4)} ${quarters[2]?.slice(0, 4)}</option>`);
    expect(html).toContain(`<option value="${quarters[13]}" selected>`);
    expect(html).not.toContain('filtro-territorio');
    expect(html.match(/ selected>/g)).toHaveLength(2);
    expect(html.endsWith('</select></label><button type="button" class="rel-toggle heat-aplicar" data-testid="heatmap-apply">Aplicar filtro</button></div>')).toBe(true);
  });
});

describe('heatHuecos', () => {
  it('nombra cada territorio sin dato con sus trimestres; sin huecos, nada', () => {
    const g = { periodos: ['2026T1', '2026T2', '2026T3'], min: 1, max: 2, filas: [{ nombre: 'A, x', valores: [1, undefined, undefined] }, { nombre: 'B', valores: [1, 2, 2] }, { nombre: 'C<', valores: [undefined, 2, 1] }] };
    expect(heatHuecos(g)).toBe('<p class="notice rel-aviso" data-testid="heatmap-aviso">Dato no disponible en el INE: A (T2 2026, T3 2026); C&lt; (T1 2026).</p>');
    expect(heatHuecos({ ...g, filas: [{ nombre: 'B', valores: [1, 2, 2] }] })).toBe('');
  });
});

/** Código del trimestre de la posición `i` (las listas llevan el código como valor). */
const q = (i: string): string => quarters[Number(i)] as string;
const caja = (checked: boolean[], desde: string, hasta: string): HeatFiltros => ({
  innerHTML: '',
  addEventListener: vi.fn(),
  querySelectorAll: (sel: string) => (sel === 'select' ? [{ value: q(desde) }, { value: q(hasta) }] : checked.map((c) => ({ checked: c, value: '' }))),
});

describe('heatLeerSel', () => {
  it('lee las casillas marcadas y las listas', () => {
    expect(heatLeerSel(caja([true, false, true], '2', '5'), full.periodos)).toEqual({ idx: [0, 2], desde: 2, hasta: 5 });
  });
});

type Escucha = (ev?: HeatEvento) => void;
const escucha = (f: HeatFiltros, tipo: string): Escucha => (vi.mocked(f.addEventListener).mock.calls.find((c) => c[0] === tipo) as [string, Escucha])[1];
const BOTON: HeatEvento = { target: { tagName: 'BUTTON' } };

const montar = async (conFiltros = true, datos: unknown = data) => {
  const grid: HeatNodo = { innerHTML: '', clientWidth: 600 };
  const tabla: HeatNodo = { innerHTML: '' };
  const frase: HeatNodo = { innerHTML: '' };
  const avisos: HeatNodo = { innerHTML: '' };
  const mensaje: HeatNodo = { innerHTML: '', hidden: true };
  let estado = [true, true, true];
  let rango = ['2', '13'];
  const filtros: HeatFiltros = { ...caja([], '', ''), querySelectorAll: (sel: string) => (sel === 'select' ? rango.map((value) => ({ value: q(value) })) : estado.map((c) => ({ checked: c, value: '' }))) };
  const nodes: Record<string, HeatNodo | null> = { 'heat-grid': grid, 'heat-tabla': tabla, 'heat-conclusion': frase, 'heat-avisos': avisos, 'heat-mensaje': mensaje, 'heat-filtros': conFiltros ? filtros : null };
  await mountHeatmap({ getElementById: (id: string) => nodes[id] ?? null }, () => Promise.resolve(datos), { addEventListener: vi.fn() }, () => null);
  const cambiar = (): void => escucha(filtros, 'change')();
  const aplicar = (ev: HeatEvento | undefined = BOTON): void => escucha(filtros, 'click')(ev);
  return { grid, tabla, frase, avisos, mensaje, filtros, cambiar, aplicar, set: (e: boolean[], r: string[]) => ((estado = e), (rango = r)) };
};
const filas = (html: string): number => (html.match(/data-testid="heatmap-row"/g) ?? []).length;
describe('mountHeatmap con filtro', () => {
  it('pinta los controles con los últimos 12 trimestres elegidos', async () => {
    const { filtros, grid, avisos } = await montar();
    expect(filtros.innerHTML).toBe(heatControls(full, 2, 13));
    expect(filas(grid.innerHTML)).toBe(3);
    expect(grid.innerHTML.match(/data-testid="heatmap-col-label"/g)).toHaveLength(12);
    expect(vi.mocked(filtros.addEventListener).mock.calls.map((c) => c[0])).toEqual(['change', 'click']);
    expect(avisos.innerHTML).toBe('');
  });
  it('avisa al cargar de los datos que faltan y el aviso sigue tras filtrar', async () => {
    const hueco = { territorios: data.territorios.map((t, k) => (k === 1 ? { ...t, datos: t.datos.slice(0, -1) } : t)) };
    const m = await montar(true, hueco);
    const aviso = `<p class="notice rel-aviso" data-testid="heatmap-aviso">Dato no disponible en el INE: Madrid (${quarters[13]?.slice(4)} ${quarters[13]?.slice(0, 4)}).</p>`;
    expect(m.avisos.innerHTML).toBe(aviso);
    m.set([true, false, true], ['4', '7']);
    m.aplicar();
    expect(filas(m.grid.innerHTML)).toBe(2);
    expect(m.avisos.innerHTML).toBe(aviso);
  });
  it('cambiar los controles a algo válido lo aplica al momento a cuadrícula, tabla y conclusión', async () => {
    const m = await montar();
    m.set([false, true, true], ['4', '7']);
    m.cambiar();
    expect(filas(m.grid.innerHTML)).toBe(2);
    expect(m.grid.innerHTML.match(/data-testid="heatmap-col-label"/g)).toHaveLength(4);
    expect(m.tabla.innerHTML.match(/heatmap-table-row"/g)).toHaveLength(2);
    expect(m.tabla.innerHTML.match(/heatmap-table-col"/g)).toHaveLength(4);
    expect(m.frase.innerHTML).toBe(heatConclusion(heatFilter(full, [1, 2], 4, 7)));
    expect(m.mensaje).toMatchObject({ innerHTML: '', hidden: true });
  });
  it('el botón aplica el filtro; otros clics no aplican nada', async () => {
    const m = await montar();
    const antes = m.grid.innerHTML;
    m.set([false, true, true], ['4', '7']);
    m.aplicar({ target: { tagName: 'LABEL' } });
    m.aplicar({ target: null });
    escucha(m.filtros, 'click')();
    expect(m.grid.innerHTML).toBe(antes);
    m.aplicar();
    expect(filas(m.grid.innerHTML)).toBe(2);
    expect(m.frase.innerHTML).toBe(heatConclusion(heatFilter(full, [1, 2], 4, 7)));
  });
});

describe('mountHeatmap con filtro no válido', () => {
  it('desmarcar uno a uno hasta 0 avisa al momento y conserva la última cuadrícula aplicada', async () => {
    const m = await montar();
    m.set([false, true, true], ['4', '7']);
    m.aplicar();
    for (const e of [[false, false, true], [false, false, false]]) {
      m.set(e, ['4', '7']);
      m.cambiar();
    }
    const antes = m.grid.innerHTML;
    expect(m.mensaje).toMatchObject({ innerHTML: 'Elige al menos 1 territorio.', hidden: false });
    expect(filas(antes)).toBe(1);
    m.aplicar();
    expect(m.grid.innerHTML).toBe(antes);
    m.set([true, true, true], ['9', '4']);
    m.aplicar();
    expect(m.mensaje).toMatchObject({ innerHTML: 'Rango no válido: el inicio es posterior al fin.', hidden: false });
    expect(m.grid.innerHTML).toBe(antes);
    m.set([true, true, true], ['2', '13']);
    m.cambiar();
    expect(m.mensaje.hidden).toBe(true);
    expect(filas(m.grid.innerHTML)).toBe(3);
  });
  it('sin controles en la página, solo dibuja', async () => {
    const m = await montar(false);
    expect(m.filtros.addEventListener).not.toHaveBeenCalled();
    expect(m.grid.innerHTML).toContain('<svg');
  });
  it('sin hueco para el mensaje, aplica igualmente', async () => {
    const grid: HeatNodo = { innerHTML: '', clientWidth: 600 };
    const filtros = caja([true, false, false], '0', '1');
    const nodes: Record<string, HeatNodo | null> = { 'heat-grid': grid, 'heat-filtros': filtros };
    await mountHeatmap({ getElementById: (id: string) => nodes[id] ?? null }, () => Promise.resolve(data), { addEventListener: vi.fn() }, () => null);
    escucha(filtros, 'click')(BOTON);
    expect(filas(grid.innerHTML)).toBe(1);
  });
  it('un nodo sin escucha de eventos no se usa como filtro', async () => {
    const filtros: HeatNodo = { innerHTML: 'x' };
    const nodes: Record<string, HeatNodo | null> = { 'heat-grid': { innerHTML: '' }, 'heat-filtros': filtros };
    await mountHeatmap({ getElementById: (id: string) => nodes[id] ?? null }, () => Promise.resolve(data), { addEventListener: vi.fn() }, () => null);
    expect(filtros.innerHTML).toBe('x');
  });
});
