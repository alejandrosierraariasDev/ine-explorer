import type { IpcRecord } from './ipc-data.js';
import type { Campo } from './serie.js';

/** Los campos documentados de la respuesta de «comparar territorios» (documento y pruebas de contrato). Todos obligatorios. */
export const COMPARAR_FIELDS: readonly Campo[] = [
  { nombre: 'indicador', tipo: 'string', descripcion: 'Identificador del indicador comparado, p. ej. «ipc-general».' },
  { nombre: 'nombre', tipo: 'string', descripcion: 'Nombre del indicador, p. ej. «IPC general. Variación anual».' },
  { nombre: 'unidad', tipo: 'string', descripcion: 'Unidad de los valores, p. ej. «%».' },
  { nombre: 'fuente', tipo: 'string', descripcion: 'Origen de los datos (INE) y dirección de su tabla.' },
  { nombre: 'fecha_descarga', tipo: 'string', descripcion: 'Día (AAAA-MM-DD, UTC) en que se descargaron los datos del INE.' },
  { nombre: 'total_territorios', tipo: 'number', descripcion: 'Número de territorios de la respuesta (los que se pidieron), entero.' },
  { nombre: 'territorios', tipo: 'array', descripcion: 'Un elemento por territorio pedido, en el orden pedido.' },
  { nombre: 'territorios[].codigo', tipo: 'string', descripcion: 'Identificador del territorio, p. ej. «espana».' },
  { nombre: 'territorios[].nombre', tipo: 'string', descripcion: 'Nombre del territorio, p. ej. «España».' },
  { nombre: 'territorios[].datos', tipo: 'array', descripcion: 'Un elemento por periodo, del más antiguo al más reciente.' },
  { nombre: 'territorios[].datos[].periodo', tipo: 'string', descripcion: 'Mes del dato, AAAA-MM.' },
  { nombre: 'territorios[].datos[].valor', tipo: 'number', descripcion: 'Valor del indicador en ese periodo, con punto decimal.' },
];

export interface CompararTerritorio {
  codigo: string;
  nombre: string;
  datos: Array<{ periodo: string; valor: number }>;
}

export interface Comparar {
  indicador: string;
  nombre: string;
  unidad: string;
  fuente: string;
  fecha_descarga: string;
  total_territorios: number;
  territorios: CompararTerritorio[];
}

export const INDICADOR_ID = 'ipc-general';
export const TERRITORIO_ID = 'espana';
export const COMPARAR_PATH = `/data/comparar/${INDICADOR_ID}.json`;
/** Ruta relativa (a la página) de la respuesta publicada. */
export const COMPARAR_URL = `data/comparar/${INDICADOR_ID}.json`;

/** Territorios que tiene el producto: hoy solo el total nacional. */
const KNOWN: ReadonlyMap<string, string> = new Map([[TERRITORIO_ID, 'España']]);

/** Registros del fichero propio del IPC → respuesta de «comparar territorios» para los territorios pedidos. */
export function compararOf(records: readonly IpcRecord[], codigos: readonly string[] = [...KNOWN.keys()]): Comparar {
  const ref = records[0];
  return {
    indicador: INDICADOR_ID,
    nombre: ref?.indicador ?? '',
    unidad: ref?.unidad ?? '',
    fuente: ref?.fuente ?? '',
    fecha_descarga: ref?.fecha_descarga ?? '',
    total_territorios: codigos.length,
    territorios: codigos.map((codigo) => ({
      codigo,
      nombre: KNOWN.get(codigo) ?? '',
      datos: records.filter((r) => r.territorio === KNOWN.get(codigo)).map((r) => ({ periodo: r.periodo, valor: r.valor })),
    })),
  };
}

export const PARO_ID = 'paro-ccaa';
/**
 * Respuesta de «comparar territorios» con la tasa de paro por comunidad autónoma. Va fuera de /data/ (que es de los datos
 * del IPC: la página «Relaciones» solo pide ahí la consulta «serie»), en la ruta propia de las consultas a demanda.
 */
export const PARO_PATH = `/comparar/${PARO_ID}.json`;
/** Ruta relativa (a la página) de la respuesta de «comparar territorios» con la tasa de paro por comunidad autónoma. */
export const PARO_URL = `comparar/${PARO_ID}.json`;
/**
 * La misma respuesta en la dirección que documenta el contrato para «comparar territorios» (`data/comparar/{indicador}.json`,
 * como `ipc-general`): la pide la cuadrícula de la portada. Es la misma consulta, servida por la misma capa de datos.
 */
export const PARO_CONTRATO_PATH = `/data/comparar/${PARO_ID}.json`;
/** Ruta relativa (a la página) de la respuesta en la dirección del contrato. */
export const PARO_CONTRATO_URL = PARO_CONTRATO_PATH.slice(1);
/** Las dos direcciones publicadas de la tasa de paro por comunidad autónoma (ficheros de la web estática y rutas de la app). */
export const PARO_PATHS: readonly string[] = [PARO_PATH, PARO_CONTRATO_PATH];
