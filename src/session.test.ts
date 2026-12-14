import { describe, expect, it, vi } from 'vitest';
import { connect } from './session.js';

describe('connect', () => {
  it('initializes, notifies and returns the session header', async () => {
    const bodies: Array<{ method: string; body: unknown; headers: Record<string, string> }> = [];
    const fetcher = vi.fn((_u: unknown, init?: RequestInit) => {
      const body = JSON.parse(init?.body as string) as { method: string };
      const method = body.method;
      bodies.push({ method, body, headers: init?.headers as Record<string, string> });
      return Promise.resolve(method === 'initialize' ? new Response('{}', { headers: { 'mcp-session-id': 'abc' } }) : new Response(null, { status: 202 }));
    }) as unknown as typeof fetch;
    const out = await connect({ url: 'u', fetcher, headers: { a: '1' } });
    expect(out.headers).toEqual({ a: '1', 'mcp-session-id': 'abc' });
    expect(bodies.map((b) => b.body)).toEqual([
      { jsonrpc: '2.0', id: 0, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'ine-explorer', version: '0.1.0' } } },
      { jsonrpc: '2.0', method: 'notifications/initialized', params: {} },
    ]);
    expect(bodies.map((b) => b.method)).toEqual(['initialize', 'notifications/initialized']);
    expect(bodies[1]?.headers['mcp-session-id']).toBe('abc');
  });
  it('works without session header', async () => {
    const fetcher = (() => Promise.resolve(new Response('{}'))) as unknown as typeof fetch;
    const opts = { url: 'u', fetcher };
    expect(await connect(opts)).toBe(opts);
  });
  it('fails when the server rejects', async () => {
    const bad = (() => Promise.resolve(new Response('', { status: 500 }))) as unknown as typeof fetch;
    await expect(connect({ url: 'u', fetcher: bad })).rejects.toThrow('500');
    let calls = 0;
    const onlyInit = (() => Promise.resolve(calls++ === 0 ? new Response('', { status: 500 }) : new Response('{}'))) as unknown as typeof fetch;
    await expect(connect({ url: 'u', fetcher: onlyInit })).rejects.toThrow('MCP respondió 500');
    expect(calls).toBe(1);
    let n = 0;
    const second = (() => Promise.resolve(n++ === 0 ? new Response('{}') : new Response('', { status: 400 }))) as unknown as typeof fetch;
    await expect(connect({ url: 'u', fetcher: second })).rejects.toThrow('400');
  });
});

describe('connect body handling', () => {
  it('releases the bodies of the handshake responses', async () => {
    const cancels: string[] = [];
    const mk = (n: string) => ({ ok: true, status: 200, headers: new Headers(), body: { cancel: () => { cancels.push(n); return Promise.resolve(); } } }) as unknown as Response;
    let i = 0;
    const fetcher = (() => Promise.resolve(mk(String(i++)))) as unknown as typeof fetch;
    await connect({ url: 'u', fetcher });
    expect(cancels).toEqual(['0', '1']);
  });
});
