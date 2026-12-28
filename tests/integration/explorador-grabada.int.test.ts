import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CRUCE_STATE_HEADER, createCruceCache, createCruceParCache } from '../../src/cruce-route.js';
import { rentaParoGrabada } from '../../src/grabado.js';
import { createApp } from '../../src/server.js';
import { abrirExplorador, cuenta } from '../explorador-dom.js';

// FACT-83: con el INE caído (el MCP no responde), los ficheros de «cruce» del par renta/paro del Explorador salen de las
// respuestas grabadas del MCP real (marcadas como fallo de actualización), nunca un 503: el Explorador decide con ellas.
const AVISO = 'No hay suficientes datos en común para comparar estos indicadores';
const caido = (): Promise<Response> => Promise.reject(new Error('connect ECONNREFUSED'));
let app: Server;
let base: string;

beforeAll(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const cruce = createCruceCache(0, undefined, undefined, rentaParoGrabada);
  app = createApp({ url: 'http://mcp.test/mcp', fetcher: caido }, undefined, undefined, undefined, { deadlineMs: 500, cruce, crucePar: createCruceParCache(0) });
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(app.address() as AddressInfo).port}/`;
});
afterAll(() => {
  app.close();
  vi.restoreAllMocks();
});

describe('Explorador en la app con el INE caído: renta y paro grabados', () => {
  it('el fichero de periodos del par responde 200 con los años grabados y el estado de fallo', async () => {
    const r = await fetch(new URL('data/cruce/renta-neta-media-persona/tasa-paro/periodos.json', base));
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ periodos: ['2018', '2019', '2020', '2021', '2022', '2023', '2024', '2025'] });
    expect(JSON.parse(String(r.headers.get(CRUCE_STATE_HEADER)))).toEqual({ ultima_descarga: '2026-12-28', fallo: true });
  });
  it('tasa de paro frente a renta: el gráfico propuesto con un punto por territorio y su r, sin aviso', async () => {
    const { elegir, doc } = await abrirExplorador(base);
    await elegir('tasa-paro', 'renta-neta-media-persona');
    expect(cuenta(doc, 'grafico-propuesto')).toBe(1);
    expect(cuenta(doc, 'grafico-punto')).toBe(19);
    expect(cuenta(doc, 'valor-r')).toBe(1);
    expect(doc.getElementById('exp-salida')?.textContent).not.toContain(AVISO);
    expect(doc.getElementById('exp-salida')?.textContent).not.toContain('No se han podido cargar');
  });
});
