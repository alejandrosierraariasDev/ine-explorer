import { describe, expect, it } from 'vitest';
import { decidirExp, montarExp, pintarExp, vistaExp, type CargadorExp, type ElementoExp, type PeticionExp } from './explorador-view.js';

const AVISO = 'No hay suficientes datos en común para comparar estos indicadores';
const FALLO = 'No se han podido cargar los datos del cruce.';
const ORDEN = ['renta', 'paro', 'ipc', 'ocupados'];
const ts = (n: number) => Array.from({ length: n }, (_, i) => ({ nombre: `T${i}`, valor_a: i + 1, valor_b: (i + 1) * 3 - (i % 2) }));
const cruce = (n: number, periodo: string) => ({ periodo, territorios: ts(n).map((t) => ({ ...t, valor_a: t.valor_a * Number(periodo), valor_b: t.valor_b + (Number(periodo) % 2) * 7 + Number(periodo) })) });
const pet = (a: string, b: string): PeticionExp => ({ a, b, nombreA: a, nombreB: b, orden: ORDEN, vigente: () => true });

/** Cargador falso de un par `dir` con `periodos` y `territorios` por periodo; registra las rutas pedidas; fuera del par, 404 (null). */
function cargador(dir: string, periodos: string[], territorios: number, pedidas: string[] = []): CargadorExp & { pedidas: string[] } {
  const f = (ruta: string): Promise<unknown> => {
    pedidas.push(ruta);
    if (!ruta.startsWith(dir)) return Promise.resolve(null);
    const fichero = ruta.slice(dir.length).replace('.json', '');
    return Promise.resolve(fichero === 'periodos' ? { periodos } : cruce(territorios, fichero));
  };
  return Object.assign(f, { pedidas });
}
const salida = (): ElementoExp => ({ value: '', innerHTML: '', addEventListener: () => undefined });
const cruces = (pedidas: string[]): string[] => pedidas.filter((r) => r.startsWith('data/cruce/') && !r.endsWith('periodos.json'));
const sinGrafico = (html: string): void => {
  expect(html).toContain(`>${AVISO}</p>`);
  for (const t of ['grafico-propuesto', 'valor-r', 'frase-relacion', 'grafico-punto']) expect(html).not.toContain(t);
};

describe('aviso de datos insuficientes: decidido con una sola carga de «cruce»', () => {
  it.each([0, 1, 2])('con %i territorios y periodos en común: aviso, sin gráfico, r ni frase y 1 carga del cruce', async (n) => {
    const s = salida();
    const c = cargador('data/cruce/ipc/ocupados/', ['2020', '2021'].slice(0, Math.max(n, 1)), n);
    await pintarExp(s, c, pet('ipc', 'ocupados'));
    sinGrafico(s.innerHTML);
    expect(cruces(c.pedidas)).toHaveLength(1);
  });
  it('2 territorios y 2 periodos: aviso tras 1 sola carga del cruce de la pareja', async () => {
    const s = salida();
    const c = cargador('data/cruce/ipc/ocupados/', ['2020', '2021'], 2);
    await pintarExp(s, c, pet('ipc', 'ocupados'));
    sinGrafico(s.innerHTML);
    expect(c.pedidas).toEqual(['data/cruce/ipc/ocupados/periodos.json', 'data/cruce/ipc/ocupados/2021.json']);
  });
  it('404 en los periodos (0 en común): aviso de insuficientes, no de fallo', async () => {
    const s = salida();
    await pintarExp(s, cargador('otro/', [], 0), pet('ipc', 'ocupados'));
    sinGrafico(s.innerHTML);
  });
  it('503 o error de red: aviso de fallo de carga', async () => {
    const s = salida();
    await pintarExp(s, () => Promise.reject(new Error('HTTP 503')), pet('ipc', 'ocupados'));
    expect(s.innerHTML).toContain(FALLO);
    expect(s.innerHTML).not.toContain(AVISO);
  });
});

describe('con 3 o más puntos en común, el gráfico', () => {
  it('3 territorios: dispersión con 3 puntos y r', async () => {
    const s = salida();
    const c = cargador('data/cruce/ipc/ocupados/', ['2020'], 3);
    await pintarExp(s, c, pet('ipc', 'ocupados'));
    expect(s.innerHTML).toContain('data-chart-type="dispersion"');
    expect(s.innerHTML.match(/data-testid="grafico-punto"/g)).toHaveLength(3);
    expect(s.innerHTML).toContain('data-testid="valor-r"');
    expect(s.innerHTML).not.toContain(AVISO);
  });
  it.each([3, 4])('2 territorios y %i periodos: líneas con r, sin repetir la carga del último periodo', async (n) => {
    const s = salida();
    const periodos = ['2020', '2021', '2022', '2023'].slice(0, n);
    const c = cargador('data/cruce/ipc/ocupados/', periodos, 2);
    await pintarExp(s, c, pet('ipc', 'ocupados'));
    expect(s.innerHTML).toContain('data-chart-type="lineas"');
    expect(s.innerHTML.match(/data-testid="grafico-propuesto"/g)).toHaveLength(1);
    expect(s.innerHTML).toContain('data-testid="valor-r"');
    expect(s.innerHTML).not.toContain(AVISO);
    expect(cruces(c.pedidas).sort((x, y) => x.localeCompare(y))).toEqual(periodos.map((p) => `data/cruce/ipc/ocupados/${p}.json`));
  });
  it('una pareja no preparada (ipc y paro) pide sus periodos en el orden de los datos', async () => {
    const c = cargador('data/cruce/paro/ipc/', ['2020', '2021', '2022'], 1);
    const s = salida();
    await pintarExp(s, c, pet('ipc', 'paro'));
    expect(c.pedidas[0]).toBe('data/cruce/paro/ipc/periodos.json');
    expect(s.innerHTML).toContain('data-chart-type="lineas"');
  });
});

describe('decidirExp: las ramas del recuento', () => {
  const par = { x: 'ipc', y: 'ocupados', invertido: false };
  it('con 3 territorios no carga nada más y da la dispersión', async () => {
    const c = cargador('x/', [], 0);
    expect(await decidirExp(c, par, ['2020'], cruce(3, '2020'), pet('ipc', 'ocupados'))).toBe(vistaExp(cruce(3, '2020'), false, 'ipc', 'ocupados'));
    expect(c.pedidas).toEqual([]);
  });
  it('sin cruce del último periodo (404) y menos de 3 periodos: aviso', async () => {
    expect(await decidirExp(cargador('x/', [], 0), par, ['2019', '2020'], null, pet('ipc', 'ocupados'))).toBe(`<div data-testid="explorador-aviso-pocos-datos"><p class="exp-aviso" data-testid="explorador-aviso" role="status">${AVISO}</p></div>`);
  });
  it('los periodos sin cruce (404) no cuentan: con 3 periodos y solo 2 con datos, aviso', async () => {
    const c: CargadorExp = (r) => Promise.resolve(r === '2019' ? null : cruce(1, '2020'));
    sinGrafico(await decidirExp(c, par, ['2019', '2020', '2021'], cruce(1, '2021'), pet('ipc', 'ocupados')));
  });
});

const espera = async (): Promise<void> => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
};

describe('cambio de pareja sin recargar', () => {
  const elemento = (value: string): ElementoExp & { fn?: () => void } => {
    const e: ElementoExp & { fn?: () => void } = {
      value,
      innerHTML: '',
      addEventListener: (_t, fn) => {
        e.fn = fn;
      },
    };
    return e;
  };
  const pares: CargadorExp = (r) => {
    const [dir, n] = r.startsWith('data/cruce/ipc/ocupados/') ? ['data/cruce/ipc/ocupados/', 2] as const : ['data/cruce/renta/ipc/', 3] as const;
    return cargador(dir, ['2020'], n)(r);
  };
  it('de 2 a 3 puntos quita el aviso y dibuja el gráfico con r; de 3 a 2 vuelve el aviso', async () => {
    const [a, b, s] = [elemento('ipc'), elemento('ocupados'), elemento('')];
    const ids: Record<string, ElementoExp> = { 'exp-a': a, 'exp-b': b, 'exp-salida': s };
    montarExp({ getElementById: (id) => ids[id] ?? null }, pares, ORDEN, {});
    await espera();
    sinGrafico(s.innerHTML);
    a.value = 'renta';
    b.value = 'ipc';
    b.fn?.();
    await espera();
    expect(s.innerHTML).not.toContain(AVISO);
    expect(s.innerHTML.match(/data-testid="grafico-propuesto"/g)).toHaveLength(1);
    expect(s.innerHTML).toContain('data-testid="valor-r"');
    a.value = 'ipc';
    b.value = 'ocupados';
    a.fn?.();
    await espera();
    sinGrafico(s.innerHTML);
  });
});
