import type { Fetcher } from '../src/mcp.js';

export type Data = Record<'ipc' | 'salarios', Array<{ Anyo: number; Valor: number | string }>>;

export function fakeMcp(getData: () => Data): { fetcher: Fetcher; calls: string[] } {
  const calls: string[] = [];
  let current: keyof Data = 'ipc';
  const fetcher: Fetcher = (_url, init) => {
    const { id, method, params } = JSON.parse(init?.body as string) as {
      id: number;
      method: string;
      params: { name: string; arguments: { busqueda?: string } };
    };
    if (method !== 'tools/call') return Promise.resolve(new Response('no', { status: 404 }));
    calls.push(params.name);
    if (params.name === 'ine_operaciones') current = /Salarial/.test(params.arguments.busqueda ?? '') ? 'salarios' : 'ipc';
    const out = params.name === 'ine_datos' ? getData()[current] : [{ Id: 7 }];
    const text = JSON.stringify(out);
    return Promise.resolve(
      new Response(JSON.stringify({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }] } })),
    );
  };
  return { fetcher, calls };
}
