import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Fetcher } from '../src/mcp.js';
import type { Obs } from '../src/points.js';
import { conEpa, fakeMcp, fixtures, type Fixtures } from './fake.js';

// FACT-43: doble del MCP del INE para la serie del IPC (24 periodos mensuales hasta septiembre de 2026, datos de
// prueba, no cifras vivas) con un modo que se cambia entre descargas: los tres fallos y los dos cambios.
type Row = [string, number | string | undefined];

const periodOf = (i: number): string => {
  const m = 9 + i; // octubre de 2024 = mes 10
  return `${String(2024 + Math.floor(m / 12))}-${String((m % 12) + 1).padStart(2, '0')}`;
};

/** La serie publicada: octubre de 2024 … septiembre de 2026; agosto de 2026 vale 2,1 %. */
export const SERIE: Array<[string, number]> = Array.from({ length: 24 }, (_, i) => [periodOf(i), i === 22 ? 2.1 : Math.round(15 + (i % 7)) / 10]);

export type IpcMode = 'ok' | 'http500' | 'timeout' | 'sin-valor' | 'nd' | 'octubre' | 'noviembre' | 'revisado';

const ROWS: Record<Exclude<IpcMode, 'http500' | 'timeout'>, Row[]> = {
  ok: SERIE,
  'sin-valor': SERIE.map(([p, v], i): Row => [p, i === 5 ? undefined : v]),
  nd: [...SERIE.map(([p, v], i): Row => [p, i === 2 ? 9.9 : v]), ['2026-10', 'n/d']],
  octubre: [...SERIE, ['2026-10', 3]],
  noviembre: [...SERIE, ['2026-10', 3], ['2026-11', 3.2]],
  revisado: SERIE.map(([p, v]): Row => [p, p === '2026-08' ? 2.3 : v]),
};

function fixturesOf(rows: Row[]): () => Fixtures {
  return () => {
    const fx = fixtures();
    const entry = fx[4].results[0] as unknown as { results: Array<{ Data: Obs[] }> };
    const data = rows.map(([p, v]) => ({ Anyo: Number(p.slice(0, 4)), Valor: v as number, Periodo: { Codigo: p.slice(5) } }));
    data.reverse();
    entry.results = [{ Data: data }];
    return fx;
  };
}

/** Doble en proceso: `set` cambia la respuesta de las próximas descargas del IPC (los ocupados de la EPA, siempre bien). */
export function ipcMcp(): { fetcher: Fetcher; set: (m: IpcMode) => void } {
  let mode: IpcMode = 'ok';
  const fakes = new Map<IpcMode, Fetcher>();
  const fetcher: Fetcher = (url, init) => {
    if (mode === 'http500') return Promise.resolve(new Response('boom', { status: 500 }));
    if (mode === 'timeout') return new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('abort'))));
    let fake = fakes.get(mode);
    if (fake === undefined) {
      fake = fakeMcp(fixturesOf(ROWS[mode])).fetcher;
      fakes.set(mode, fake);
    }
    return fake(url, init);
  };
  return { fetcher: conEpa(fetcher), set: (m) => (mode = m) };
}

/** El mismo doble servido por HTTP (para `start(env)` y la app de verdad); en `timeout` no contesta nunca. */
export async function ipcMcpServer(): Promise<{ url: string; set: (m: IpcMode) => void; close: () => void }> {
  const mcp = ipcMcp();
  let hanging = false;
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c: Buffer) => (body += c.toString('utf8')));
    req.on('end', () => {
      if (hanging) return;
      void mcp.fetcher('mcp', { method: 'POST', headers: req.headers as Record<string, string>, body }).then(async (answer) => {
        res.writeHead(answer.status, Object.fromEntries(answer.headers));
        res.end(await answer.text());
      });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const set = (m: IpcMode): void => {
    hanging = m === 'timeout';
    mcp.set(m);
  };
  const close = (): void => {
    server.closeAllConnections();
    server.close();
  };
  return { url: `http://127.0.0.1:${String((server.address() as AddressInfo).port)}/mcp`, set, close };
}
