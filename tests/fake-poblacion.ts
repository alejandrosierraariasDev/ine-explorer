import type { Fixtures } from './fixtures-type.js';

// FACT-76: doble del MCP del INE para la población residente por sexo y grupo quinquenal de edad (Estadística Continua
// de Población, tabla 56934). Tiene la forma de las respuestas del MCP real, pero las cifras son DATOS DE PRUEBA:
// 21 grupos (0-4 … 100+), 2021-2024, con dos fechas por año (1 de enero y 1 de julio).

export const GRUPOS_PRUEBA = Array.from({ length: 21 }, (_, i) => (i === 20 ? '100 y más años' : `De ${i * 5} a ${i * 5 + 4} años`));
export const ETIQUETAS_PRUEBA = Array.from({ length: 21 }, (_, i) => (i === 20 ? '100+' : `${i * 5}-${i * 5 + 4}`));
export const ANIOS_PRUEBA = [2021, 2022, 2023, 2024];

/** Valor de prueba: depende del sexo (0 hombres, 1 mujeres), el grupo y el año. */
export const valorPrueba = (sexo: number, grupo: number, anio: number): number => 100000 + 10000 * (20 - grupo) + sexo * 5000 + (anio - 2021) * 700 + grupo * 13;

function observaciones(sexo: number, grupo: number): unknown[] {
  return ANIOS_PRUEBA.flatMap((anio) => [
    { Fecha: `${anio}-07-01T00:00:00.000+02:00`, TipoDato: { Nombre: 'Definitivo', Codigo: 'D' }, Periodo: { Codigo: '07', Nombre: 'S2' }, Anyo: anio, Valor: valorPrueba(sexo, grupo, anio) + 1 },
    { Fecha: `${anio}-01-01T00:00:00.000+01:00`, TipoDato: { Nombre: 'Definitivo', Codigo: 'D' }, Periodo: { Codigo: '01', Nombre: 'S1' }, Anyo: anio, Valor: valorPrueba(sexo, grupo, anio) },
  ]).reverse();
}

export function poblacionFixtures(): Fixtures {
  const step1 = { operations: [{ Id: 25, Nombre: 'Índice de Precios de Consumo (IPC)', Codigo: 'IPC' }, { Id: 22, Nombre: 'Estadística Continua de Población (ECP)', Codigo: 'ECP' }] };
  const step2 = {
    results_by_operation: [
      {
        operation_id: '22',
        tables: [
          { Id: 56937, Nombre: 'Población residente por fecha, sexo, grupo quinquenal de edad y nacionalidad', FK_Periodicidad: 6 },
          { Id: 56934, Nombre: 'Población residente por fecha, sexo y edad (grupos quinquenales)', FK_Periodicidad: 6 },
          { Id: 56940, Nombre: 'Población residente por comunidad autónoma, sexo y edad (grupos quinquenales)', FK_Periodicidad: 6 },
        ],
      },
    ],
  };
  const step3 = { results_by_table: [{ table_id: '56934', selected_variables: [{ Id: 1, Nombre: 'Totales Territoriales' }, { Id: 2, Nombre: 'Sexo' }, { Id: 3, Nombre: 'Edad (grupos quinquenales)' }] }] };
  const grupo = (group_id: string, selected_values: unknown[]): unknown => ({ table_id: '56934', group_id, selected_values });
  const step4 = {
    results: [
      grupo('1', [{ Id: 16473, FK_Variable: 349, Nombre: 'Total Nacional' }]),
      grupo('2', [{ Id: 452, FK_Variable: 18, Nombre: 'Hombres' }, { Id: 453, FK_Variable: 18, Nombre: 'Mujeres' }, { Id: 454, FK_Variable: 18, Nombre: 'Total' }]),
      grupo('3', [{ Id: 1, FK_Variable: 356, Nombre: 'Todas las edades' }, ...GRUPOS_PRUEBA.map((Nombre, i) => ({ Id: 100 + i, FK_Variable: 356, Nombre }))]),
    ],
  };
  const series = ['Hombres', 'Mujeres'].flatMap((sexo, s) => GRUPOS_PRUEBA.map((g, i) => ({ COD: `ECP${s}${i}`, Nombre: `Total Nacional. ${sexo}. ${g}. `, Data: observaciones(s, i) })));
  const step5 = { results: [{ table_id: '56934', source: { table: { id: '56934', url: 'https://www.ine.es/jaxiT3/Tabla.htm?t=56934' } }, results: series }] };
  return [step1, step2, step3, step4, step5] as unknown as Fixtures;
}
