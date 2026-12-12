import { describe, expect, it } from 'vitest';
import { fetchSeries, SERIES, TOOLS } from './mcp.js';

interface Req {
  url: string;
  init: RequestInit;
  body: { jsonrpc: string; id: number; method: string; params: { name: string; arguments: Record<string, unknown> } };
}

async function run(key: 'ipc' | 'salarios') {
  const reqs: Req[] = [];
  const fetcher = (url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(init?.body as string) as Req['body'];
    reqs.push({ url: url as string, init: init ?? {}, body });
    return Promise.resolve(new Response(JSON.stringify({ result: { content: [{ text: '[{"Id":5,"Anyo":2020,"Valor":1}]' }] } })));
  };
  const logs: string[] = [];
  await fetchSeries({ url: 'https://mcp.test/mcp', fetcher, log: (t, s) => logs.push(`${s}/${t}`) }, SERIES[key]);
  return { reqs, logs };
}

describe('request shape', () => {
  it('sends JSON-RPC tools/call with ids and arguments', async () => {
    const { reqs, logs } = await run('ipc');
    expect(reqs.map((r) => r.body.params.name)).toEqual([...TOOLS]);
    expect(logs).toEqual(TOOLS.map((t) => `ipc/${t}`));
    for (const r of reqs) {
      expect(r.url).toBe('https://mcp.test/mcp');
      expect(r.init.method).toBe('POST');
      expect(r.init.headers).toEqual({
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
      });
      expect(r.body.jsonrpc).toBe('2.0');
      expect(r.body.method).toBe('tools/call');
    }
    const ids = reqs.map((r) => r.body.id);
    expect(ids[1]).toBe((ids[0] ?? 0) + 1);
    expect(reqs.map((r) => r.body.params.arguments)).toEqual([
      { busqueda: SERIES.ipc.query },
      { operacion: '5' },
      { tabla: '5' },
      { tabla: '5', grupo: '5' },
      { operacion: '5', tabla: '5', filtros: [{ grupo: '5', valor: '5' }] },
    ]);
  });
  it('identifies each series', async () => {
    expect(SERIES.ipc.key).toBe('ipc');
    expect(SERIES.salarios.key).toBe('salarios');
    expect(SERIES.ipc.query).toMatch(/Precios de Consumo/);
    expect(SERIES.salarios.query).toMatch(/Estructura Salarial/);
    const { logs } = await run('salarios');
    expect(logs[0]).toBe('salarios/ine_operaciones');
  });
});
