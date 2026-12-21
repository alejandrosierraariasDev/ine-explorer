import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDataCache } from '../../src/ipc-route.js';
import { createApp } from '../../src/server.js';
import { ipcMcp } from '../ipc-mcp.js';

let app: Server;
let base: string;

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  app = createApp({ url: 'u', fetcher: ipcMcp().fetcher }, undefined, undefined, createDataCache(0)).listen(0);
  base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
});
afterEach(() => {
  app.close();
  vi.restoreAllMocks();
});

describe('la web publicada enlaza el documento de «serie»', () => {
  it('lleva el enlace una vez y se llega al documento y a su .json desde el mismo origen', async () => {
    const home = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    expect(home.split('data-testid="serie-doc-enlace"')).toHaveLength(2);
    const href = /<a href="([^"]+)" data-testid="serie-doc-enlace"/.exec(home)?.[1] ?? '';
    expect(href).toBe('serie.html');
    const doc = await fetch(new URL(href, `${base}/`));
    const html = await doc.text();
    expect(doc.status).toBe(200);
    expect(html).toContain('serie-doc-parametros');
    expect(html).toContain('serie-doc-campo');
    const url = /href="([^"]+)" data-testid="serie-doc-ejemplo-url"/.exec(html)?.[1] ?? '';
    const json = await fetch(new URL(url, `${base}/`));
    expect(json.status).toBe(200);
    expect(((await json.json()) as { datos: unknown[] }).datos.length).toBeGreaterThan(0);
  });
});
