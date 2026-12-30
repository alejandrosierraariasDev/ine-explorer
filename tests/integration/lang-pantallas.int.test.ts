import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createCruceCache, createCruceParCache } from '../../src/cruce-route.js';
import { mcpGrabado, paroGrabadoEstado, rentaParoGrabada } from '../../src/grabado.js';
import { createDataCache } from '../../src/ipc-route.js';
import { createApp } from '../../src/server.js';
import { abrirPantalla, textosEnEspanol, textosVisibles, type ComoAbrir, type PantallaAbierta } from '../pantalla-dom.js';
import { MARCA_SIN_RED_HTML } from '../../src/offline.js';

// FACT-106 (REQ-I18N-4): con «English», ninguna pantalla mezcla idiomas: cada una de las ocho pantallas, abierta de la
// app con sus scripts y sus datos, deja todos sus textos visibles y sus etiquetas accesibles en inglés. Con el INE
// respondiendo (respuestas grabadas del MCP real) y con el INE caído (último dato bueno guardado).
const PANTALLAS = ['./', 'ipc.html', 'calor.html', 'piramide.html', 'relaciones.html', 'dispersion.html', 'areas.html', 'explorador.html'];
const caido = (): Promise<Response> => Promise.reject(new Error('connect ECONNREFUSED'));

async function servir(app: Server): Promise<string> {
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${(app.address() as AddressInfo).port}/`;
}

/** La pantalla ya pintada: sin «Cargando…» y con el idioma pedido en <html>. */
async function pintada(base: string, ruta: string, lang: 'en' | 'es', como: ComoAbrir = {}): Promise<PantallaAbierta> {
  const p = await abrirPantalla(base, ruta, lang, como);
  await p.hasta(() => p.d.documentElement.lang === lang);
  // Lo que pide datos los pinta en cuanto llegan; si algo se queda cargando, también se mira tal cual.
  await p.hasta(() => !textosVisibles(p.d).some((t) => /Cargando|Loading/.test(t)), 5000).catch(() => undefined);
  await new Promise((r) => setTimeout(r, 150));
  return p;
}

let bien: Server;
let malo: Server;
let baseBien = '';
let baseMalo = '';

beforeAll(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  bien = createApp({ url: 'grabado:', fetcher: mcpGrabado() }, undefined, undefined, undefined, { deadlineMs: 2000 });
  const cruce = createCruceCache(0, undefined, undefined, rentaParoGrabada);
  malo = createApp({ url: 'http://mcp.test/mcp', fetcher: caido }, undefined, undefined, undefined, { deadlineMs: 300, cruce, crucePar: createCruceParCache(0), paro: createDataCache(0), paroSeed: paroGrabadoEstado });
  [baseBien, baseMalo] = await Promise.all([servir(bien), servir(malo)]);
}, 10_000);

afterAll(() => {
  bien.close();
  malo.close();
  vi.restoreAllMocks();
});

describe('pantallas en inglés con el INE respondiendo (FACT-106)', () => {
  for (const ruta of PANTALLAS) {
    it(`${ruta}: con «English» ningún texto visible queda en español; con «Español», sí lo está`, async () => {
      const en = await pintada(baseBien, ruta, 'en');
      expect(textosEnEspanol(en.d)).toEqual([]);
      en.cerrar();
      const es = await pintada(baseBien, ruta, 'es');
      expect(textosEnEspanol(es.d).length).toBeGreaterThan(0);
      es.cerrar();
    }, 30_000);
  }
});

describe('cuadrícula de calor con el INE caído: último dato bueno (FACT-106, REQ-I18N-2)', () => {
  it('el aviso de último dato bueno sale en inglés y ningún otro texto de la pantalla está en español', async () => {
    const p = await pintada(baseMalo, 'calor.html', 'en');
    await p.hasta(() => p.d.querySelector('[data-testid="notice-last-good"]') !== null);
    expect(p.d.querySelector('[data-testid="notice-last-good"]')?.textContent).toMatch(/^Showing the latest available data from \d{2}\/\d{2}\/\d{4}: it could not be updated from the INE$/);
    expect(textosEnEspanol(p.d)).toEqual([]);
    p.cerrar();
  }, 30_000);
});

// FACT-106 (REQ-I18N-1): cada pantalla abierta sin red desde la copia del worker (su documento con la marca que le pone
// el worker, sus scripts guardados y sin red para los datos) muestra el aviso de falta de conexión: en español por
// defecto y en inglés con «English», sin ningún otro texto en español.
const FECHA = 'Tue, 29 Dec 2026 10:00:00 GMT';
const sinRed: ComoAbrir = { documento: (html) => html.replace('<head>', `<head>${MARCA_SIN_RED_HTML.replace('#', FECHA)}`), sinRed: true };

describe('pantallas abiertas sin red desde la copia guardada (FACT-106, REQ-I18N-1)', () => {
  for (const ruta of PANTALLAS) {
    it(`${ruta}: el aviso de falta de conexión sale en español y, con «English», en inglés y sin nada en español`, async () => {
      const es = await pintada(baseBien, ruta, 'es', sinRed);
      expect([...es.d.querySelectorAll('[data-testid="notice-offline"]')].map((n) => n.textContent)).toEqual(['Sin conexión: mostrando datos guardados del 29/12/2026.']);
      es.cerrar();
      const en = await pintada(baseBien, ruta, 'en', sinRed);
      expect([...en.d.querySelectorAll('[data-testid="notice-offline"]')].map((n) => n.textContent)).toEqual(['No connection: showing data saved on 29/12/2026.']);
      expect(textosEnEspanol(en.d)).toEqual([]);
      en.cerrar();
    }, 30_000);
  }
});
