import { grabadasPob } from '../src/grabado.js';
import type { Fixtures } from './fixtures-type.js';

// FACT-76: respuestas grabadas del MCP real del INE para la población residente por sexo y edad simple (Estadística
// Continua de Población, tabla 56934, 25-12-2026): el último periodo (1 de enero de 2026) y el primer año (1971, dos
// fechas). Los tests las modifican para simular otras respuestas.

/** Grupos que salen de las respuestas grabadas: de 5 en 5 años hasta el grupo abierto «85 y más años» del INE. */
export const ETIQUETAS_GRABADAS = [...Array.from({ length: 17 }, (_, i) => `${String(i * 5)}-${String(i * 5 + 4)}`), '85+'];

/** Primer y último año de las respuestas grabadas. */
export const ANIOS_GRABADOS = [1971, 2026];

export function poblacionFixtures(): Fixtures {
  return grabadasPob() as Fixtures;
}

/** Tabla nacional del INE por grupo quinquenal de edad (su código no empieza por NAC: lo dice el nombre). */
export const TABLA_QUINQUENAL = { Id: 31304, Nombre: 'Población residente por fecha, sexo y grupo quinquenal de edad. Total nacional', Codigo: 'ECP_SEXO_EDADQ', FK_Periodicidad: 3, Anyo_Periodo_ini: '2002' };

/** Los 21 grupos que publica esa tabla: «De 0 a 4 años» … «De 95 a 99 años» y «100 y más años». */
export const NOMBRES_QUINQUENALES = [...Array.from({ length: 20 }, (_, i) => `De ${String(i * 5)} a ${String(i * 5 + 4)} años`), '100 y más años'];

/** Sus etiquetas en la pirámide. */
export const ETIQUETAS_QUINQUENALES = [...Array.from({ length: 20 }, (_, i) => `${String(i * 5)}-${String(i * 5 + 4)}`), '100+'];

/** Valor de un grupo (índice), sexo (0 hombres, 1 mujeres) y año: distinto en cada celda. */
export const valorQuinquenal = (grupo: number, sexo: number, anio: number): number => 100000 + grupo * 1000 + sexo * 100 + (anio - 2000);

const ANIOS_QUINQUENALES = Array.from({ length: 24 }, (_, i) => 2002 + i);

/**
 * Las respuestas grabadas con la tabla quinquenal nacional añadida al paso 2 (junto a las de edad simple) y sus pasos 3–5:
 * 21 grupos para los dos sexos, de 2002 a 2025.
 */
export function quinquenalFixtures(): Fixtures {
  const fx = poblacionFixtures();
  const id = String(TABLA_QUINQUENAL.Id);
  const op = fx[1].results_by_operation[0];
  if (op !== undefined) op.tables = [...op.tables, TABLA_QUINQUENAL];
  fx[2] = { results_by_table: [{ table_id: id, selected_variables: [{ Id: 1, Nombre: 'Sexo' }, { Id: 2, Nombre: 'Edad (grupos quinquenales)' }] }] };
  const edades = NOMBRES_QUINQUENALES.map((Nombre, i) => ({ Id: 500 + i, FK_Variable: 20, Nombre }));
  const sexos = ['Ambos sexos', 'Hombres', 'Mujeres'].map((Nombre, i) => ({ Id: 10 + i, FK_Variable: 18, Nombre }));
  fx[3] = { results: [{ table_id: id, group_id: '1', selected_values: sexos }, { table_id: id, group_id: '2', selected_values: [{ Id: 499, FK_Variable: 20, Nombre: 'Todas las edades' }, ...edades] }] };
  const series = ['Hombres', 'Mujeres'].flatMap((sexo, s) =>
    NOMBRES_QUINQUENALES.map((edad, g) => ({ Nombre: `Total Nacional. ${sexo}. ${edad}. Población. Número.`, Data: ANIOS_QUINQUENALES.map((Anyo) => ({ Fecha: `${String(Anyo)}-01-01T00:00:00.000+01:00`, Anyo, Valor: valorQuinquenal(g, s, Anyo) })) })),
  );
  fx[4] = { results: [{ table_id: id, source: { table: { url: `https://www.ine.es/jaxiT3/Tabla.htm?t=${id}` } }, results: series }] } as unknown as Fixtures[4];
  return fx;
}
