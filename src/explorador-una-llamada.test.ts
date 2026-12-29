import { describe, expect, it } from 'vitest';
import { crucesExp, cruceParExp, lectorExp, montarExp, type CargadorExp, type CruceExp, type ElementoExp, type PeticionExp } from './explorador-view.js';

const AVISO = 'No hay suficientes datos en común para comparar estos indicadores';
const ORDEN = ['renta', 'paro', 'ipc'];
const DIR = 'data/cruce/renta/paro/';
const cruce = (n: number, periodo: string): CruceExp => ({ periodo, territorios: Array.from({ length: n }, (_, i) => ({ nombre: `T${i}`, valor_a: 1000 + i * 37 + Number(periodo), valor_b: 10 + ((i * 7) % 5) + Number(periodo) / 100 })) });
const pet = (a: string, b: string): PeticionExp => ({ a, b, nombreA: a, nombreB: b, orden: ORDEN, vigente: () => true });
/** Lista de periodos con la respuesta de «cruce» de cada uno, `n` territorios en el último y 1 en los demás. */
const lista = (periodos: string[], n: number): unknown => ({ periodos, cruces: Object.fromEntries(periodos.map((p, i) => [p, cruce(i === periodos.length - 1 ? n : 1, p)])) });
const cargador = (respuesta: unknown, pedidas: string[]): CargadorExp => (r) => {
  pedidas.push(r);
  return Promise.resolve(respuesta);
};
const cuenta = (html: string, testid: string): number => html.split(`data-testid="${testid}"`).length - 1;

describe('crucesExp: las respuestas de «cruce» que trae la lista', () => {
  it('las devuelve si es un objeto; si no, undefined', () => {
    const c = { '2024': cruce(2, '2024') };
    expect(crucesExp({ periodos: ['2024'], cruces: c })).toBe(c);
    expect(crucesExp({ periodos: ['2024'] })).toBeUndefined();
    expect(crucesExp({ periodos: ['2024'], cruces: null })).toBeUndefined();
    expect(crucesExp({ periodos: ['2024'], cruces: 'x' })).toBeUndefined();
    expect(crucesExp(null)).toBeUndefined();
  });
});

describe('lectorExp: lee un periodo de la lista sin pedir nada, o de su fichero', () => {
  const par = { x: 'renta', y: 'paro', invertido: false };
  it('con cruces: el del periodo, o null si falta (también si es una clave heredada), sin peticiones', async () => {
    const pedidas: string[] = [];
    const leer = lectorExp(cargador('no', pedidas), par, { '2024': cruce(2, '2024') });
    expect(await leer('2024')).toEqual(cruce(2, '2024'));
    expect(await leer('2023')).toBeNull();
    expect(await leer('constructor')).toBeNull();
    expect(pedidas).toEqual([]);
  });
  it('sin cruces: pide el fichero del periodo', async () => {
    const pedidas: string[] = [];
    expect(await lectorExp(cargador('fichero', pedidas), par, undefined)('2024')).toBe('fichero');
    expect(pedidas).toEqual([`${DIR}2024.json`]);
  });
});

describe('cruceParExp: una sola llamada a «cruce» decide', () => {
  it.each([0, 1, 2])('con %i territorios y 2 periodos: aviso, sin gráfico ni r, y 1 llamada', async (n) => {
    const pedidas: string[] = [];
    const html = await cruceParExp(cargador(lista(['2023', '2024'], n), pedidas), pet('paro', 'renta'));
    expect(html).toContain(`>${AVISO}</p>`);
    for (const t of ['grafico-propuesto', 'valor-r', 'frase-relacion']) expect(cuenta(html, t)).toBe(0);
    expect(pedidas).toEqual([`${DIR}periodos.json`]);
  });
  it('con 3 territorios en el último periodo: la lista decide la dispersión (3 puntos y r) y se pide su periodo a la red', async () => {
    const pedidas: string[] = [];
    const html = await cruceParExp(cargador(lista(['2023', '2024'], 3), pedidas), pet('paro', 'renta'));
    expect([cuenta(html, 'grafico-propuesto'), cuenta(html, 'grafico-punto'), cuenta(html, 'valor-r')]).toEqual([1, 3, 1]);
    expect(html).not.toContain(AVISO);
    expect(pedidas).toEqual([`${DIR}periodos.json`, `${DIR}2024.json`]);
  });
  it('con 2 territorios y 4 periodos: las líneas en el tiempo con r, con 1 llamada', async () => {
    const pedidas: string[] = [];
    const html = await cruceParExp(cargador(lista(['2021', '2022', '2023', '2024'], 2), pedidas), pet('paro', 'renta'));
    expect(html).toContain('data-chart-type="lineas"');
    expect([cuenta(html, 'grafico-propuesto'), cuenta(html, 'valor-r')]).toEqual([1, 1]);
    expect(pedidas).toEqual([`${DIR}periodos.json`]);
  });
  it('con 3 periodos listados pero sin ninguna respuesta de «cruce»: aviso, sin gráfico ni r', async () => {
    const pedidas: string[] = [];
    const html = await cruceParExp(cargador({ periodos: ['2022', '2023', '2024'], cruces: {} }, pedidas), pet('paro', 'renta'));
    expect(html).toContain(`>${AVISO}</p>`);
    for (const t of ['grafico-propuesto', 'valor-r', 'frase-relacion']) expect(cuenta(html, t)).toBe(0);
    expect(pedidas).toEqual([`${DIR}periodos.json`]);
  });
});

type Selector = ElementoExp & { fn?: () => void };
const elemento = (value: string): Selector => {
  const e: Selector = { value, innerHTML: '', addEventListener: (_t, fn) => { e.fn = fn; } };
  return e;
};
const espera = async (): Promise<void> => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
};
const montar = (cargar: CargadorExp): { a: Selector; b: Selector; s: ElementoExp } => {
  const [a, b, s] = [elemento('paro'), elemento('renta'), elemento('')];
  const ids: Record<string, ElementoExp> = { 'exp-a': a, 'exp-b': b, 'exp-salida': s };
  montarExp({ getElementById: (id) => ids[id] ?? null }, cargar, ORDEN, {});
  return { a, b, s };
};

describe('montarExp: un change sin cambio de pareja no vuelve a pedir', () => {
  it('elegir otra vez la misma pareja (A y luego B) no hace más llamadas; otra pareja, sí', async () => {
    const pedidas: string[] = [];
    const { a, b, s } = montar(cargador(lista(['2023', '2024'], 2), pedidas));
    a.fn?.();
    b.fn?.();
    await espera();
    expect(s.innerHTML).toContain(AVISO);
    expect(pedidas).toEqual([`${DIR}periodos.json`]);
    a.value = 'ipc';
    a.fn?.();
    await espera();
    expect(pedidas).toEqual([`${DIR}periodos.json`, 'data/cruce/renta/ipc/periodos.json']);
  });
  it('tras un fallo de carga, elegir la misma pareja vuelve a pedirla', async () => {
    const pedidas: string[] = [];
    const { a } = montar((r) => {
      pedidas.push(r);
      return Promise.reject(new Error('caído'));
    });
    await espera();
    a.fn?.();
    await espera();
    expect(pedidas).toEqual([`${DIR}periodos.json`, `${DIR}periodos.json`]);
  });
});

describe('montarExp: fallos de una pareja ya sustituida', () => {
  it('el fallo de una pareja ya sustituida no hace repetir la vigente', async () => {
    const pedidas: string[] = [];
    const ctl: { fallar?: (e: Error) => void } = {};
    const { a } = montar((r) => {
      pedidas.push(r);
      return pedidas.length === 1 ? new Promise((_ok, ko) => { ctl.fallar = ko; }) : Promise.resolve(lista(['2024'], 3));
    });
    a.value = 'ipc';
    a.fn?.();
    await espera();
    ctl.fallar?.(new Error('tarde'));
    await espera();
    a.fn?.();
    await espera();
    expect(pedidas.filter((r) => r.endsWith('/periodos.json'))).toEqual([`${DIR}periodos.json`, 'data/cruce/renta/ipc/periodos.json']);
  });
});
