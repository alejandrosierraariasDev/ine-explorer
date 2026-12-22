import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COMPARAR_FIELDS } from '../../src/comparar.js';
import { COMPARAR, COMPARAR_JSON } from '../../src/comparar-snapshot.js';
import { createDataCache } from '../../src/ipc-route.js';
import { createApp } from '../../src/server.js';
import { contractErrors } from '../../src/serie.js';

let app: Server;
let base: string;

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  app = createApp({ url: 'u', fetcher: () => Promise.reject(new Error('INE caído')) }, undefined, undefined, createDataCache(0)).listen(0);
  base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
});
afterEach(() => {
  app.close();
  vi.restoreAllMocks();
});

const unescape = (s: string): string => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

describe('comparar territorios precalculado, con el INE caído', () => {
  it('el documento se sirve con y sin extensión, con las tres secciones y todos los campos', async () => {
    for (const path of ['/contrato.html', '/contrato']) {
      const res = await fetch(base + path);
      const html = await res.text();
      expect(res.status).toBe(200);
      for (const id of ['contrato-seccion-serie', 'cruce-seccion', 'contrato-seccion-comparar-territorios']) expect(html).toContain(`data-testid="${id}"`);
      for (const f of COMPARAR_FIELDS) expect(html).toContain(`data-testid="campo-nombre">${f.nombre}<`);
    }
  });
  it('la petición del ejemplo responde 200 con el mismo JSON que el ejemplo', async () => {
    const html = await (await fetch(`${base}/contrato.html`)).text();
    const get = /ejemplo-peticion">GET ([^<]+)</.exec(html)?.[1] ?? '';
    const res = await fetch(new URL(get, `${base}/`));
    expect(res.status).toBe(200);
    const served = await res.text();
    expect(served).toBe(COMPARAR_JSON);
    const example = /ejemplo-respuesta">([\s\S]*?)<\/code>/.exec(html)?.[1] ?? '';
    expect(JSON.parse(unescape(example))).toEqual(JSON.parse(served));
    expect(html).toContain(`ejemplo-indicador">${COMPARAR.indicador}<`);
    for (const t of COMPARAR.territorios) expect(html).toContain(`ejemplo-territorio">${t.codigo}<`);
  });
  it('health y portada siguen respondiendo', async () => {
    expect((await fetch(`${base}/health`)).status).toBe(200);
    expect((await fetch(`${base}/`)).status).toBeLessThan(600);
  });
});

function removeAt(node: unknown, parts: string[]): void {
  const [head = '', ...rest] = parts;
  const key = head.replace('[]', '');
  const obj = node as Record<string, unknown>;
  if (rest.length === 0) {
    Reflect.deleteProperty(obj, key);
    return;
  }
  const child = obj[key];
  removeAt(head.endsWith('[]') ? (child as unknown[])[0] : child, rest);
}

describe('contrato de la respuesta real', () => {
  it('la respuesta real lo cumple y tiene datos', () => {
    expect(contractErrors(COMPARAR, COMPARAR_FIELDS)).toEqual([]);
    expect(COMPARAR.territorios[0]?.datos.length).toBeGreaterThan(0);
    expect(COMPARAR.nombre).not.toBe('');
    expect(COMPARAR.total_territorios).toBe(COMPARAR.territorios.length);
  });
  it('falla al quitar cualquier campo documentado', () => {
    for (const f of COMPARAR_FIELDS) {
      const copy = JSON.parse(COMPARAR_JSON) as Record<string, unknown>;
      removeAt(copy, f.nombre.split('.'));
      expect(contractErrors(copy, COMPARAR_FIELDS), f.nombre).not.toEqual([]);
    }
  });
  it('falla si un valor numérico pasa a texto', () => {
    const copy = JSON.parse(COMPARAR_JSON) as { territorios: Array<{ datos: Array<{ valor: unknown }> }> };
    (copy.territorios[0]?.datos[0] as { valor: unknown }).valor = '1';
    expect(contractErrors(copy, COMPARAR_FIELDS)).not.toEqual([]);
  });
  it('falla si cualquier campo numérico documentado del primer nivel pasa a texto', () => {
    const top = COMPARAR_FIELDS.filter((f) => f.tipo === 'number' && !f.nombre.includes('.') && !f.nombre.includes('['));
    expect(top.length).toBeGreaterThan(0);
    for (const f of top) {
      const copy = JSON.parse(COMPARAR_JSON) as Record<string, unknown>;
      copy[f.nombre] = String(copy[f.nombre]);
      expect(contractErrors(copy, COMPARAR_FIELDS), f.nombre).not.toEqual([]);
    }
  });
});

describe('cruce, con el INE caído', () => {
  it('la petición del ejemplo responde lo mismo que el documento', async () => {
    const html = await (await fetch(`${base}/contrato.html`)).text();
    const get = unescape(/cruce-ejemplo-peticion">([^<]+)</.exec(html)?.[1] ?? '');
    const res = await fetch(new URL(get, `${base}/`));
    expect(res.status).toBe(200);
    const example = unescape(/cruce-ejemplo-respuesta">([\s\S]*?)<\/code>/.exec(html)?.[1] ?? '');
    expect(await res.json()).toEqual(JSON.parse(example));
  });
  it('parámetros incorrectos dan 400 y un periodo sin datos 404', async () => {
    expect((await fetch(`${base}/cruce?indicador_a=ipc-indice`)).status).toBe(400);
    expect((await fetch(`${base}/cruce?indicador_a=ipc-indice&indicador_b=coste-salarial&periodo=1900`)).status).toBe(404);
  });
});
