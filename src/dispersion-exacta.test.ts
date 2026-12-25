import { describe, expect, it } from 'vitest';
import { ejesDispersion, type Escalas } from './chart.js';
import { DISPERSION_RUTAS } from './dispersion-view.js';
import {
  aniosDe,
  conclusionDispersion,
  conectarAnio,
  montarDispersion,
  opcionesAnio,
  pearson,
  pintarDispersion,
  prepararAnio,
  puntosDe,
  tablaDispersion,
  type CruceDatos,
  type NodoDisp,
  type PuntoDisp,
  type WinDisp,
} from './relaciones-view.js';

const T = (codigo: string, valor_a: number, valor_b: number): CruceDatos['territorios'][number] => ({ codigo, nombre: codigo.toUpperCase(), valor_a, valor_b });
const nodo = (extra: Partial<NodoDisp> = {}): NodoDisp => ({ innerHTML: '', textContent: null, clientWidth: 640, ...extra });
const win: WinDisp = { cruceEstado: null, addEventListener: () => undefined, setTimeout: (f) => (f(), 0) };
const espera = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

describe('marcas del eje X de la dispersión: separación según el ancho útil y el número de marcas', () => {
  const e = (w: number, l: number, r: number, n: number): Escalas => ({ x: (v) => v, y: (v) => v, xs: Array.from({ length: n }, (_, i) => i), ys: [0], g: { w, h: 100, l, r, t: 0, b: 0 } });
  const marcas = (s: string): number => (s.match(/rel-axis-x/g) ?? []).length;
  it('100 px útiles y 3 marcas (50 px entre marcas): una de cada dos', () => {
    expect(marcas(ejesDispersion(e(300, 0, 200, 3)))).toBe(2);
  });
  it('100 px útiles y 4 marcas (33 px entre marcas): una de cada tres', () => {
    expect(marcas(ejesDispersion(e(300, 100, 100, 4)))).toBe(2);
    expect(marcas(ejesDispersion(e(300, 100, 100, 5)))).toBe(2);
  });
});

describe('correlación y frase de conclusión', () => {
  it('pearson da el valor exacto, también con solo dos pares', () => {
    const r = pearson([T('a', 1, 2), T('b', 2, 4), T('c', 3, 7)]);
    expect(r).toBeCloseTo(5 / Math.sqrt((2 * 114) / 9), 12);
    expect(pearson([T('a', 1, 2), T('b', 2, 1)])).toBeCloseTo(-1, 12);
    expect(pearson([T('a', 1, 1), T('b', 3, 2), T('c', 2, 9)])).toBeCloseTo(1 / Math.sqrt(76), 12);
  });
  it('sin pares, con uno o sin variación en una de las dos variables: 0', () => {
    expect(pearson([])).toBe(0);
    expect(pearson([T('a', 5, 2)])).toBe(0);
    expect(pearson([T('a', 1, 2), T('b', 1, 3), T('c', 1, 9)])).toBe(0);
    expect(pearson([T('a', 1, 2), T('b', 2, 2), T('c', 4, 2)])).toBe(0);
  });
  it('la frase dice el sentido según el signo y, sin relación, lo dice', () => {
    const frase = (ts: CruceDatos['territorios']): string => conclusionDispersion({ periodo: '2020', territorios: ts });
    expect(frase([T('a', 1, 2), T('b', 2, 1)])).toBe('En 2020, la relación entre la renta y el paro de las comunidades autónomas es negativa: a más renta, menos paro.');
    expect(frase([T('a', 1, 1), T('b', 2, 2)])).toBe('En 2020, la relación entre la renta y el paro de las comunidades autónomas es positiva: a más renta, más paro.');
    expect(frase([T('a', 1, 1), T('b', 1, 2)])).toBe('En 2020, no se ve una relación clara entre la renta y el paro de las comunidades autónomas.');
  });
});

describe('puntos, años y dibujo', () => {
  it('los puntos son los círculos con territorio', () => {
    const pedidos: string[] = [];
    expect(puntosDe(nodo({ querySelectorAll: (s) => (pedidos.push(s), []) }))).toEqual([]);
    expect(pedidos).toEqual(['circle[data-territorio]']);
  });
  it('solo valen años de exactamente cuatro cifras', () => {
    expect(aniosDe({ periodos: ['12022', '20221', '2021', 'a2020', '2019b'] })).toEqual(['2021']);
  });
  it('al pintar, los puntos dibujados se animan', () => {
    const log: string[] = [];
    const p: PuntoDisp = { getAttribute: (k) => (k === 'data-territorio' ? 'A' : '1'), setAttribute: (k, v) => log.push(`${k}=${v}`), getBoundingClientRect: () => ({}), style: { transform: '' } };
    pintarDispersion(nodo({ querySelectorAll: () => [p] }), null, { periodo: '2020', territorios: [T('a', 1, 2)] }, win);
    expect(log).toEqual(['opacity=1']);
  });
});

/** Selector con un oyente por tipo de evento. */
const selectorReal = (): { control: NodoDisp; selector: NodoDisp; fire: (t: string) => void } => {
  const oyentes = new Map<string, () => void>();
  return {
    control: nodo({ hidden: true }),
    selector: nodo({ value: '', addEventListener: (t, f) => oyentes.set(t, f) }),
    fire: (t) => oyentes.get(t)?.(),
  };
};

describe('selector de año', () => {
  it('un año actual anterior a los de la lista va el primero', () => {
    const { control, selector } = selectorReal();
    conectarAnio({ control, selector }, { periodos: ['2020', '2021'] }, '2019', () => Promise.reject(new Error('x')), () => undefined);
    expect(selector.innerHTML).toBe(opcionesAnio(['2019', '2020', '2021'], '2019'));
  });
  it('pide y pinta al cambiar («change») y pinta la respuesta del año elegido', async () => {
    const { control, selector, fire } = selectorReal();
    const pintados: string[] = [];
    conectarAnio({ control, selector }, { periodos: ['2020', '2021'] }, '2021', (a) => Promise.resolve({ periodo: a, territorios: [T('a', 1, 2)] }), (d) => pintados.push(d.periodo));
    selector.value = '2020';
    fire('input');
    fire('change');
    await espera();
    expect(pintados).toEqual(['2020']);
  });
  it('si el fichero de años falla no hay selector que conectar', async () => {
    const ids: Record<string, NodoDisp> = { 'rel-dispersion-control': nodo(), 'rel-dispersion-anio': nodo() };
    const pedidos: string[] = [];
    const load = (u: string): Promise<unknown> => (pedidos.push(u), Promise.reject(new Error('404')));
    expect(await prepararAnio({ getElementById: (i) => ids[i] ?? null }, load, win, DISPERSION_RUTAS)).toBeNull();
    expect(pedidos).toEqual([DISPERSION_RUTAS.periodos, DISPERSION_RUTAS.periodos, DISPERSION_RUTAS.periodos]);
    const bien = await prepararAnio({ getElementById: (i) => ids[i] ?? null }, () => Promise.resolve({ periodos: ['2020'] }), win, DISPERSION_RUTAS);
    expect(typeof bien).toBe('function');
  });
  it('al cambiar de año también cambian la frase y la tabla', async () => {
    const { control, selector, fire } = selectorReal();
    const [frase, tabla] = [nodo(), nodo()];
    const ids: Record<string, NodoDisp> = { 'rel-dispersion': nodo(), 'rel-dispersion-control': control, 'rel-dispersion-anio': selector, 'rel-conclusion': frase, 'rel-tabla-disp': tabla };
    const datos = (p: string, b: number): CruceDatos => ({ periodo: p, territorios: [T('a', 1, 1), T('b', 2, b)] });
    const res: Record<string, unknown> = { 'f.json': datos('2021', 2), [DISPERSION_RUTAS.periodos]: { periodos: ['2020', '2021'] }, [`${DISPERSION_RUTAS.cruce}2020.json`]: datos('2020', 0) };
    await montarDispersion({ getElementById: (i) => ids[i] ?? null }, (u) => Promise.resolve(res[u]), win, 'f.json', DISPERSION_RUTAS);
    expect(frase.textContent).toBe(conclusionDispersion(datos('2021', 2)));
    selector.value = '2020';
    fire('change');
    await espera();
    expect(frase.textContent).toBe(conclusionDispersion(datos('2020', 0)));
    expect(tabla.innerHTML).toBe(tablaDispersion(datos('2020', 0)));
  });
});
