import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeMcp, fixtures, type Fixtures } from '../tests/fake.js';
import { DATA_PATH } from './ipc-route.js';
import { createApp } from './server.js';
import type { Obs } from './points.js';

afterEach(() => {
  vi.restoreAllMocks();
});

function data(): Fixtures {
  const fx = fixtures();
  const entry = fx[4].results[0] as unknown as { results: Array<{ Data: Obs[] }> };
  entry.results = [{ Data: [{ Anyo: 2026, Valor: 3.1, Periodo: { Codigo: '10' } }] }];
  return fx;
}

async function get(fetcher: ReturnType<typeof fakeMcp>['fetcher'], method = 'GET') {
  const app = createApp({ url: 'u', fetcher }).listen(0);
  const base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
  try {
    const res = await fetch(base + DATA_PATH, { method });
    return { res, text: await res.text() };
  } finally {
    app.close();
  }
}

describe('GET /data/ipc-variacion-anual.json', () => {
  it('serves the own-format records downloaded from the INE', async () => {
    const { res, text } = await get(fakeMcp(data).fetcher);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
    const records = JSON.parse(text) as Array<Record<string, unknown>>;
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ periodo: '2026-10', valor: 3.1, unidad: '%', territorio: 'España' });
    expect(records[0]?.fecha_descarga).toBe(new Date().toISOString().slice(0, 10));
  });
  it('answers 503 when the INE fails, never inventing data', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { res } = await get(() => Promise.resolve(new Response('x', { status: 500 })));
    expect(res.status).toBe(503);
  });
  it('is not served for other methods', async () => {
    expect((await get(fakeMcp(data).fetcher, 'POST')).res.status).toBe(404);
  });
});
