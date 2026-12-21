import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApp } from '../../src/server.js';
import { ipcMcp } from '../ipc-mcp.js';

// La portada servida por HTTP contra un INE que, para la tabla del IPC, devuelve tasas de variación anual (el doble de
// FACT-43: 24 meses de ~2 %). La portada compara niveles: el IPC debe salir en base 100 con subidas creíbles, no las
// tasas tomadas como niveles (que harían que el IPC se multiplicara en dos años).
let app: Server;
let base: string;

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  app = createApp({ url: 'u', fetcher: ipcMcp().fetcher }).listen(0);
  base = `http://127.0.0.1:${(app.address() as AddressInfo).port}/`;
});
afterEach(() => {
  app.close();
  vi.restoreAllMocks();
});

const valuesOf = (html: string, id: string): number[] => Array.from(html.matchAll(new RegExp(`data-testid="marcador-${id}"[^>]*data-valor="([\\d.]+)"`, 'g')), (m) => Number(m[1]));

it('la portada muestra un IPC en base 100 con subidas de pocos puntos y una cifra clave creíble', async () => {
  const res = await fetch(base);
  expect(res.status).toBe(200);
  const html = await res.text();
  const ipc = valuesOf(html, 'ipc');
  expect(ipc).toHaveLength(3);
  expect(ipc[0]).toBe(100);
  for (const v of ipc) expect(Math.abs(v - 100)).toBeLessThan(10);
  expect(valuesOf(html, 'salarios')).toEqual([100, 102.3, 105.8]);
  // Con las tasas tomadas como niveles la cifra clave pasaba del −50 %; con niveles encadenados es de un dígito.
  expect(/data-testid="dato-clave">([^<]*)</.exec(html)?.[1]).toMatch(/^[+\u2212]\d,\d %$/);
});
