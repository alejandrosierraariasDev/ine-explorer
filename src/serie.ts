import type { IpcRecord } from './ipc-data.js';

/** Un campo de la respuesta de «serie»: ruta en el JSON (puntos para anidar, [] para listas), tipo y descripción. */
export interface Campo {
  nombre: string;
  tipo: string;
  descripcion: string;
}

/** Los campos documentados de la respuesta de «serie» (los usan el documento y las pruebas de contrato). */
export const SERIE_FIELDS: readonly Campo[] = [
  { nombre: 'indicador', tipo: 'string', descripcion: 'Qué se mide, p. ej. «IPC general. Variación anual».' },
  { nombre: 'territorio', tipo: 'string', descripcion: 'Ámbito geográfico, p. ej. «España».' },
  { nombre: 'unidad', tipo: 'string', descripcion: 'Unidad de los valores, p. ej. «%».' },
  { nombre: 'fuente', tipo: 'string', descripcion: 'Origen de los datos (INE) y dirección de su tabla.' },
  { nombre: 'fecha_descarga', tipo: 'string', descripcion: 'Día (AAAA-MM-DD, UTC) en que se descargó la serie del INE.' },
  { nombre: 'desde', tipo: 'string', descripcion: 'Primer periodo de la respuesta (AAAA-MM).' },
  { nombre: 'hasta', tipo: 'string', descripcion: 'Último periodo de la respuesta (AAAA-MM).' },
  { nombre: 'datos', tipo: 'array', descripcion: 'Un elemento por periodo, del más antiguo al más reciente.' },
  { nombre: 'datos[].periodo', tipo: 'string', descripcion: 'Mes del dato, AAAA-MM.' },
  { nombre: 'datos[].valor', tipo: 'number', descripcion: 'Valor del indicador en ese periodo, con punto decimal.' },
];

export interface SerieDato {
  periodo: string;
  valor: number;
}

export interface Serie {
  indicador: string;
  territorio: string;
  unidad: string;
  fuente: string;
  fecha_descarga: string;
  desde: string;
  hasta: string;
  datos: SerieDato[];
}

export const SERIE_PATH = '/data/serie/ipc-general/espana.json';
export const SERIE_DOC_PATH = '/serie.html';

const PERIODO = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Registros del fichero propio del IPC (más antiguo primero) → respuesta de «serie», limitada al rango (AAAA-MM) si se da. */
export function serieOf(records: readonly IpcRecord[], desde?: string, hasta?: string): Serie {
  const rows = records.filter((r) => (desde === undefined || r.periodo >= desde) && (hasta === undefined || r.periodo <= hasta));
  const first = rows[0];
  const last = rows[rows.length - 1];
  const ref = first ?? records[0];
  return {
    indicador: ref?.indicador ?? '',
    territorio: ref?.territorio ?? '',
    unidad: ref?.unidad ?? '',
    fuente: ref?.fuente ?? '',
    fecha_descarga: ref?.fecha_descarga ?? '',
    desde: first?.periodo ?? '',
    hasta: last?.periodo ?? '',
    datos: rows.map((r) => ({ periodo: r.periodo, valor: r.valor })),
  };
}

/** Rango pedido en la URL (`?desde=AAAA-MM&hasta=AAAA-MM`); un valor que no es un periodo se ignora. */
export function rangeOf(query: string): { desde?: string; hasta?: string } {
  const params = new URLSearchParams(query);
  const pick = (k: string): string | undefined => {
    const v = params.get(k);
    return v !== null && PERIODO.test(v) ? v : undefined;
  };
  const desde = pick('desde');
  const hasta = pick('hasta');
  return { ...(desde === undefined ? {} : { desde }), ...(hasta === undefined ? {} : { hasta }) };
}

const typeOf = (v: unknown): string => (Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v);

function get(root: unknown, nombre: string): unknown[] {
  return nombre.split('.').reduce<unknown[]>((nodes, part) => {
    const key = part.endsWith('[]') ? part.slice(0, -2) : part;
    return nodes.flatMap((n) => {
      const v = typeof n === 'object' && n !== null ? (n as Record<string, unknown>)[key] : undefined;
      if (!part.endsWith('[]')) return [v];
      return Array.isArray(v) ? v : [undefined];
    });
  }, [root]);
}

/** Problemas de una respuesta frente a los campos documentados: falta algún campo o tiene otro tipo. Vacío = cumple el contrato. */
export function contractErrors(resp: unknown, fields: readonly Campo[] = SERIE_FIELDS): string[] {
  return fields.flatMap((f) =>
    get(resp, f.nombre).flatMap((v) => (typeOf(v) === f.tipo ? [] : [`${f.nombre}: se esperaba ${f.tipo} y llegó ${v === undefined ? 'nada' : typeOf(v)}`])),
  );
}
