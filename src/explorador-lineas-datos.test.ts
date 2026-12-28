import { describe, expect, it } from 'vitest';
import { EXPLORADOR_RUTAS, INDICADORES } from './explorador-page.js';
import { avisoExp, filaLineasExp, montarExp, parejaLineasExp, pintarLineasExp, ultimoExp, type CargadorExp, type ElementoExp, type RutasExp } from './explorador-view.js';

const RUTAS: RutasExp = { periodos: 'p/', cruce: 'c/', base: 'renta', otro: 'paro', tiempo: { a: 'ipc', b: 'ocupados', dir: 'd/' } };

describe('parejaLineasExp: solo el par exacto', () => {
  it('directo e invertido', () => {
    expect(parejaLineasExp('ipc', 'ocupados', RUTAS)).toBe('directo');
    expect(parejaLineasExp('ocupados', 'ipc', RUTAS)).toBe('invertido');
  });
  it('si solo coincide uno de los dos, no es el par', () => {
    expect(parejaLineasExp('ipc', 'otro', RUTAS)).toBeNull();
    expect(parejaLineasExp('otro', 'ocupados', RUTAS)).toBeNull();
    expect(parejaLineasExp('ocupados', 'otro', RUTAS)).toBeNull();
    expect(parejaLineasExp('otro', 'ipc', RUTAS)).toBeNull();
  });
  it('el mismo indicador dos veces no es el par', () => {
    expect(parejaLineasExp('ipc', 'ipc', RUTAS)).toBeNull();
    expect(parejaLineasExp('ocupados', 'ocupados', RUTAS)).toBeNull();
  });
});

describe('filaLineasExp y ultimoExp', () => {
  it('sin España toma el primero, en los dos sentidos', () => {
    const c = { periodo: '2024', territorios: [{ nombre: 'Uno', valor_a: 1, valor_b: 2 }, { nombre: 'Dos', valor_a: 3, valor_b: 4 }] };
    expect(filaLineasExp(c, false)).toEqual({ periodo: '2024', a: 1, b: 2 });
    expect(filaLineasExp(c, true)).toEqual({ periodo: '2024', a: 2, b: 1 });
  });
  it('sin territorios lanza', () => {
    expect(() => filaLineasExp({ periodo: '2024', territorios: [] }, true)).toThrow('cruce sin territorios');
  });
  it('último periodo: nulo, sin lista, vacía o con datos', () => {
    expect(ultimoExp(null)).toBeUndefined();
    expect(ultimoExp({})).toBeUndefined();
    expect(ultimoExp({ periodos: 'x' })).toBeUndefined();
    expect(ultimoExp({ periodos: [] })).toBeUndefined();
    expect(ultimoExp({ periodos: ['2024', '2025'] })).toBe('2025');
  });
});

const VALORES: Record<string, [number, number]> = { '2024': [21000, 11], '2025': [22000, 13], '2026': [24000, 12] };
const cargarTiempo = (pedidas: string[]): CargadorExp => (ruta) => {
  pedidas.push(ruta);
  if (ruta === 'd/periodos.json') return Promise.resolve({ periodos: Object.keys(VALORES) });
  const p = ruta.slice(2, 6);
  const [va, vb] = VALORES[p] ?? [0, 0];
  return Promise.resolve({ periodo: p, territorios: [{ nombre: 'Otro', valor_a: 1, valor_b: 2 }, { nombre: 'España', valor_a: va, valor_b: vb }] });
};
const salidaVacia = (): ElementoExp => ({ value: '', innerHTML: '', addEventListener: () => undefined });
const primeraColumna = (html: string): string[] => Array.from(html.matchAll(/<\/th><td data-value="([^"]+)"/g), (m) => String(m[1]));

describe('pintarLineasExp: sentido del par', () => {
  it('directo: la primera columna es valor_a de España', async () => {
    const pedidas: string[] = [];
    const salida = salidaVacia();
    await pintarLineasExp(salida, cargarTiempo(pedidas), RUTAS, { modo: 'directo', nombreA: 'Ocu', nombreB: 'IPC', vigente: () => true });
    expect(primeraColumna(salida.innerHTML)).toEqual(['21000', '22000', '24000']);
    expect(pedidas).toEqual(['d/periodos.json', 'd/2024.json', 'd/2025.json', 'd/2026.json']);
  });
  it('invertido: la primera columna es valor_b de España', async () => {
    const salida = salidaVacia();
    await pintarLineasExp(salida, cargarTiempo([]), RUTAS, { modo: 'invertido', nombreA: 'IPC', nombreB: 'Ocu', vigente: () => true });
    expect(primeraColumna(salida.innerHTML)).toEqual(['11', '13', '12']);
  });
  it('si la carga falla y es vigente, el aviso exacto', async () => {
    const salida = salidaVacia();
    await pintarLineasExp(salida, () => Promise.reject(new Error('x')), RUTAS, { modo: 'directo', nombreA: 'a', nombreB: 'b', vigente: () => true });
    expect(salida.innerHTML).toBe(avisoExp('No se han podido cargar los datos del cruce.'));
  });
});

interface Montado {
  a: ElementoExp;
  b: ElementoExp;
  salida: ElementoExp;
  cambiar: (va: string, vb: string) => Promise<void>;
}

function montar(va: string, vb: string, nombres: Record<string, string> = Object.fromEntries(INDICADORES)): Montado {
  const oyentes: Array<() => void> = [];
  const el = (value: string): ElementoExp => ({ value, innerHTML: '', addEventListener: (_t, fn) => { oyentes.push(fn); } });
  const [a, b, salida] = [el(va), el(vb), el('')];
  const ids: Record<string, ElementoExp> = { 'exp-a': a, 'exp-b': b, 'exp-salida': salida };
  const rutas: RutasExp = { ...EXPLORADOR_RUTAS, tiempo: { ...EXPLORADOR_RUTAS.tiempo, dir: 'd/' } };
  montarExp({ getElementById: (id) => ids[id] ?? null }, cargarTiempo([]), rutas, nombres);
  const cambiar = async (x: string, y: string): Promise<void> => {
    a.value = x;
    b.value = y;
    oyentes.forEach((f) => f());
    await new Promise((r) => setTimeout(r, 0));
  };
  return { a, b, salida, cambiar };
}

describe('montarExp con el par de líneas', () => {
  it('ocupados frente a IPC dibuja las líneas en sentido invertido con sus nombres', async () => {
    const m = montar('ocupados-total', 'ipc');
    await new Promise((r) => setTimeout(r, 0));
    expect(primeraColumna(m.salida.innerHTML)).toEqual(['11', '13', '12']);
    expect(m.salida.innerHTML).toContain('<th scope="col">Periodo</th><th scope="col">Ocupados totales</th><th scope="col">IPC</th>');
  });
  it('sin nombre conocido usa el código del indicador', async () => {
    const m = montar('ipc', 'ocupados-total', {});
    await new Promise((r) => setTimeout(r, 0));
    expect(m.salida.innerHTML).toContain('aria-label="Líneas comparadas en el tiempo: ipc y ocupados-total"');
  });
  it('un par sin datos propios avisa; el mismo indicador dos veces, también', async () => {
    const m = montar('ipc', 'poblacion');
    expect(m.salida.innerHTML).toBe(avisoExp('No hay al menos 3 territorios en común para estos dos indicadores, así que no se propone ningún gráfico.'));
    await m.cambiar('ipc', 'ipc');
    expect(m.salida.innerHTML).toBe(avisoExp('Elige dos indicadores distintos para compararlos.'));
  });
});
