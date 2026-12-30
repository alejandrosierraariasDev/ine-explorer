import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HEAT_PORTADA_SCRIPT } from '../../src/heatmap-portada-page.js';
import { createDataCache } from '../../src/ipc-route.js';
import { createApp } from '../../src/server.js';
import { REGISTRO_SNIPPET, RESPALDO_SNIPPET } from '../../src/offline.js';
import { fakeMcpConParo, fixtures } from '../fake.js';

// FACT-67: la cuadrícula de calor de la portada, servida por la app de verdad. El script que carga la portada se
// ejecuta sobre un DOM mínimo; sus peticiones van a la app (capa de datos de «comparar territorios») y se registran.
let app: Server;
let base: string;

async function start(getFixtures = fixtures): Promise<void> {
  app = createApp({ url: 'http://mcp.test/mcp', fetcher: fakeMcpConParo(getFixtures) }, undefined, undefined, createDataCache(0), { deadlineMs: 2000 });
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(app.address() as AddressInfo).port}/`;
}
beforeEach(() => start());
afterEach(() => {
  app.close();
});

type Runner = { default: (document: unknown, fetch: unknown, window: unknown) => Promise<void> };

/** Ejecuta el script servido y devuelve las peticiones, el HTML añadido a <main> y el dibujo de la cuadrícula. */
async function openPortada(): Promise<{ requested: string[]; main: string[]; grid: { innerHTML: string; clientWidth: number }; leyenda: { innerHTML: string }; scripts: string[] }> {
  const script = await (await fetch(new URL('heatmap-portada.js', base))).text();
  const grid = { innerHTML: '', clientWidth: 390 };
  const leyenda = { innerHTML: '', clientWidth: 390 };
  const main: string[] = [];
  const requested: string[] = [];
  const scripts: string[] = [];
  const document = {
    head: { insertAdjacentHTML: () => undefined, appendChild: (s: { src: string }) => scripts.push(s.src) },
    createElement: () => ({ src: '' }),
    querySelector: (s: string) => (s === 'main' ? { insertAdjacentHTML: (_: string, html: string) => main.push(html) } : null),
    getElementById: (id: string) => ({ 'heat-grid': grid, 'heat-leyenda': leyenda })[id] ?? null,
  };
  const browserFetch = (u: string): Promise<Response> => {
    requested.push(u);
    return fetch(new URL(u, base));
  };
  const file = join(await mkdtemp(join(tmpdir(), 'heat-portada-')), 'script.mjs');
  await writeFile(file, `export default function (document, fetch, window) {\n${script.replace('montarCalor(document,', 'return montarCalor(document,').replace('(function(){', 'return (function(){')}\n}\n`);
  const runner = (await import(pathToFileURL(file).href)) as Runner;
  await runner.default(document, browserFetch, { addEventListener: () => undefined });
  return { requested, main, grid, leyenda, scripts };
}

describe('cuadrícula de calor en la portada servida', () => {
  it('explore.js carga el script, que se sirve como JavaScript y es el de la cuadrícula', async () => {
    const explore = await (await fetch(new URL('explore.js', base))).text();
    expect(explore).toContain("s.src = 'heatmap-portada.js';");
    expect(explore).toBe(`${RESPALDO_SNIPPET}\n${readFileSync(new URL('../../public/explore.js', import.meta.url), 'utf8')}${REGISTRO_SNIPPET}`);
    const res = await fetch(new URL('heatmap-portada.js', base));
    expect(res.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
    expect(await res.text()).toBe(HEAT_PORTADA_SCRIPT);
  });
  it('añade la sección «Relaciones» y dibuja 19 filas por 12 trimestres pidiendo solo «comparar territorios»', async () => {
    const { requested, main, grid, leyenda, scripts } = await openPortada();
    expect(requested).toEqual(['data/comparar/paro-ccaa.json']);
    expect(main).toHaveLength(1);
    expect(main[0]).toContain('id="relaciones"');
    expect(main[0]).toContain('data-testid="vista-principal"');
    // FACT-63: es la sección común, con la dispersión de renta y paro (su script se carga al crearla).
    expect(main[0]).toContain('data-testid="seccion-relaciones"');
    for (const hook of ['relaciones-conclusion', 'relaciones-fuente', 'relaciones-tabla', 'relaciones-grafico']) expect(main[0]?.split(`data-testid="${hook}"`)).toHaveLength(2);
    expect(scripts).toEqual(['relaciones-dispersion.js']);
    expect(grid.innerHTML.match(/data-testid="heatmap-row"/g)).toHaveLength(19);
    expect(grid.innerHTML.match(/data-testid="heatmap-cell"/g)).toHaveLength(228);
    expect(grid.innerHTML).not.toContain('data-testid="heatmap-legend"');
    expect(leyenda.innerHTML).toContain('data-testid="heatmap-legend-min"');
    expect(grid.innerHTML).not.toContain('Total Nacional');
  });
  it('la portada sin el gráfico de salarios (sin explore.js) carga igualmente la cuadrícula', async () => {
    app.close();
    await start(() => {
      const fx = fixtures();
      (fx[4] as unknown as { results: unknown[] }).results = (fx[4] as unknown as { results: unknown[] }).results.slice(0, 1);
      return fx;
    });
    const home = await (await fetch(base)).text();
    expect(home).not.toContain('<script src="explore.js" defer></script>');
    expect(home.split('<script src="heatmap-portada.js" defer></script>')).toHaveLength(2);
    expect(home.endsWith('<script src="heatmap-portada.js" defer></script><script src="ipc-portada.js" defer></script></body>\n</html>')).toBe(true);
    const { grid } = await openPortada();
    expect(grid.innerHTML.match(/data-testid="heatmap-cell"/g)).toHaveLength(228);
  });
});
