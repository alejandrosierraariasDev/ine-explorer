import type { Fixtures } from './fixtures-type.js';

/** Trimestres del doble (2024-T1 a 2026-T3) y ocupados (miles de personas) de cada sector, con la forma de la EPA. */
const ROMANO = ['I', 'II', 'III', 'IV'];
const BASE = { Agricultura: 790, Industria: 2960, Construcción: 1490, Servicios: 17300 } as const;

export type Sector = keyof typeof BASE;

function observaciones(sector: Sector, ultimo: number): unknown[] {
  const out: unknown[] = [];
  for (let n = ultimo; n >= 0; n--) {
    const anyo = 2024 + Math.floor(n / 4);
    const q = n % 4;
    out.push({
      Fecha: `${anyo}-${String(q * 3 + 1).padStart(2, '0')}-01T00:00:00.000+01:00`,
      TipoDato: { Nombre: 'Definitivo', Codigo: 'D' },
      Periodo: { Codigo: ROMANO[q], Nombre: `T${q + 1}` },
      Anyo: anyo,
      Valor: Math.round((BASE[sector] + n * (sector === 'Servicios' ? 55.3 : 4.1)) * 10) / 10,
    });
  }
  return out;
}

const orden: Sector[] = ['Servicios', 'Agricultura', 'Construcción', 'Industria'];

/** Respuestas del MCP para «ocupados por sector» de la EPA (operación 30), en la forma real de cada paso. */
export function epaFixtures(ultimo = 10): Fixtures {
  const valores = (id: number, nombres: string[], fk: number): unknown[] => nombres.map((Nombre, i) => ({ Id: id + i, FK_Variable: fk, Nombre, Codigo: String(i) }));
  const step1 = { operations: [{ Id: 25, Nombre: 'Índice de Precios de Consumo (IPC)', Codigo: 'IPC' }, { Id: 30, Nombre: 'Encuesta de Población Activa (EPA)', Codigo: 'EPA' }] };
  const step2 = {
    results_by_operation: [
      {
        operation_id: '30',
        tables: [
          { Id: 65138, Nombre: 'Ocupados por comunidad autónoma y sector económico', FK_Periodicidad: 3 },
          { Id: 4128, Nombre: 'Ocupados por sexo y sector económico. Valores absolutos y porcentajes', FK_Periodicidad: 3 },
        ],
      },
    ],
  };
  const step3 = {
    results_by_table: [
      {
        table_id: '4128',
        selected_variables: [
          { Id: 1, Nombre: 'Sexo' },
          { Id: 2, Nombre: 'Sectores económicos' },
          { Id: 3, Nombre: 'Tipo de dato' },
        ],
      },
    ],
  };
  const grupo = (group_id: string, selected_values: unknown[]): unknown => ({ table_id: '4128', group_id, selected_values });
  const step4 = {
    results: [
      grupo('1', valores(100, ['Hombres', 'Mujeres', 'Ambos sexos'], 11)),
      grupo('2', valores(200, ['Total', ...orden], 12)),
      grupo('3', valores(300, ['Porcentaje respecto del total de cada sexo', 'Dato base'], 13)),
    ],
  };
  const serie = (s: Sector): unknown => ({ COD: `EPA${s}`, Nombre: `Total Nacional. Ambos sexos. ${s}. Dato base. `, Unidad: { Nombre: 'Miles de personas' }, Data: observaciones(s, ultimo) });
  const step5 = {
    results: [
      { table_id: '4128', source: { table: { id: '4128', name: 'Ocupados por sexo y sector económico', url: 'https://www.ine.es/jaxiT3/Tabla.htm?t=4128' } }, results: orden.map(serie) },
    ],
  };
  return [step1, step2, step3, step4, step5] as unknown as Fixtures;
}
