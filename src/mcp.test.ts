import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_TIMEOUT_MS, callTool, messageFor, notNull, parseBody, post, unwrap } from './mcp.js';

const wrap = (result: unknown) => ({ jsonrpc: '2.0', id: 1, result });

describe('parseBody', () => {
  it('reads JSON and SSE', () => {
    expect(parseBody(' {"a":1} ')).toEqual({ a: 1 });
    expect(parseBody('event: message\ndata: {"a":2}\n\n')).toEqual({ a: 2 });
    expect(() => parseBody('nope')).toThrow('no válida');
  });
});

describe('messageFor', () => {
  it('takes the SSE data line with the requested id', () => {
    const t = 'data: {"id":1,"x":"a"}\n\ndata: {"id":2,"x":"b"}\n\n';
    expect(messageFor(t, 2)).toEqual({ id: 2, x: 'b' });
    expect(messageFor('{"id":9}', 3)).toEqual({ id: 9 });
  });
});

describe('unwrap', () => {
  it('reads the data from the content text, nulls included, even if structuredContent says otherwise', () => {
    expect(unwrap(wrap({ structuredContent: { result: '{"a":1}' }, content: [{ text: '{"a":null}' }] }))).toStrictEqual({ a: null });
    expect(unwrap(wrap({ content: [{ text: '{"a":2}' }] }))).toStrictEqual({ a: 2 });
  });
  it('skips content blocks without text', () => {
    expect(unwrap(wrap({ content: [{ type: 'image' }, { text: '{"a":3}' }] }))).toStrictEqual({ a: 3 });
  });
  it('falls back to structuredContent.result (JSON text or object) when content has no text', () => {
    expect(unwrap(wrap({ structuredContent: { result: '{"a":1}' } }))).toStrictEqual({ a: 1 });
    expect(unwrap(wrap({ structuredContent: { result: { a: 4 } }, content: [] }))).toStrictEqual({ a: 4 });
    expect(unwrap(wrap({ structuredContent: { result: [1] } }))).toStrictEqual([1]);
    expect(unwrap(wrap({ structuredContent: { result: { a: 1 } }, content: [{ text: '{"a":null}' }] }))).toStrictEqual({ a: null });
  });
  it('rejects responses with no body anywhere, and content text that is not JSON', () => {
    expect(() => unwrap(wrap({ content: [{ text: 'x' }] }))).toThrow(SyntaxError);
    expect(() => unwrap(wrap({ structuredContent: { result: null } }))).toThrow('Respuesta MCP sin contenido');
    expect(() => unwrap(wrap({ structuredContent: { result: 5 } }))).toThrow('Respuesta MCP sin contenido');
    expect(() => unwrap(wrap({ content: [{ text: 7 }] }))).toThrow('Respuesta MCP sin contenido');
  });
  it('uses the structured text in the error message when content has none', () => {
    expect(() => unwrap(wrap({ isError: true, structuredContent: { result: 'fallo s' } }))).toThrow('fallo s');
    expect(() => unwrap(wrap({ isError: true, structuredContent: { result: { a: 1 } } }))).toThrow('Error MCP');
    expect(() => unwrap(wrap({ isError: true, content: [{ text: 'c' }], structuredContent: { result: 's' } }))).toThrow(/^c$/);
  });
  it('throws on errors', () => {
    expect(() => unwrap({ error: { message: 'boom' } })).toThrow('boom');
    expect(() => unwrap({ error: {} })).toThrow('Error MCP');
    expect(() => unwrap(wrap({ isError: true, content: [{ text: 'fallo' }] }))).toThrow('fallo');
    expect(() => unwrap(wrap({ isError: true }))).toThrow('Error MCP');
    expect(() => unwrap(wrap({}))).toThrow('sin contenido');
    expect(() => unwrap({})).toThrow('sin contenido');
  });
});

describe('notNull', () => {
  it('returns values and rejects null/undefined', () => {
    expect(notNull(0)).toBe(0);
    expect(() => notNull(undefined)).toThrow('incompleta');
    expect(() => notNull(null)).toThrow('incompleta');
  });
});

describe('post and callTool', () => {
  it('sends headers and wraps arguments in params', async () => {
    const fetcher = vi.fn(() =>
      Promise.resolve(new Response(JSON.stringify(wrap({ content: [{ text: '{"ok":true}' }] })))),
    );
    const log = vi.fn();
    const out = await callTool({ url: 'https://x', fetcher, log, headers: { h: '1' } }, 'tool', { q: 1 }, 'ipc');
    expect(out).toEqual({ ok: true });
    expect(log).toHaveBeenCalledWith('tool', 'ipc');
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://x');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ h: '1', 'content-type': 'application/json', accept: 'application/json, text/event-stream' });
    const body = JSON.parse(init.body as string) as { id: unknown };
    expect(body).toMatchObject({ jsonrpc: '2.0', method: 'tools/call', params: { name: 'tool', arguments: { params: { q: 1 } } } });
    expect(typeof body.id).toBe('number');
  });
  it('uses increasing ids', async () => {
    const ids: number[] = [];
    const fetcher = ((_u: unknown, init?: RequestInit) => {
      const id = (JSON.parse(init?.body as string) as { id: number }).id;
      ids.push(id);
      return Promise.resolve(new Response(JSON.stringify({ id, result: { content: [{ text: '1' }] } })));
    }) as unknown as typeof fetch;
    await callTool({ url: 'u', fetcher }, 't', {}, 's');
    await callTool({ url: 'u', fetcher }, 't', {}, 's');
    expect(ids[1]).toBe((ids[0] ?? 0) + 1);
  });
  it('fails on HTTP errors', async () => {
    const fetcher = () => Promise.resolve(new Response('no', { status: 500 }));
    await expect(callTool({ url: 'u', fetcher }, 't', {}, 's')).rejects.toThrow('500');
  });
});

describe('post timeout', () => {
  it('sends an abort signal with every request', async () => {
    let init: RequestInit | undefined;
    const fetcher = ((_u: unknown, i?: RequestInit) => {
      init = i;
      return Promise.resolve(new Response('{}'));
    }) as unknown as typeof fetch;
    await post({ url: 'u', fetcher }, {});
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(init?.signal?.aborted).toBe(false);
    expect(DEFAULT_TIMEOUT_MS).toBe(20000);
  });
  it('uses the default timeout when none is given', async () => {
    const spy = vi.spyOn(AbortSignal, 'timeout');
    const fetcher = () => Promise.resolve(new Response('{}'));
    await post({ url: 'u', fetcher }, {});
    expect(spy).toHaveBeenLastCalledWith(20000);
    await post({ url: 'u', fetcher, timeoutMs: 7 }, {});
    expect(spy).toHaveBeenLastCalledWith(7);
    spy.mockRestore();
  });
  it('aborts a request that hangs', async () => {
    const fetcher = ((_u: unknown, i?: RequestInit) =>
      new Promise<Response>((_res, rej) => {
        i?.signal?.addEventListener('abort', () => rej(new Error('aborted')));
      })) as unknown as typeof fetch;
    await expect(callTool({ url: 'u', fetcher, timeoutMs: 1 }, 't', {}, 's')).rejects.toThrow('aborted');
  });
});

describe('post transport', () => {
  it('uses global fetch by default', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));
    await post({ url: 'https://y' }, {});
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});
