import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/server.js';
import { NOW } from '../baseline.js';
import { fakeMcp, longFixtures, upToSecondQuarter, type Fixtures } from '../fake.js';

/**
 * FACT-33 con los datos de la especificación: la serie larga real sin el coste salarial del tercer trimestre de 2026,
 * que es lo que publicaba el INE cuando se escribió (portada del 16-12-2026). La portada completa, servida por la
 * aplicación contra el doble del MCP, lleva en el dato clave exactamente «+1,7 %» y, justo detrás, su contexto de
 * siempre. Con la observación nueva del INE la cifra es otra («+0,2 %»), pero el marcado es el mismo.
 */
const closers: Array<() => void> = [];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  closers.splice(0).forEach((close) => close());
});

async function page(getFixtures: () => Fixtures): Promise<string> {
  const app = createApp({ url: 'http://mcp.test/mcp', fetcher: fakeMcp(getFixtures).fetcher });
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  closers.push(() => {
    app.close();
  });
  const response = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}/`);
  expect(response.status).toBe(200);
  return response.text();
}

// El dato y su contexto son dos párrafos hermanos, sin nada entre ellos: quien busque el dato por su marca, por su
// clase o por la forma de su texto llega al mismo nodo, y el siguiente es el contexto.
const HERO = /<section class="phrase"><p class="key-figure key-figure--(\w+)" data-testid="dato-clave">([^<]*)<\/p><p data-testid="descripcion">([^<]*)<\/p><\/section>/;

describe('dato clave y contexto de la portada (FACT-33)', () => {
  it('con los datos de la especificación, el dato es exactamente «+1,7 %» y su contexto va justo detrás', async () => {
    const html = await page(upToSecondQuarter);
    const match = HERO.exec(html);
    expect(match?.slice(1)).toEqual(['gain', '+1,7 %', 'Entre 2018 y 2026, los salarios han ganado un 1,7 % de poder adquisitivo frente al IPC.']);
    expect(html.match(/data-testid="dato-clave"/g)).toHaveLength(1);
    expect(html.match(/data-testid="descripcion"/g)).toHaveLength(1);
    expect(html.match(/<h1>IPC frente a salarios<\/h1>/g)).toHaveLength(1);
  });

  it('con el tercer trimestre de 2026 publicado, el mismo marcado lleva la cifra del INE de hoy', async () => {
    const match = HERO.exec(await page(longFixtures));
    expect(match?.[2]).toBe('+0,2 %');
    expect(match?.[2]).toMatch(/^[+−-]\d+,\d %$/);
  });
});
