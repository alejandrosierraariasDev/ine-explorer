import type { Fetcher } from '../src/mcp.js';

export type Point = { Anyo: number; Valor: number | string; FK_Periodo?: number; Periodo?: string };
export type Named = { Nombre: string; Data: Point[] };
export type Data = Record<'ipc' | 'salarios', Point[] | Named[]>;

const pts = (a: number, b: number): Point[] => [{ Anyo: 2019, Valor: a }, { Anyo: 2022, Valor: b }];

/** Varias series al estilo del INE, con la equivocada PRIMERO. */
export function multiSeries(ipc2022: number, wage2022: number): Data {
  return {
    ipc: [
      { Nombre: 'Grupo 01 Alimentos. Índice. Media anual', Data: pts(100, 130) },
      { Nombre: 'Índice general. Total nacional. Media anual', Data: pts(100, ipc2022) },
    ],
    salarios: [
      { Nombre: 'Comunidad de Madrid. Ganancia media anual por trabajador', Data: pts(20000, 30000) },
      { Nombre: 'Total Nacional. Ganancia media anual por trabajador', Data: pts(24000, wage2022) },
    ],
  };
}

/** Igual que multiSeries pero sin las palabras «grupo» ni «comunidad». */
export function plainSeries(ipc2022: number, wage2022: number): Data {
  return {
    ipc: [
      { Nombre: 'Alimentos y bebidas no alcohólicas. Nacional. Media anual', Data: pts(100, 130) },
      { Nombre: 'Índice general. Total nacional. Media anual', Data: pts(100, ipc2022) },
    ],
    salarios: [
      { Nombre: 'Andalucía. Ganancia media anual por trabajador', Data: pts(20000, 30000) },
      { Nombre: 'Total Nacional. Ganancia media anual por trabajador', Data: pts(24000, wage2022) },
    ],
  };
}
type Key = keyof Data;

export interface FakeNames {
  tablas?: Partial<Record<Key, string>>;
  grupos?: Partial<Record<Key, Array<{ name: string; values: string[] }>>>;
}
type NamesSource = FakeNames | (() => FakeNames);

/** Al estilo del INE: la lista de operaciones no se filtra por la búsqueda; IPC va primero. */
const OPS = [
  { Id: 25, Codigo: 'IPC', Nombre: 'Índice de Precios de Consumo (IPC)' },
  { Id: 28, Codigo: 'EAES', Nombre: 'Encuesta Anual de Estructura Salarial' },
];
const BY_OP: Record<string, Key> = { '25': 'ipc', '28': 'salarios' };

function customList(key: Key, step: string, args: Record<string, unknown>, names: FakeNames): unknown[] | undefined {
  const base = key === 'ipc' ? 100 : 200;
  const groups = names.grupos?.[key];
  if (groups === undefined) return undefined;
  if (step === 'ine_grupos') return groups.map((g, i) => ({ Id: base + 20 + i, Nombre: g.name }));
  if (step !== 'ine_valores') return undefined;
  const values = groups[Number(args.grupo) - base - 20]?.values ?? [];
  return values.map((v, j) => ({ Id: base + 30 + j, Nombre: v }));
}

function listFor(key: Key, step: string, args: Record<string, unknown>, names: FakeNames): unknown[] {
  const custom = customList(key, step, args, names);
  if (custom !== undefined) return custom;
  const base = key === 'ipc' ? 100 : 200;
  const other = { Id: base + 9, Nombre: 'Otra cosa' };
  const fallback = key === 'ipc' ? 'Índice general nacional' : 'Ganancia media anual por trabajador';
  if (step !== 'ine_tablas') return [other, { Id: base + 1, Nombre: fallback }];
  return [{ Id: base + 1, Nombre: names.tablas?.[key] ?? fallback }, other];
}

function keyOf(args: Record<string, unknown>): Key | undefined {
  if (typeof args.operacion === 'string') return BY_OP[args.operacion];
  const n = Number(args.tabla);
  return n >= 200 ? 'salarios' : 'ipc';
}

export interface Extras {
  together?: unknown;
  names?: FakeNames;
}

export function respond(name: string, args: Record<string, unknown>, data: Data, seen: string[], extras: Extras = {}): unknown {
  const { together, names = {} } = extras;
  if (name === 'ine_operaciones') return OPS;
  const key = keyOf(args) ?? 'ipc';
  seen.push(`${key}:${name}`);
  if (name === 'ine_datos' && together !== undefined) return together;
  return name === 'ine_datos' ? data[key] : listFor(key, name, args, names);
}

const p = (rows: Array<[number, number]>): Point[] => rows.map(([Anyo, Valor]) => ({ Anyo, Valor }));

/** ine_datos devuelve SIEMPRE las dos series juntas (IPC primero), sea cual sea el argumento. */
export const TOGETHER: Named[] = [
  { Nombre: 'Índice de Precios de Consumo. Índice general. Nacional. Media anual', Data: p([[2019, 102], [2020, 104], [2021, 105.5], [2022, 114.4], [2023, 120]]) },
  { Nombre: 'Ganancia media anual por trabajador. Total nacional', Data: p([[2020, 24000], [2021, 24500], [2022, 25200], [2023, 26400], [2024, 27000]]) },
];

/** Al estilo del ine_datos real: varias series con nombre, solo una con TODOS los valores elegidos. */
export function ineSalarios(): Named[] {
  const s = (n: string, v: number): Named => ({ Nombre: `Total Nacional. ${n}.`, Data: pts(v, v + 1000) });
  return [
    s('Industria. Coste salarial total. Dato base', 10000),
    s('Industria, construcción y servicios. Coste laboral total. Dato base', 30000),
    s('Industria, construcción y servicios. Coste salarial total. Variación anual', 5),
    s('Industria, construcción y servicios. Coste salarial total. Dato base', 20000),
  ];
}

export const INE_SALARIOS_GROUPS = [
  { name: 'Sectores de actividad', values: ['Industria, construcción y servicios'] },
  { name: 'Componentes del coste', values: ['Coste salarial total'] },
  { name: 'Tipo de dato', values: ['Dato base'] },
];

export interface FakeMcp {
  fetcher: Fetcher;
  calls: string[];
  seen: string[];
  /** Argumentos recibidos por cada llamada a ine_datos. */
  datosArgs: Array<Record<string, unknown>>;
}

export function fakeMcp(getData: () => Data, together?: unknown, names: NamesSource = {}): FakeMcp {
  const calls: string[] = [];
  const datosArgs: Array<Record<string, unknown>> = [];
  const seen: string[] = [];
  const fetcher: Fetcher = (_url, init) => {
    const { id, method, params } = JSON.parse(init?.body as string) as {
      id: number;
      method: string;
      params: { name: string; arguments: Record<string, unknown> };
    };
    if (method !== 'tools/call') return Promise.resolve(new Response('no', { status: 404 }));
    calls.push(params.name);
    if (params.name === 'ine_datos') datosArgs.push(params.arguments);
    const text = JSON.stringify(respond(params.name, params.arguments, getData(), seen, { together, names: typeof names === 'function' ? names() : names }));
    return Promise.resolve(
      new Response(JSON.stringify({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }] } })),
    );
  };
  return { fetcher, calls, seen, datosArgs };
}
