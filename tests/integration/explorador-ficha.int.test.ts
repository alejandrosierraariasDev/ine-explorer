import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/server.js';
import { fakeMcp, fixtures, type Fixtures } from '../fake.js';
import { LANG_SCRIPT } from '../lang-dom.js';

// FACT-108: con el IPC elegido, el Explorador servido por la app muestra su último dato mensual y la fecha de
// actualización de su tabla (los de la ficha de la portada, del MCP) con el formato del idioma, y los cambia al cambiarlo.

interface Obs { Fecha: string; Anyo: number; Periodo: { Codigo: string; Nombre: string } }

/** Las respuestas grabadas con la tabla del IPC modificada el 19-12-2026 y sus datos 31 meses antes (hasta marzo de 2024). */
function conFechas(): Fixtures {
  const fx = fixtures();
  const tabla = fx[1].results_by_operation[0]?.tables[0] as unknown as Record<string, unknown>;
  tabla.Ultima_Modificacion = 'Sat Dec 19 09:00:00 CET 2026';
  const ipc = fx[4].results[0] as unknown as { results: Array<{ Data: Obs[] }> };
  for (const o of ipc.results[0]?.Data ?? []) {
    const n = o.Anyo * 12 + Number(o.Periodo.Codigo) - 1 - 31;
    const [anyo, mes] = [Math.floor(n / 12), String((n % 12) + 1).padStart(2, '0')];
    Object.assign(o, { Anyo: anyo, Fecha: `${anyo}-${mes}-01T00:00:00.000+01:00`, Periodo: { Codigo: mes, Nombre: `M${mes}` } });
  }
  return fx;
}

let app: Server;
let base: string;
const ventanas: Array<{ close(): void }> = [];

beforeAll(async () => {
  app = createApp({ url: 'http://mcp.test/mcp', fetcher: fakeMcp(conFechas).fetcher });
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(app.address() as AddressInfo).port}/`;
});
afterAll(() => {
  for (const w of ventanas) w.close();
  app.close();
});

/** Abre el Explorador servido (con lang.js) y pulsa «Líneas en el tiempo» (IPC frente a ocupados totales). */
async function abrir(): Promise<{ d: Document; idioma: (l: string) => void }> {
  const html = await (await fetch(new URL('explorador.html', base))).text();
  const script = await (await fetch(new URL('explorador.js', base))).text();
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: base });
  ventanas.push(dom.window);
  const w = dom.window as unknown as { fetch: unknown; eval(s: string): void };
  w.fetch = (u: string) => fetch(new URL(u, base));
  w.eval(LANG_SCRIPT);
  w.eval(script);
  const d = dom.window.document;
  await expect.poll(() => d.querySelector('[data-testid="explorador-cargando"]')).toBeNull();
  (d.querySelector('[data-testid="view-lines"]') as HTMLElement).click();
  await expect.poll(() => d.querySelectorAll('[data-testid="explorador-ficha"] time').length, { timeout: 1500 }).toBe(2);
  return { d, idioma: (l) => (d.querySelector(`[data-lang="${l}"]`) as HTMLElement).click() };
}

const fechas = (d: Document): string[] => [...d.querySelectorAll('[data-testid="explorador-ficha"] time')].map((t) => String(t.textContent));
const texto = (d: Document): string => String(d.body.textContent);

describe('fechas del IPC en el Explorador servido', () => {
  it('la app sirve la ficha del IPC de la portada', async () => {
    const r = await fetch(new URL('data/ipc-ficha.json', base));
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('application/json; charset=utf-8');
    expect(await r.json()).toEqual({ ultimo_dato: { periodo: '2024-03', texto: 'marzo 2024' }, actualizacion: { fecha: '2026-12-19', texto: '19/12/2026' } });
  });

  it('en español «marzo de 2024» y «19/12/2026»; al elegir English, «March 2024» y «12/19/2026», y al volver, otra vez en español', async () => {
    const { d, idioma } = await abrir();
    expect(fechas(d)).toEqual(['marzo de 2024', '19/12/2026']);
    idioma('en');
    expect(fechas(d)).toEqual(['March 2024', '12/19/2026']);
    expect(texto(d)).not.toContain('marzo de 2024');
    expect(texto(d)).not.toContain('19/12/2026');
    idioma('es');
    expect(fechas(d)).toEqual(['marzo de 2024', '19/12/2026']);
    expect(texto(d)).not.toContain('March 2024');
    expect(texto(d)).not.toContain('12/19/2026');
  });

  it('con English elegido antes de abrir el IPC, las fechas ya salen en inglés', async () => {
    const { d, idioma } = await abrir();
    idioma('en');
    (d.querySelector('[data-testid="view-scatter"]') as HTMLElement).click();
    await expect.poll(() => d.querySelectorAll('[data-testid="explorador-ficha"]').length).toBe(0);
    (d.querySelector('[data-testid="view-lines"]') as HTMLElement).click();
    await expect.poll(() => fechas(d)).toEqual(['March 2024', '12/19/2026']);
  });
});
