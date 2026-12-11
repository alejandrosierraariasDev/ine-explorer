import { describe, expect, it } from 'vitest';
import { callTool, fetchSeries, SERIES } from './mcp.js';
import { fakeMcp } from '../tests/fake.js';

const data = { ipc: [{ Anyo: 2020, Valor: 1 }], salarios: [{ Anyo: 2020, Valor: 2 }] };
const resp = (body: string, status = 200) => () => Promise.resolve(new Response(body, { status }));

describe('mcp', () => {
  it('calls five steps in order and logs', async () => {
    const { fetcher, calls } = fakeMcp(() => data);
    const logged: string[] = [];
    const map = await fetchSeries({ url: 'u', fetcher, log: (t, s) => logged.push(`${s}:${t}`) }, SERIES.ipc);
    expect(calls).toEqual(['ine_operaciones', 'ine_tablas', 'ine_grupos', 'ine_valores', 'ine_datos']);
    expect(logged[0]).toBe('ipc:ine_operaciones');
    expect(map.get(2020)).toBe(1);
  });
  it('handles structuredContent, SSE, plain text and errors', async () => {
    const o = { url: 'u' };
    const sc = JSON.stringify({ result: { structuredContent: { a: 1 } } });
    expect(await callTool({ ...o, fetcher: resp(`\n  ${sc}  `) }, 't', {}, 's')).toEqual({ a: 1 });
    expect(await callTool({ ...o, fetcher: resp(sc) }, 't', {}, 's')).toEqual({ a: 1 });
    const sse = `event: message\ndata: ${JSON.stringify({ result: { content: [{ text: '[1]' }] } })}\n\n`;
    expect(await callTool({ ...o, fetcher: resp(sse) }, 't', {}, 's')).toEqual([1]);
    const txt = JSON.stringify({ result: { content: [{ text: 'hola' }] } });
    expect(await callTool({ ...o, fetcher: resp(txt) }, 't', {}, 's')).toBe('hola');
    expect(await callTool({ ...o, fetcher: resp('{"result":{"x":1}}') }, 't', {}, 's')).toEqual({ x: 1 });
    expect(await callTool({ ...o, fetcher: resp('{}') }, 't', {}, 's')).toEqual({});
    await expect(callTool({ ...o, fetcher: resp('{"error":{"message":"m"}}') }, 't', {}, 's')).rejects.toThrow('m');
    await expect(callTool({ ...o, fetcher: resp('{"error":{}}') }, 't', {}, 's')).rejects.toThrow('Error MCP');
    await expect(callTool({ ...o, fetcher: resp('x') }, 't', {}, 's')).rejects.toThrow('no válida');
    await expect(callTool({ ...o, fetcher: resp('{}', 500) }, 't', {}, 's')).rejects.toThrow('500');
  });
  it('uses global fetch by default', async () => {
    await expect(callTool({ url: 'http://127.0.0.1:1/' }, 't', {}, 's')).rejects.toThrow();
  });
});
