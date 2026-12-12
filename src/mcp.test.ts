import { describe, expect, it } from 'vitest';
import { callTool, fetchSeries, fetchSeriesWithSource, SERIES, type McpOptions } from './mcp.js';
import { fakeMcp } from '../tests/fake.js';

const data = { ipc: [{ Anyo: 2020, Valor: 1 }], salarios: [{ Anyo: 2020, Valor: 2 }] };
const resp = (body: string, status = 200) => () => Promise.resolve(new Response(body, { status }));

describe('mcp', () => {
  it('calls the steps in order and logs', async () => {
    const { fetcher, calls } = fakeMcp(() => data);
    const logged: string[] = [];
    const map = await fetchSeries({ url: 'u', fetcher, log: (t, s) => logged.push(`${s}:${t}`) }, SERIES.ipc);
    expect(calls).toEqual(['ine_operaciones', 'ine_tablas', 'ine_grupos', 'ine_valores', 'ine_valores', 'ine_datos']);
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

describe('ine_datos filters', () => {
  async function runWith(tools?: McpOptions['tools']) {
    const calls: Array<{ name: string; args: Record<string, unknown> }> = [];
    const lists: Record<string, unknown> = {
      ine_operaciones: [{ Id: 1, Nombre: 'Op' }],
      ine_tablas: [{ Id: 2, Nombre: 'Tabla' }],
      ine_grupos: [{ Nombre: 'Sin id' }, { Id: 10, Nombre: 'Otra cosa' }, { Id: 11, Nombre: 'Índice general' }],
      ine_datos: [{ Anyo: 2020, Valor: 1 }],
    };
    const values: Record<string, unknown> = { '10': [{ Id: 100, Nombre: 'x' }], '11': [{ Id: 110, Nombre: 'y' }] };
    const fetcher = (_u: unknown, init?: RequestInit) => {
      const b = JSON.parse(init?.body as string) as { params: { name: string; arguments: Record<string, unknown> } };
      const { name, arguments: args } = b.params;
      calls.push({ name, args });
      const out = name === 'ine_valores' ? values[String(args.grupo)] : lists[name];
      return Promise.resolve(new Response(JSON.stringify({ result: { content: [{ text: JSON.stringify(out) }] } })));
    };
    const r = await fetchSeriesWithSource({ url: 'u', fetcher, tools }, SERIES.ipc);
    return { calls, r };
  }
  const datos = (props: Record<string, unknown>) => ({ datos: { name: 'ine_datos', props: Object.keys(props), schema: props } });
  it('skips groups without id and sends every chosen pair to ine_datos (no schema)', async () => {
    const { calls, r } = await runWith();
    expect(calls.map((c) => c.name)).toEqual(['ine_operaciones', 'ine_tablas', 'ine_grupos', 'ine_valores', 'ine_valores', 'ine_datos']);
    expect(calls[5]?.args).toEqual({ operacion: '1', tabla: '2', filtros: [{ grupo: '10', valor: '100' }, { grupo: '11', valor: '110' }] });
    expect(r.source.filters).toEqual([{ group: 'Otra cosa', value: 'x' }, { group: 'Índice general', value: 'y' }]);
  });
  it('sends the pairs as «grupo:valor» strings when the schema asks for a string array', async () => {
    const { calls } = await runWith(datos({ id_operacion: { type: 'string' }, id_tabla: {}, tv: { type: 'array', items: { type: 'string' } } }));
    expect(calls[5]?.args).toEqual({ id_operacion: '1', id_tabla: '2', tv: ['10:100', '11:110'] });
  });
  it('sends the pairs as objects with the schema keys', async () => {
    const item = { type: 'object', properties: { id_variable: {}, id_value: {} } };
    const { calls } = await runWith(datos({ tabla: {}, filtros: { type: 'array', items: item } }));
    expect(calls[5]?.args).toEqual({ tabla: '2', filtros: [{ id_variable: '10', id_value: '100' }, { id_variable: '11', id_value: '110' }] });
  });
  it('uses default object keys when items are unknown', async () => {
    const { calls } = await runWith(datos({ seleccion: { type: 'array' } }));
    expect(calls[5]?.args).toEqual({ seleccion: [{ grupo: '10', valor: '100' }, { grupo: '11', valor: '110' }] });
  });
  it('falls back to the best group and value when the tool only takes one', async () => {
    const { calls } = await runWith(datos({ operacion: {}, tabla: {}, grupo: {}, valor: {}, filtros: { type: 'string' }, tv: null }));
    expect(calls[5]?.args).toEqual({ operacion: '1', tabla: '2', grupo: '11', valor: '110' });
  });
});
