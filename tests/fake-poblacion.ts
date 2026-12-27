import { grabadasPob } from '../src/grabado.js';
import { fakeMcp } from './fake.js';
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

/** Valor de una celda: grupo (índice), sexo (0 hombres, 1 mujeres) y año. */
export type ValorCelda = (grupo: number, sexo: number, anio: number) => number;

/**
 * Datos de la tabla quinquenal de 2002 a 2026 con `valor` en cada celda, aunque sus metadatos (paso 2) digan que empieza
 * en 1971: así se ve que los años salen de los datos que llegan y no de Anyo_Periodo_ini.
 */
export function quinquenalServida(valor: ValorCelda): Fixtures {
  const fx = quinquenalFixtures();
  const op = fx[1].results_by_operation[0];
  if (op !== undefined) op.tables = op.tables.map((t) => (t.Id === TABLA_QUINQUENAL.Id ? { ...TABLA_QUINQUENAL, Anyo_Periodo_ini: '1971' } : t));
  const anios = Array.from({ length: 25 }, (_, i) => 2002 + i);
  const series = ['Hombres', 'Mujeres'].flatMap((sexo, s) =>
    NOMBRES_QUINQUENALES.map((edad, g) => ({ Nombre: `Total Nacional. ${sexo}. ${edad}. Población. Número.`, Data: anios.map((Anyo) => ({ Fecha: `${String(Anyo)}-01-01T00:00:00.000+01:00`, Anyo, Valor: valor(g, s, Anyo) })) })),
  );
  fx[4] = { results: [{ table_id: String(TABLA_QUINQUENAL.Id), source: { table: { url: `https://www.ine.es/jaxiT3/Tabla.htm?t=${String(TABLA_QUINQUENAL.Id)}` } }, results: series }] } as unknown as Fixtures[4];
  return fx;
}

interface PeticionDatos { table_id: string; nult?: number; date?: string }
interface SerieFake { Nombre: string; Data: Array<{ Anyo: number }> }

/** ¿Está el año dentro del rango `AAAAMMDD:AAAAMMDD` (el fin puede faltar)? */
function enRango(anio: number, date: string): boolean {
  const [ini = '', fin = ''] = date.split(':');
  const desde = Number(ini.slice(0, 4));
  return anio >= desde && (fin === '' || anio <= Number(fin.slice(0, 4)));
}

/** Observaciones que el MCP real devuelve para una petición del paso 5: las `nult` últimas, o las del rango de fechas. */
function filtrarSerie(s: SerieFake, r: PeticionDatos): SerieFake {
  const orden = [...s.Data].sort((a, b) => b.Anyo - a.Anyo);
  if (r.nult !== undefined) return { ...s, Data: orden.slice(0, r.nult) };
  return { ...s, Data: orden.filter((o) => enRango(o.Anyo, String(r.date))) };
}

/**
 * Doble del MCP que filtra el paso 5 como el real: con `nult` solo las últimas observaciones de cada serie y con `date`
 * solo las del rango; una entrada por petición. `datos` se lee en cada descarga (los tests pueden cambiarlo).
 */
export function fakePoblacionFiltrada(datos: () => Fixtures): ReturnType<typeof fakeMcp> & { descargas: () => number } {
  const fake: ReturnType<typeof fakeMcp> = fakeMcp(() => {
    const fx = datos();
    const peticiones = (fake.args[fake.args.length - 1]?.requests ?? []) as PeticionDatos[];
    const base = fx[4].results[0] as unknown as { table_id: string; source: unknown; results: SerieFake[] };
    fx[4] = { results: peticiones.map((r) => ({ table_id: r.table_id, source: base.source, results: base.results.map((s) => filtrarSerie(s, r)) })) } as unknown as Fixtures[4];
    return fx;
  });
  return { ...fake, descargas: () => fake.args.filter((a) => Array.isArray(a.requests) && (a.requests as PeticionDatos[]).some((r) => 'tv' in r)).length };
}

/** Tabla de población por sexo y grupo quinquenal de edad de las comunidades autónomas. */
export const TABLA_CCAA = { Id: 56940, Nombre: 'Población residente por fecha, sexo y grupo quinquenal de edad. Comunidades autónomas', Codigo: 'ECP_CCAA', FK_Periodicidad: 3, Anyo_Periodo_ini: '2002' };

/** Valor de una celda de la comunidad de datos: el nacional más un desplazamiento fijo. */
export const valorCcaa: ValorCelda = (g, s, a) => valorQuinquenal(g, s, a) - 70000;

/**
 * Las respuestas grabadas con la tabla de las comunidades autónomas como única tabla de población: sus tres variables
 * (sexo, edad y comunidad, con el total y dos comunidades) y los datos de la comunidad servida («Galicia»), de 2002 a 2025.
 */
export function ccaaFixtures(): Fixtures {
  const fx = quinquenalFixtures();
  const id = String(TABLA_CCAA.Id);
  const op = fx[1].results_by_operation[0];
  if (op !== undefined) op.tables = [TABLA_CCAA];
  fx[2] = { results_by_table: [{ table_id: id, selected_variables: [{ Id: 1, Nombre: 'Sexo' }, { Id: 2, Nombre: 'Edad (grupos quinquenales)' }, { Id: 3, Nombre: 'Comunidades y Ciudades Autónomas' }] }] };
  const comunidades = ['Total Nacional', '01 Andalucía', '12 Galicia'].map((Nombre, i) => ({ Id: 900 + i, FK_Variable: 30, Nombre }));
  const previo = fx[3].results.filter((r) => r.group_id !== '3');
  fx[3] = { results: [...previo.map((r) => ({ ...r, table_id: id })), { table_id: id, group_id: '3', selected_values: comunidades }] } as unknown as Fixtures[3];
  const series = ['Hombres', 'Mujeres'].flatMap((sexo, s) =>
    NOMBRES_QUINQUENALES.map((edad, g) => ({ Nombre: `Galicia. ${sexo}. ${edad}. Población. Número.`, Data: ANIOS_QUINQUENALES.map((Anyo) => ({ Fecha: `${String(Anyo)}-01-01T00:00:00.000+01:00`, Anyo, Valor: valorCcaa(g, s, Anyo) })) })),
  );
  fx[4] = { results: [{ table_id: id, source: { table: { url: `https://www.ine.es/jaxiT3/Tabla.htm?t=${id}` } }, results: series }] } as unknown as Fixtures[4];
  return fx;
}
