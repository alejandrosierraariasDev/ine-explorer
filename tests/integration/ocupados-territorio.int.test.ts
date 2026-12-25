import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOcupadosTerritorios } from '../../src/ocupados-route.js';
import { rutaOcupados } from '../../src/ocupados.js';
import { createApp } from '../../src/server.js';
import { fakeCcaaMcp, valorCcaa } from '../fake-ccaa.js';
import type { Fake } from '../fake.js';

// FACT-74: al elegir una comunidad, la app pide sus ocupados por sector al MCP del INE (por HTTP, en INE_MCP_URL), con
// los 5 pasos en orden y en la misma sesión, y los sirve con su caché; si el MCP falla, 503 (el aviso de la vista).
const servers: http.Server[] = [];
const portOf = (s: http.Server): number => (s.address() as AddressInfo).port;

async function listen(s: http.Server): Promise<http.Server> {
  servers.push(s);
  await new Promise<void>((resolve) => s.listen(0, '127.0.0.1', resolve));
  return s;
}

/** MCP simulado por HTTP: cada petición la contesta el doble (o falla, si `caido()`). */
async function mcp(fake: Fake, caido: () => boolean = () => false): Promise<string> {
  const s = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c: Buffer) => (body += c.toString()));
    req.on('end', () => {
      if (caido()) {
        res.writeHead(500).end();
        return;
      }
      void fake.fetcher('u', { method: 'POST', body, headers: req.headers as Record<string, string> }).then(async (r) => {
        const headers: Record<string, string> = { 'content-type': r.headers.get('content-type') ?? 'application/json' };
        const sid = r.headers.get('mcp-session-id');
        if (sid !== null) headers['mcp-session-id'] = sid;
        res.writeHead(r.status, headers).end(await r.text());
      });
    });
  });
  return `http://127.0.0.1:${String(portOf(await listen(s)))}/mcp`;
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  for (const s of servers.splice(0)) s.close();
  vi.restoreAllMocks();
});

describe('ocupados por sector de una comunidad, por la capa de datos', () => {
  it('elegir Andalucía hace las 5 llamadas al MCP en orden y sirve sus datos', async () => {
    const fake = fakeCcaaMcp();
    const app = await listen(createApp({ url: await mcp(fake) }));
    const res = await fetch(`http://127.0.0.1:${String(portOf(app))}${rutaOcupados('andalucia')}`);
    const body = (await res.json()) as { territorio: string; datos: Array<{ servicios: number }> };
    expect(res.status).toBe(200);
    expect(fake.calls).toEqual(['ine_select_operation', 'ine_select_multiple_tables', 'ine_select_multiple_table_groups', 'ine_select_multiple_values', 'ine_select_multiple_table_data']);
    expect(body.territorio).toBe('Andalucía');
    expect(body.datos[0]?.servicios).toBe(valorCcaa(1, 3, 0));
  });
  it('si el MCP falla responde 503 y, cuando vuelve y caduca la caché, sirve los datos', async () => {
    let caido = true;
    const fake = fakeCcaaMcp();
    let ahora = 0;
    const app = await listen(createApp({ url: await mcp(fake, () => caido) }, undefined, undefined, undefined, { ocupadosTerritorios: createOcupadosTerritorios(2000, () => ahora) }));
    const url = `http://127.0.0.1:${String(portOf(app))}${rutaOcupados('andalucia')}`;
    expect((await fetch(url)).status).toBe(503);
    caido = false;
    ahora = 3000;
    expect((await fetch(url)).status).toBe(200);
    expect(fake.calls).toHaveLength(5);
  });
});
