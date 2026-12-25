import { fakeMcp, type Fake } from './fake.js';
import type { Fixtures } from './fixtures-type.js';

/** Nombres que da el INE a las comunidades y ciudades autónomas (grabados del MCP real, tabla 14506), con su total. */
export const NOMBRES_INE = [
  'Total Nacional',
  'Andalucía',
  'Aragón',
  'Asturias, Principado de',
  'Balears, Illes',
  'Canarias',
  'Cantabria',
  'Castilla y León',
  'Castilla - La Mancha',
  'Cataluña',
  'Comunitat Valenciana',
  'Extremadura',
  'Galicia',
  'Madrid, Comunidad de',
  'Murcia, Región de',
  'Navarra, Comunidad Foral de',
  'País Vasco',
  'Rioja, La',
  'Ceuta',
  'Melilla',
];

const SECTORES = ['Agricultura', 'Industria', 'Construcción', 'Servicios'] as const;
const BASE = [40, 120, 60, 700];
export const TABLA_CCAA = '65138';
/** Id del valor de cada comunidad en el paso 4 (el total nacional, 16473 como en el INE). */
export const idDe = (i: number): number => (i === 0 ? 16473 : 8996 + i);

/** Ocupados (miles) de un sector de la comunidad `i` en el trimestre `n` (0 = 2024-T1): distintos por comunidad. */
export const valorCcaa = (i: number, s: number, n: number): number => Math.round((BASE[s] ?? 0) * (1 + i / 10) * 10 + n) / 10;

function serie(i: number, s: number, ultimo: number): unknown {
  const nombre = NOMBRES_INE[i] ?? '';
  const Data: unknown[] = [];
  for (let n = ultimo; n >= 0; n--) {
    const anyo = 2024 + Math.floor(n / 4);
    Data.push({ Periodo: { Codigo: ['I', 'II', 'III', 'IV'][n % 4], Nombre: `T${(n % 4) + 1}` }, Anyo: anyo, Valor: valorCcaa(i, s, n) });
  }
  return { COD: `EPA${i}-${s}`, Nombre: `${nombre}. Ambos sexos. ${SECTORES[s] ?? ''}. Valor absoluto. `, Data };
}

/** Respuestas del MCP para los ocupados por sector y comunidad autónoma; el paso 5 sirve la comunidad pedida en `tv`. */
export function ccaaFixtures(tv: string[] = [], ultimo = 7): Fixtures {
  const step1 = { operations: [{ Id: 30, Nombre: 'Encuesta de Población Activa (EPA)', Codigo: 'EPA' }] };
  const step2 = {
    results_by_operation: [
      {
        operation_id: '30',
        tables: [
          { Id: 4128, Nombre: 'Ocupados por sexo y sector económico. Valores absolutos y porcentajes', FK_Periodicidad: 3 },
          { Id: 66088, Nombre: 'Ocupados por sector económico, sexo y comunidad autónoma. Valores absolutos', FK_Periodicidad: 12 },
          { Id: Number(TABLA_CCAA), Nombre: 'Ocupados por sector económico, sexo y comunidad autónoma. Valores absolutos', FK_Periodicidad: 3 },
        ],
      },
    ],
  };
  const step3 = {
    results_by_table: [
      {
        table_id: TABLA_CCAA,
        selected_variables: [
          { Id: 1, Nombre: 'Sexo' },
          { Id: 2, Nombre: 'Comunidades y Ciudades Autónomas' },
          { Id: 3, Nombre: 'Sector económico' },
        ],
      },
    ],
  };
  const grupo = (group_id: string, selected_values: unknown[]): unknown => ({ table_id: TABLA_CCAA, group_id, selected_values });
  const step4 = {
    results: [
      grupo('1', [{ Id: 451, FK_Variable: 18, Nombre: 'Total' }, { Id: 452, FK_Variable: 18, Nombre: 'Hombres' }]),
      grupo('2', NOMBRES_INE.map((Nombre, i) => ({ Id: idDe(i), FK_Variable: i === 0 ? 349 : 70, Nombre }))),
      grupo('3', ['Total', ...SECTORES].map((Nombre, i) => ({ Id: 500 + i, FK_Variable: 12, Nombre }))),
    ],
  };
  const ids = new Set(tv);
  const i = NOMBRES_INE.findIndex((_, k) => ids.has(`70:${String(idDe(k))}`) || ids.has(`349:${String(idDe(k))}`));
  const step5 = {
    results: [{ table_id: TABLA_CCAA, source: { table: { url: `https://www.ine.es/jaxiT3/Tabla.htm?t=${TABLA_CCAA}` } }, results: i < 0 ? [] : SECTORES.map((_, s) => serie(i, s, ultimo)) }],
  };
  return [step1, step2, step3, step4, step5] as unknown as Fixtures;
}

/** Doble del MCP (sesión y 5 pasos en orden) que sirve los ocupados de la comunidad que se le pide en el paso 5. */
export function fakeCcaaMcp(): Fake {
  const fake: Fake = fakeMcp(() => ccaaFixtures((fake.args.at(-1)?.requests as Array<{ tv?: string[] }> | undefined)?.[0]?.tv ?? []));
  return fake;
}
