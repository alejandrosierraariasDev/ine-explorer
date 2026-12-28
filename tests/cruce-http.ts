import type { AddressInfo } from 'node:net';
import { CRUCE_STATE_HEADER, type CruceCache } from '../src/cruce-route.js';
import type { Fetcher } from '../src/mcp.js';
import { createApp } from '../src/server.js';

/** Respuesta de la app: estado HTTP, cabecera de estado de la descarga y cuerpo (JSON si es 200). */
export type Got = { status: number; estado: string | null; json: unknown };

/** Pide `paths` en orden a una app con las cachés de renta y paro dadas (la completa y la de los pares). */
export async function getCruce(fetcher: Fetcher, paths: string[], caches: { cruce: CruceCache; crucePar: CruceCache }): Promise<Got[]> {
  const app = createApp({ url: 'http://mcp.test/mcp', fetcher }, undefined, undefined, undefined, { deadlineMs: 1000, ...caches }).listen(0);
  const base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
  try {
    const out: Got[] = [];
    for (const p of paths) {
      const res = await fetch(base + p);
      const text = await res.text();
      out.push({ status: res.status, estado: res.headers.get(CRUCE_STATE_HEADER), json: res.status === 200 ? JSON.parse(text) : text });
    }
    return out;
  } finally {
    app.close();
  }
}
