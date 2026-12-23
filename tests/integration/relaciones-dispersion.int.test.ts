import { mkdtemp, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CRUCE_RENTA_PARO_PATH, PARO, RENTA } from '../../src/cruce.js';
import { createCruceCache, CRUCE_STATE_HEADER, type CruceCache } from '../../src/cruce-route.js';
import { createApp } from '../../src/server.js';
import { paroDe, rentaDe, rentaParoMcp, VALORES, type RentaParoMcp } from '../renta-paro-mcp.js';

// FACT-62: la app sirve la página «Relaciones» con su gráfico de dispersión, y la renta y el paro de la capa de datos
// (MCP del INE, aquí un doble con datos de prueba: renta 2021-2023 y paro 2021-2022) con caché y último dato bueno.
// El script de la página, ejecutado sobre un DOM mínimo, dibuja un punto por territorio con la respuesta de «cruce».
const CRUCE_2022 = `/cruce?indicador_a=${RENTA}&indicador_b=${PARO}&periodo=2022`;

let app: Server | undefined;
afterEach(() => {
  app?.close();
  vi.restoreAllMocks();
});

async function start(mcp: RentaParoMcp, cruce: CruceCache = createCruceCache()): Promise<string> {
  app = createApp({ url: 'http://mcp.test/mcp', fetcher: mcp.fetcher }, undefined, undefined, undefined, { deadlineMs: 2000, cruce });
  await new Promise<void>((resolve) => app?.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
}

type Runner = { default: (document: unknown, fetch: unknown, window: unknown) => void };

/** Ejecuta el texto del script servido como cuerpo de una función cuyos parámetros hacen de globales del navegador. */
async function runServed(script: string, document: unknown, fetch: unknown, window: unknown): Promise<void> {
  const file = join(await mkdtemp(join(tmpdir(), 'dispersion-')), 'script.mjs');
  await writeFile(file, `export default function (document, fetch, window) {\n${script}\n}\n`);
  const runner = (await import(pathToFileURL(file).href)) as Runner;
  runner.default(document, fetch, window);
}

/** Ejecuta /relaciones-dispersion.js contra la app y devuelve lo que dibuja y la nota. */
async function draw(base: string): Promise<{ html: string; nota: string; pedidos: string[] }> {
  const script = await (await fetch(`${base}/relaciones-dispersion.js`)).text();
  const nodos = { 'rel-dispersion': { innerHTML: '', textContent: '', clientWidth: 800 }, 'rel-dispersion-aviso': { innerHTML: '', textContent: '', clientWidth: 0 } };
  const doc = { getElementById: (id: string) => nodos[id as keyof typeof nodos] ?? null };
  const pedidos: string[] = [];
  const fetchLocal = (u: string): Promise<Response> => (pedidos.push(u), fetch(`${base}/${u}`));
  await runServed(script, doc, fetchLocal, { addEventListener: () => undefined });
  await vi.waitFor(() => expect(nodos['rel-dispersion-aviso'].textContent).not.toBe(''));
  return { html: nodos['rel-dispersion'].innerHTML, nota: nodos['rel-dispersion-aviso'].textContent, pedidos };
}

const renta = (html: string, codigo: string): number => Number(new RegExp(`data-codigo="${codigo}" data-renta="([\\d.]+)"`).exec(html)?.[1]);

describe('Relaciones: dispersión de renta y paro servida por la capa de datos', () => {
  it('la página lleva el contenedor del gráfico y carga su script', async () => {
    const base = await start(rentaParoMcp());
    const html = await (await fetch(`${base}/relaciones.html`)).text();
    expect(html).toContain('data-testid="relaciones-grafico"');
    expect(html).toContain('<script src="relaciones-dispersion.js" defer></script>');
    const script = await fetch(`${base}/relaciones-dispersion.js`);
    expect([script.status, script.headers.get('content-type')]).toEqual([200, 'text/javascript; charset=utf-8']);
  });
  it('el fichero propio es la respuesta de «cruce» de 2022 y el script dibuja sus 19 puntos', async () => {
    const base = await start(rentaParoMcp());
    const [fichero, consulta] = await Promise.all([fetch(base + CRUCE_RENTA_PARO_PATH), fetch(base + CRUCE_2022)]);
    const texto = await fichero.text();
    expect(texto).toBe(await consulta.text());
    expect(JSON.parse(String(fichero.headers.get(CRUCE_STATE_HEADER)))).toMatchObject({ fallo: false });
    const { html, nota, pedidos } = await draw(base);
    expect(pedidos).toEqual(['data/cruce/renta-neta-media-persona/tasa-paro.json']);
    expect(html.match(/data-testid="relaciones-punto"/g)).toHaveLength(19);
    const servidos = (JSON.parse(texto) as { territorios: Array<{ valor_a: number; valor_b: number }> }).territorios.map((t) => `data-renta="${t.valor_a}" data-paro="${t.valor_b}"`);
    for (const s of servidos) expect(html).toContain(s);
    expect(html).toContain(`data-codigo="andalucia" data-renta="${rentaDe(0, 2022)}" data-paro="${paroDe(0, 2022)}"`);
    expect(nota).toBe('19 territorios, año 2022');
  });
});

describe('Relaciones: caché y último dato bueno de la renta y el paro', () => {
  it('si el INE cambia un valor, tras caducar la caché el punto se mueve', async () => {
    const mcp = rentaParoMcp();
    const cruce = createCruceCache();
    const base = await start(mcp, cruce);
    expect(renta((await draw(base)).html, 'aragon')).toBe(rentaDe(1, 2022));
    mcp.set({ ...VALORES, renta: (i, y) => (i === 1 ? 30000 : rentaDe(i, y)) });
    expect(renta((await draw(base)).html, 'aragon')).toBe(rentaDe(1, 2022));
    cruce.invalidate();
    expect(renta((await draw(base)).html, 'aragon')).toBe(30000);
  });
  it('si el MCP falla después de un éxito, se sirven los datos anteriores con fallo y la nota lo dice', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const mcp = rentaParoMcp();
    const base = await start(mcp, createCruceCache(0));
    const antes = await (await fetch(base + CRUCE_RENTA_PARO_PATH)).text();
    mcp.fail(true);
    const res = await fetch(base + CRUCE_RENTA_PARO_PATH);
    expect(await res.text()).toBe(antes);
    const estado = JSON.parse(String(res.headers.get(CRUCE_STATE_HEADER))) as { ultima_descarga: string; fallo: boolean };
    expect(estado.fallo).toBe(true);
    const { html, nota } = await draw(base);
    expect(html.match(/data-testid="relaciones-punto"/g)).toHaveLength(19);
    const [y, m, d] = estado.ultima_descarga.split('-');
    expect(nota).toBe(`19 territorios, año 2022. Se muestran los últimos datos guardados: datos del ${String(d)}/${String(m)}/${String(y)}.`);
  });
  it('sin datos (el MCP nunca respondió) la página dice que no se han podido cargar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const mcp = rentaParoMcp();
    mcp.fail(true);
    const base = await start(mcp);
    expect((await fetch(base + CRUCE_RENTA_PARO_PATH)).status).toBe(503);
    const { html, nota } = await draw(base);
    expect([html, nota]).toEqual(['', 'No se han podido cargar los datos de renta y paro. Vuelve a intentarlo más tarde.']);
  });
});
