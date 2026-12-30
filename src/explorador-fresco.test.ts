import { describe, expect, it } from 'vitest';
import { cruceParExp, decidirExp, dispersableExp, frescoExp, vistaExp, type CargadorExp, type CruceExp, type PeticionExp } from './explorador-view.js';

const ORDEN = ['renta', 'paro'];
const DIR = 'data/cruce/renta/paro/';
const PAR = { x: 'renta', y: 'paro', invertido: false };
const cruce = (n: number, periodo: string, base = 1000): CruceExp => ({
  periodo,
  territorios: Array.from({ length: n }, (_, i) => ({ nombre: `T${i}`, valor_a: base + i * 37, valor_b: 10 + ((i * 7) % 5) })),
});
const pet = (extra: Partial<PeticionExp> = {}): PeticionExp => ({ a: 'renta', b: 'paro', nombreA: 'Renta', nombreB: 'Paro', orden: ORDEN, vigente: () => true, ...extra });

/** Cargador de un par: la lista de periodos (con o sin `cruces`) y, por fichero, lo que diga `ficheros` (Error = rechazo). */
function cargador(lista: unknown, ficheros: Record<string, unknown>, pedidas: string[]): CargadorExp {
  return (ruta) => {
    pedidas.push(ruta);
    if (ruta === `${DIR}periodos.json`) return Promise.resolve(lista);
    const f = ficheros[ruta.slice(DIR.length, -'.json'.length)];
    return f instanceof Error ? Promise.reject(f) : Promise.resolve(f ?? null);
  };
}

describe('dispersableExp: ¿da la respuesta para la dispersión?', () => {
  it('sí con una lista de 3 o más territorios; no con menos, sin lista o sin respuesta', () => {
    expect(dispersableExp(cruce(3, '2024'))).toBe(true);
    expect(dispersableExp(cruce(19, '2024'))).toBe(true);
    expect(dispersableExp(cruce(2, '2024'))).toBe(false);
    expect(dispersableExp({ periodo: '2024', territorios: 'abc' })).toBe(false);
    expect(dispersableExp({ periodos: ['2024'] })).toBe(false);
    expect(dispersableExp(null)).toBe(false);
  });
});

describe('frescoExp: el periodo dibujado, pedido a su propio fichero', () => {
  const copia = cruce(3, '2024');
  it('pide el fichero del periodo y devuelve sus datos si dan para la dispersión', async () => {
    const pedidas: string[] = [];
    const nuevo = cruce(4, '2024', 5000);
    expect(await frescoExp(cargador(null, { '2024': nuevo }, pedidas), PAR, copia)).toBe(nuevo);
    expect(pedidas).toEqual([`${DIR}2024.json`]);
  });
  it.each([
    ['no existe (404)', null],
    ['no da para la dispersión', cruce(2, '2024', 5000)],
    ['no se puede leer (sin red y sin copia)', new Error('sin red')],
  ])('si el fichero %s, la copia de la lista', async (_caso, fichero) => {
    expect(await frescoExp(cargador(null, { '2024': fichero }, []), PAR, copia)).toBe(copia);
  });
});

describe('decidirExp con datos al día', () => {
  it('la dispersión se dibuja con lo que da `fresco`', async () => {
    const nuevo = cruce(3, '2024', 7000);
    const html = await decidirExp(() => Promise.resolve(null), PAR, ['2024'], cruce(3, '2024'), pet({ fresco: () => Promise.resolve(nuevo) }));
    expect(html).toBe(vistaExp(nuevo, false, 'Renta', 'Paro'));
  });
});

describe('cruceParExp: con red, el Explorador dibuja los datos al día del servidor', () => {
  const lista = (c: CruceExp): unknown => ({ periodos: ['2024'], cruces: { '2024': c } });
  it('si el fichero del periodo cambió, dibuja el fichero y no la copia de la lista', async () => {
    const pedidas: string[] = [];
    const nuevo = cruce(3, '2024', 9000);
    const html = await cruceParExp(cargador(lista(cruce(3, '2024')), { '2024': nuevo }, pedidas), pet());
    expect(html).toBe(vistaExp(nuevo, false, 'Renta', 'Paro'));
    expect(pedidas).toEqual([`${DIR}periodos.json`, `${DIR}2024.json`]);
  });
  it('si el fichero no se puede leer, dibuja la copia de la lista', async () => {
    const copia = cruce(3, '2024');
    const html = await cruceParExp(cargador(lista(copia), { '2024': new Error('sin red') }, []), pet());
    expect(html).toBe(vistaExp(copia, false, 'Renta', 'Paro'));
  });
  it('si la lista no trae las respuestas, cada periodo se pide una sola vez a su fichero', async () => {
    const pedidas: string[] = [];
    const f = cruce(3, '2024', 4000);
    const html = await cruceParExp(cargador({ periodos: ['2024'] }, { '2024': f }, pedidas), pet());
    expect(html).toBe(vistaExp(f, false, 'Renta', 'Paro'));
    expect(pedidas).toEqual([`${DIR}periodos.json`, `${DIR}2024.json`]);
  });
});
