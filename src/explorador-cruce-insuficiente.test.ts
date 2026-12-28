import { describe, expect, it } from 'vitest';
import { porPeriodosExp, pintarExp, vistaExp, type CargadorExp, type ElementoExp, type RutasExp } from './explorador-view.js';

const AVISO = 'No hay suficientes datos en común para comparar estos indicadores';
const RUTAS: RutasExp = { periodos: 'p.json', cruce: 'c/', base: 'x', otro: 'y', tiempo: { a: 'a', b: 'b', dir: 'd/' } };
const ts = (n: number) => Array.from({ length: n }, (_, i) => ({ nombre: `T${i}`, valor_a: i + 1, valor_b: (i + 1) * 3 - (i % 2) }));
const cruce = (n: number, periodo: string) => ({ periodo, territorios: ts(n).map((t) => ({ ...t, valor_a: t.valor_a * Number(periodo || 1), valor_b: t.valor_b + (Number(periodo) % 2) * 7 + Number(periodo) })) });
const pet = { modo: 'directo' as const, nombreA: 'A', nombreB: 'B', vigente: () => true };

function cargador(periodos: string[], territorios: number): CargadorExp {
  return (ruta) => Promise.resolve(ruta === 'p.json' ? { periodos } : cruce(territorios, ruta.replace('c/', '').replace('.json', '')));
}

describe('aviso de datos insuficientes', () => {
  it.each([0, 1, 2])('con %i territorios hay aviso, sin gráfico, r ni frase', (n) => {
    const v = vistaExp(cruce(n, '2020'), false, 'A', 'B');
    expect(v).toContain(`>${AVISO}</p>`);
    for (const t of ['grafico-propuesto', 'valor-r', 'frase-relacion', 'grafico-punto']) expect(v).not.toContain(t);
  });
  it('con 3 territorios hay gráfico, r y frase, sin aviso', () => {
    const v = vistaExp(cruce(3, '2020'), false, 'A', 'B');
    expect(v).not.toContain(AVISO);
    expect(v.match(/data-testid="grafico-punto"/g)).toHaveLength(3);
    for (const t of ['grafico-propuesto', 'valor-r', 'frase-relacion']) expect(v).toContain(t);
  });
});

describe('recuento por periodos', () => {
  it('con 2 territorios y 4 periodos se dibuja el gráfico de líneas', async () => {
    const r = await porPeriodosExp(cargador(['1', '2', '3', '4'], 2), RUTAS, cruce(2, '4'), pet);
    expect(r).toHaveProperty('html');
    expect((r as { html: string }).html).not.toContain(AVISO);
    expect((r as { html: string }).html).toContain('grafico-propuesto');
  });
  it('con 2 territorios y 2 periodos devuelve el cruce (aviso)', async () => {
    const c = cruce(2, '2');
    expect(await porPeriodosExp(cargador(['1', '2'], 2), RUTAS, c, pet)).toBe(c);
  });
  it('sin lista de periodos devuelve el cruce', async () => {
    const c = cruce(2, '2');
    expect(await porPeriodosExp(() => Promise.resolve(null), RUTAS, c, pet)).toBe(c);
  });
});

describe('pintarExp con pocos datos', () => {
  const salida = (): ElementoExp => ({ value: '', innerHTML: '', addEventListener: () => undefined });
  it('2 territorios y 2 periodos: aviso', async () => {
    const s = salida();
    await pintarExp(s, cargador(['1', '2'], 2), RUTAS, pet);
    expect(s.innerHTML).toContain(AVISO);
  });
  it('2 territorios y 4 periodos: gráfico', async () => {
    const s = salida();
    await pintarExp(s, cargador(['1', '2', '3', '4'], 2), RUTAS, pet);
    expect(s.innerHTML).not.toContain(AVISO);
    expect(s.innerHTML).toContain('grafico-propuesto');
  });
  it('3 territorios: gráfico de dispersión', async () => {
    const s = salida();
    await pintarExp(s, cargador(['1'], 3), RUTAS, pet);
    expect(s.innerHTML).toContain('data-chart-type="scatter"');
  });
});
