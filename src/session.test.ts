import { describe, expect, it } from 'vitest';
import { buildArgs, fetchSeries, SERIES } from './mcp.js';
import { connect, resolveTools } from './session.js';

const json = (o: unknown, h: Record<string, string> = {}) => new Response(JSON.stringify(o), { headers: h });

describe('resolveTools', () => {
  it('matches steps by name and keeps properties', () => {
    const t = resolveTools({
      tools: [
        { name: 'x_operaciones', inputSchema: { properties: { q: 1 } } },
        { name: 'get_datos' },
        { name: 5 },
      ],
    });
    expect(t.operaciones).toEqual({ name: 'x_operaciones', props: ['q'], schema: { q: 1 } });
    expect(t.datos).toEqual({ name: 'get_datos', props: [], schema: {} });
    expect(t.tablas).toBeUndefined();
  });
  it('tolerates garbage', () => {
    expect(resolveTools(undefined)).toEqual({});
    expect(resolveTools({ tools: 3 })).toEqual({});
  });
});

describe('buildArgs', () => {
  it('uses defaults without props and maps aliases with props', () => {
    expect(buildArgs(['tabla', 'grupo'], { tabla: 'T', grupo: 'G' })).toEqual({ tabla: 'T', grupo: 'G' });
    expect(buildArgs(['tabla'], { tabla: 'T' }, [])).toEqual({ tabla: 'T' });
    expect(buildArgs(['busqueda'], { busqueda: 'b' }, ['query', 'otro'])).toEqual({ query: 'b' });
    expect(buildArgs(['operacion'], { operacion: 'o' }, ['id_operacion'])).toEqual({ id_operacion: 'o' });
  });
});

describe('connect', () => {
  it('performs handshake, keeps session and discovers tools', async () => {
    const seen: Array<{ method: string; sid: string | undefined; id: unknown }> = [];
    const fetcher = (_u: unknown, init?: RequestInit) => {
      const b = JSON.parse(init?.body as string) as { method: string; id?: number };
      const sid = (init?.headers as Record<string, string>)['mcp-session-id'];
      seen.push({ method: b.method, sid, id: b.id });
      if (b.method === 'initialize') return Promise.resolve(json({ result: {} }, { 'mcp-session-id': 'S1' }));
      if (b.method === 'tools/list') {
        const body = `event: message\ndata: ${JSON.stringify({ result: { tools: [{ name: 'a_tablas' }] } })}\n\n`;
        return Promise.resolve(new Response(body));
      }
      return Promise.resolve(new Response('', { status: 202 }));
    };
    const o = await connect({ url: 'u', fetcher, log: () => undefined });
    expect(seen.map((s) => s.method)).toEqual(['initialize', 'notifications/initialized', 'tools/list']);
    expect(seen[0]?.id).toBe(0);
    expect(seen[1]?.id).toBeUndefined();
    expect(seen[1]?.sid).toBe('S1');
    expect(o.headers).toEqual({ 'mcp-session-id': 'S1' });
    expect(o.tools?.tablas?.name).toBe('a_tablas');
  });
});

describe('connect requests', () => {
  it('sends well-formed JSON-RPC requests to the MCP url', async () => {
    const reqs: Array<{ url: unknown; init: RequestInit | undefined; body: unknown }> = [];
    const fetcher = (url: unknown, init?: RequestInit) => {
      reqs.push({ url, init, body: JSON.parse(init?.body as string) });
      return Promise.resolve(json({ result: {} }, { 'mcp-session-id': 'S2' }));
    };
    await connect({ url: 'https://mcp.test/mcp', fetcher, headers: { 'x-extra': '1' } });
    const base = { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'x-extra': '1' };
    expect(reqs.map((r) => r.url)).toEqual(Array(3).fill('https://mcp.test/mcp'));
    expect(reqs.map((r) => r.init?.method)).toEqual(['POST', 'POST', 'POST']);
    expect(reqs[0]?.init?.headers).toEqual(base);
    expect(reqs[1]?.init?.headers).toEqual({ ...base, 'mcp-session-id': 'S2' });
    expect(reqs[2]?.init?.headers).toEqual({ ...base, 'mcp-session-id': 'S2' });
    expect(reqs.map((r) => r.body)).toEqual([
      {
        jsonrpc: '2.0',
        id: 0,
        method: 'initialize',
        params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'ine-explorer', version: '0.1.0' } },
      },
      { jsonrpc: '2.0', method: 'notifications/initialized', params: {} },
      { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
    ]);
  });
  it('reads a tool list padded with whitespace', async () => {
    const padded = `\n  ${JSON.stringify({ result: { tools: [{ name: 'los_grupos' }] } })}  \n`;
    const o = await connect({ url: 'u', fetcher: () => Promise.resolve(new Response(padded)) });
    expect(o.tools).toEqual({ grupos: { name: 'los_grupos', props: [], schema: {} } });
  });
  it('keeps the session when listing tools fails', async () => {
    const fetcher = (_u: unknown, init?: RequestInit) => {
      const b = JSON.parse(init?.body as string) as { method: string };
      if (b.method === 'tools/list') return Promise.reject(new Error('down'));
      return Promise.resolve(json({}, { 'mcp-session-id': 'S3' }));
    };
    const o = await connect({ url: 'u', fetcher });
    expect(o.headers).toEqual({ 'mcp-session-id': 'S3' });
    expect(o.tools).toEqual({});
  });
});

describe('connect degraded', () => {
  it('works without session id and plain JSON list; survives failures', async () => {
    const f = (_u: unknown, init?: RequestInit) => {
      const b = JSON.parse(init?.body as string) as { method: string };
      if (b.method === 'notifications/initialized') return Promise.reject(new Error('x'));
      if (b.method === 'tools/list') return Promise.resolve(json({ result: { tools: [{ name: 'ine_datos' }] } }));
      return Promise.resolve(json({}));
    };
    const o = await connect({ url: 'u', fetcher: f });
    expect(o.headers).toBeUndefined();
    expect(o.tools?.datos?.name).toBe('ine_datos');
    const bad = await connect({ url: 'u', fetcher: () => Promise.reject(new Error('down')) });
    expect(Object.keys(bad)).toEqual(['url', 'fetcher']);
  });
  it('ignores an unreadable tool list', async () => {
    const broken = (_u: unknown, init?: RequestInit) => {
      const b = JSON.parse(init?.body as string) as { method: string };
      return Promise.resolve(b.method === 'tools/list' ? new Response('zzz') : json({}));
    };
    expect((await connect({ url: 'u', fetcher: broken })).tools).toEqual({});
  });
});

describe('fetchSeries with discovery', () => {
  it('fetchSeries uses discovered names and schema args', async () => {
    const calls: Array<{ name: string; args: Record<string, unknown> }> = [];
    const fetcher = (_u: unknown, init?: RequestInit) => {
      const b = JSON.parse(init?.body as string) as { params: { name: string; arguments: Record<string, unknown> } };
      calls.push({ name: b.params.name, args: b.params.arguments });
      return Promise.resolve(json({ result: { content: [{ text: '[{"Id":9,"Anyo":2020,"Valor":1}]' }] } }));
    };
    const tools = {
      operaciones: { name: 'op', props: ['query'] },
      tablas: { name: 'tb', props: ['id_operacion'] },
    };
    await fetchSeries({ url: 'u', fetcher, tools }, SERIES.ipc);
    expect(calls[0]).toEqual({ name: 'op', args: { query: SERIES.ipc.query } });
    expect(calls[1]).toEqual({ name: 'tb', args: { id_operacion: '9' } });
    expect(calls[4]?.args).toEqual({ operacion: '9', tabla: '9', filtros: [{ grupo: '9', valor: '9' }] });
  });
});
