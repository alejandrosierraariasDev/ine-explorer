import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { PARO_CONTRATO_PATH, PARO_PATH } from '../../src/comparar.js';
import { heatFilter, heatGrid, heatHuecos } from '../../src/heatmap-view.js';
import { createDataCache } from '../../src/ipc-route.js';
import type { Fetcher } from '../../src/mcp.js';
import { createApp, createPageCache } from '../../src/server.js';
import { fakeEpaMcp } from '../fake.js';

const servers: http.Server[] = [];

afterEach(() => {
  for (const s of servers.splice(0)) {
    s.closeAllConnections();
    s.close();
  }
});

interface Envelope {
  result?: { content?: Array<{ text?: string }>; structuredContent?: { result?: string } };
}
interface Datos {
  results?: Array<{ results?: Array<{ Nombre: string; Data: Array<{ Valor: unknown }> }> }>;
}

/** La serie de Madrid en el texto de `content` de una respuesta del paso 5; undefined en los demás pasos. */
function madridDe(datos: Datos): { Valor: unknown } | undefined {
  const series = datos.results?.[0]?.results ?? [];
  return series.find((x) => x.Nombre.includes('Madrid'))?.Data[0];
}

/** El mismo cuerpo con el último trimestre de Madrid a null solo en el texto de `content` (no en `structuredContent`). */
function conMadridNulo(raw: string): string {
  if (!raw.includes('Madrid')) return raw;
  const env = JSON.parse(raw) as Envelope;
  const bloque = env.result?.content?.[0];
  const datos = JSON.parse(String(bloque?.text)) as Datos;
  const madrid = madridDe(datos);
  if (bloque === undefined || madrid === undefined) return raw;
  madrid.Valor = null;
  bloque.text = JSON.stringify(datos);
  return JSON.stringify(env);
}

/**
 * La fuente devuelve la tasa de paro de Madrid del último trimestre con valor nulo, pero solo en el texto de `content`
 * (como un proxy que reescribe la respuesta): `structuredContent` sigue con la cifra antigua.
 */
function madridNuloSoloEnContent(): Fetcher {
  const inner = fakeEpaMcp().fetcher;
  return async (url, init) => {
    const answer = await inner(url, init);
    const raw = await answer.text();
    return new Response(raw === '' ? null : conMadridNulo(raw), { status: answer.status, headers: answer.headers });
  };
}

function app(fetcher: Fetcher): string {
  const server = createApp({ url: 'u', fetcher }, createPageCache(), { ready: true }, createDataCache(), { paro: createDataCache() }).listen(0);
  servers.push(server);
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

describe('dato no disponible de la fuente, de punta a punta', () => {
  it('el nulo de Madrid llega a «comparar territorios» y la cuadrícula lo avisa, también filtrada', async () => {
    const base = app(madridNuloSoloEnContent());
    for (const path of [PARO_CONTRATO_PATH, PARO_PATH]) {
      const res = await fetch(base + path);
      expect(res.status).toBe(200);
      const g = heatGrid(await res.json(), 1000);
      const ultimo = g.periodos.length - 1;
      const madrid = g.filas.findIndex((f) => f.nombre.startsWith('Madrid'));
      expect(g.filas).toHaveLength(19);
      expect(g.filas[madrid]?.valores[ultimo]).toBeUndefined();
      const todo = heatFilter(g, g.filas.map((_, k) => k), ultimo - 11, ultimo);
      expect(heatHuecos(todo)).toContain('Dato no disponible en el INE: Madrid (');
      const idx = g.filas.flatMap((f, k) => (/^(Madrid|Ceuta|Melilla)/.test(f.nombre) ? [k] : []));
      const filtrada = heatFilter(g, idx, ultimo - 3, ultimo);
      expect(filtrada.filas).toHaveLength(3);
      expect(filtrada.periodos).toHaveLength(4);
      expect(heatHuecos(filtrada)).toContain('Madrid (');
    }
  });
});
