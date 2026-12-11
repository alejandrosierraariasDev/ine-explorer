import type { Fetcher } from '../src/mcp.js';

export type Data = Record<'ipc' | 'salarios', Array<{ Anyo: number; Valor: number | string }>>;
type Key = keyof Data;

/** Al estilo del INE: la lista de operaciones no se filtra por la búsqueda; IPC va primero. */
const OPS = [
  { Id: 25, Codigo: 'IPC', Nombre: 'Índice de Precios de Consumo (IPC)' },
  { Id: 28, Codigo: 'EAES', Nombre: 'Encuesta Anual de Estructura Salarial' },
];
const BY_OP: Record<string, Key> = { '25': 'ipc', '28': 'salarios' };

function listFor(key: Key, step: string): unknown[] {
  const base = key === 'ipc' ? 100 : 200;
  const other = { Id: base + 9, Nombre: 'Otra cosa' };
  const own = { Id: base + 1, Nombre: key === 'ipc' ? 'Índice general nacional' : 'Ganancia media anual por trabajador' };
  return step === 'ine_tablas' ? [own, other] : [other, own];
}

function keyOf(args: Record<string, unknown>): Key | undefined {
  if (typeof args.operacion === 'string') return BY_OP[args.operacion];
  const n = Number(args.tabla);
  return n >= 200 ? 'salarios' : 'ipc';
}

export function respond(name: string, args: Record<string, unknown>, data: Data, seen: string[]): unknown {
  if (name === 'ine_operaciones') return OPS;
  const key = keyOf(args) ?? 'ipc';
  seen.push(`${key}:${name}`);
  return name === 'ine_datos' ? data[key] : listFor(key, name);
}

export function fakeMcp(getData: () => Data): { fetcher: Fetcher; calls: string[]; seen: string[] } {
  const calls: string[] = [];
  const seen: string[] = [];
  const fetcher: Fetcher = (_url, init) => {
    const { id, method, params } = JSON.parse(init?.body as string) as {
      id: number;
      method: string;
      params: { name: string; arguments: Record<string, unknown> };
    };
    if (method !== 'tools/call') return Promise.resolve(new Response('no', { status: 404 }));
    calls.push(params.name);
    const text = JSON.stringify(respond(params.name, params.arguments, getData(), seen));
    return Promise.resolve(
      new Response(JSON.stringify({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }] } })),
    );
  };
  return { fetcher, calls, seen };
}
