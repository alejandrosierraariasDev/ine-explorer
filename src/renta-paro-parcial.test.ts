import { describe, expect, it } from 'vitest';
import { PARO, RENTA } from './cruce.js';
import { downloadRentaParoParcial, esDato, indicadorParcialOf, RP_PLANS, serieDe } from './renta-paro-data.js';
import type { Table, Value } from './steps.js';
import { CCAA, paroDe, rentaDe, rentaParoMcp, VALORES } from '../tests/renta-paro-mcp.js';

const T = (Id: number): Table => ({ Id, FK_Periodicidad: 12, Nombre: 'x' });
const V = (Id: number, Nombre: string): Value => ({ Id, Nombre, FK_Variable: 70 });
const renta = RP_PLANS[0] as (typeof RP_PLANS)[number];
const territorios = CCAA.slice(0, 3).map(([id, n]) => V(id, n));

describe('esDato: solo las observaciones con año entero y valor numérico', () => {
  it('acepta año y valor numéricos y rechaza lo demás', () => {
    expect(esDato({ Anyo: 2022, Valor: 0 })).toBe(true);
    for (const o of [{ Anyo: 2022, Valor: null }, { Anyo: 2022, Valor: '1' }, { Anyo: 2022, Valor: NaN }, { Valor: 1 }, { Anyo: 2022.5, Valor: 1 }]) {
      expect(esDato(o as never), JSON.stringify(o)).toBe(false);
    }
  });
});

describe('serieDe: la serie que nombra al territorio o la de su posición', () => {
  it('por nombre; si no lo nombra ninguna, por posición solo si hay tantas series como territorios', () => {
    const choice = { territorios, fijos: [] };
    const porNombre = [{ Nombre: 'Aragón. Renta' }, { Nombre: 'Andalucía. Renta' }, { Nombre: 'Asturias, Principado de. Renta' }];
    expect(serieDe(porNombre, choice, 0)).toBe(porNombre[1]);
    const sinNombre = [{ Nombre: 'a' }, { Nombre: 'b' }, { Nombre: 'c' }];
    expect(serieDe(sinNombre, choice, 2)).toBe(sinNombre[2]);
    expect(serieDe(sinNombre.slice(1), choice, 1)).toBeUndefined();
  });
});

describe('indicadorParcialOf: lo que trae el INE, sin inventar', () => {
  it('se queda los territorios con algún año con dato y descarta las observaciones sin dato', () => {
    const series = [
      { Nombre: 'Andalucía. Renta', Data: [{ Anyo: 2022, Valor: 7 }, { Anyo: 2021, Valor: null }] },
      { Nombre: 'Aragón. Renta', Data: [{ Anyo: 2022, Valor: null }] },
    ];
    const b = indicadorParcialOf(renta, T(9947), { territorios, fijos: [] }, series as never);
    expect(b).toEqual({
      nombre: 'Renta neta media por persona',
      unidad: '€',
      fuente: 'INE – Encuesta de Condiciones de Vida (https://www.ine.es/jaxiT3/Tabla.htm?t=9947)',
      territorios: { andalucia: { nombre: 'Andalucía', datos: { '2022': 7 } } },
    });
  });
  it('una serie sin Data no aporta ningún territorio', () => {
    expect(indicadorParcialOf(renta, T(1), { territorios, fijos: [] }, [{ Nombre: 'Andalucía. Renta' }]).territorios).toEqual({});
  });
});

describe('downloadRentaParoParcial: los 5 pasos del MCP sin exigir los 19 territorios', () => {
  it('con renta solo en dos territorios, renta de esos dos y paro de los 19', async () => {
    const mcp = rentaParoMcp({ renta: (i, anyo) => (i < 2 ? rentaDe(i, anyo) : null), paro: VALORES.paro });
    const s = await downloadRentaParoParcial({ url: 'http://mcp.test/mcp', fetcher: mcp.fetcher }, new Date('2026-12-28T10:00:00Z'));
    expect(s.fecha_descarga).toBe('2026-12-28');
    expect(s.indicadores[RENTA]?.territorios).toEqual({
      andalucia: { nombre: 'Andalucía', datos: { '2021': rentaDe(0, 2021), '2022': rentaDe(0, 2022), '2023': rentaDe(0, 2023) } },
      aragon: { nombre: 'Aragón', datos: { '2021': rentaDe(1, 2021), '2022': rentaDe(1, 2022), '2023': rentaDe(1, 2023) } },
    });
    expect(Object.keys(s.indicadores[PARO]?.territorios ?? {})).toHaveLength(19);
    expect(s.indicadores[PARO]?.territorios['andalucia']?.datos['2022']).toBeCloseTo(paroDe(0, 2022), 5);
  });
});
