import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cruceRentaParo, PARO, RENTA } from '../../src/cruce.js';
import { downloadIpc } from '../../src/ipc-data.js';
import { downloadRentaParo, slug } from '../../src/renta-paro-data.js';
import { CCAA, paroDe, rentaDe } from '../renta-paro-mcp.js';

// FACT-62: el MCP de prueba local (scripts/mock-mcp.mjs, el de compose de pruebas, e2e y fases F3/F6/F7) responde a
// los dos flujos de 5 pasos con el contrato grabado: el del IPC con sus respuestas grabadas y el de renta y paro con
// sus datos de prueba (tests/fixtures/rp-step1..5.json), elegidos por los argumentos de cada llamada.
let mock: ChildProcess;
let url: string;

async function freePort(): Promise<number> {
  const s = createServer();
  await new Promise<void>((resolve) => s.listen(0, '127.0.0.1', resolve));
  const { port } = s.address() as AddressInfo;
  await new Promise<void>((resolve) => s.close(() => resolve()));
  return port;
}

async function waitUp(u: string): Promise<void> {
  for (let i = 0; i < 100; i++) {
    const ok = await fetch(u, { method: 'POST', body: '{"method":"initialize","id":1}' }).then(
      (r) => r.ok,
      () => false,
    );
    if (ok) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('El MCP de prueba no arrancó');
}

beforeAll(async () => {
  const port = await freePort();
  mock = spawn(process.execPath, ['scripts/mock-mcp.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  url = `http://127.0.0.1:${String(port)}/mcp`;
  await waitUp(url);
}, 10000);
afterAll(() => {
  mock.kill();
});

describe('MCP de prueba local (scripts/mock-mcp.mjs)', () => {
  it('sirve la renta y el paro de los 19 territorios con sus datos de prueba', async () => {
    const source = await downloadRentaParo({ url }, new Date('2026-12-01T10:00:00Z'));
    for (const [i, [, nombre]] of CCAA.entries()) {
      expect(source.indicadores[RENTA]?.territorios[slug(nombre)]?.datos).toEqual({ '2021': rentaDe(i, 2021), '2022': rentaDe(i, 2022), '2023': rentaDe(i, 2023) });
      expect(source.indicadores[PARO]?.territorios[slug(nombre)]?.datos).toEqual({ '2021': paroDe(i, 2021), '2022': paroDe(i, 2022) });
    }
    const r = cruceRentaParo(source);
    if (!r.ok) throw new Error(r.error);
    expect(r.value.periodo).toBe('2022');
    expect(r.value.total_territorios).toBe(19);
  });

  it('sigue sirviendo el IPC con sus respuestas grabadas', async () => {
    const records = await downloadIpc({ url });
    expect(records.length).toBeGreaterThan(0);
  });

  it('una herramienta desconocida es una petición incorrecta', async () => {
    const r = await fetch(url, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'otra', arguments: { params: {} } } }) });
    expect(r.status).toBe(400);
  });
});
