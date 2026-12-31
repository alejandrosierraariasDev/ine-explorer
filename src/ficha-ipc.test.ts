import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, describe, expect, it } from 'vitest';
import { FICHA_IPC_PATH, fichaBody, fichaDe } from './ficha-ipc.js';
import { mcpGrabado } from './grabado.js';
import { publicacionPortada, portadaPublicada } from './portada-estatica.js';
import type { Fetcher } from './mcp.js';
import { createApp, replyFicha } from './server.js';
import type { SeriesSource } from './source.js';
import { fakeRes } from '../tests/fake-res.js';
import { fakeMcp } from '../tests/fake.js';

// FACT-108: la ficha del IPC (último dato mensual y actualización de su tabla) que lee el Explorador.
const fuente = (extra: Partial<SeriesSource>): SeriesSource => ({ series: 'ipc', operation: 'IPC', table: 'T', url: 'u', filters: [], ...extra });

describe('ficha del IPC', () => {
  it('se publica en su propia ruta', () => {
    expect(FICHA_IPC_PATH).toBe('/data/ipc-ficha.json');
  });
  it('toma el último dato y la actualización de la fuente, en el español de origen y en ISO', () => {
    expect(fichaDe(fuente({ period: { label: 'marzo 2024', iso: '2024-03' }, tableUpdated: { dmy: '19/12/2026', iso: '2026-12-19' } }))).toEqual({
      ultimo_dato: { periodo: '2024-03', texto: 'marzo 2024' },
      actualizacion: { fecha: '2026-12-19', texto: '19/12/2026' },
    });
  });
  it('lleva solo lo que la fuente tiene; sin nada, no hay ficha', () => {
    expect(fichaDe(fuente({ period: { label: 'marzo 2024', iso: '2024-03' } }))).toStrictEqual({ ultimo_dato: { periodo: '2024-03', texto: 'marzo 2024' } });
    expect(fichaDe(fuente({ tableUpdated: { dmy: '19/12/2026', iso: '2026-12-19' } }))).toStrictEqual({ actualizacion: { fecha: '2026-12-19', texto: '19/12/2026' } });
    expect(fichaDe(fuente({}))).toBeUndefined();
  });
  it('sin ficha, el cuerpo es un objeto vacío', () => {
    expect(fichaBody(undefined)).toBe('{}\n');
  });
  it('el cuerpo es el JSON con sangría de dos espacios y salto final', () => {
    expect(fichaBody({ ultimo_dato: { periodo: '2024-03', texto: 'marzo 2024' } })).toBe('{\n  "ultimo_dato": {\n    "periodo": "2024-03",\n    "texto": "marzo 2024"\n  }\n}\n');
  });
});

describe('respuesta de la ficha', () => {
  it('con ficha: 200, JSON sin caché y su longitud', () => {
    const { res, out } = fakeRes();
    replyFicha(res, { ultimo_dato: { periodo: '2024-03', texto: 'marzo 2024' } });
    const body = fichaBody({ ultimo_dato: { periodo: '2024-03', texto: 'marzo 2024' } });
    expect(out).toEqual({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-length': Buffer.byteLength(body) }, body });
  });
  it('sin ficha: 404', () => {
    const { res, out } = fakeRes();
    replyFicha(res, undefined);
    expect(out).toEqual({ status: 404, headers: { 'content-type': 'text/plain' }, body: 'Not found' });
  });
});

describe('ficha publicada con la portada', () => {
  const grabado = { url: 'grabado:', fetcher: mcpGrabado() };
  const NOW = new Date('2026-12-20T00:00:00Z');
  it('la misma descarga da la portada publicada y la ficha del IPC', async () => {
    const p = await publicacionPortada(grabado, NOW);
    expect(p.html).toBe(await portadaPublicada(grabado, NOW));
    expect(p.ficha).toBe(fichaBody({ ultimo_dato: { periodo: '2026-11', texto: 'noviembre 2026' } }));
  });
});

describe('ruta de la ficha en la app', () => {
  const servidores: Server[] = [];
  afterAll(() => {
    for (const s of servidores) s.close();
  });
  async function pedir(fetcher: Fetcher, method = 'GET', ruta = FICHA_IPC_PATH): Promise<{ status: number; type: string | null; text: string }> {
    const app = createApp({ url: 'u', fetcher }).listen(0);
    servidores.push(app);
    await new Promise((r) => app.once('listening', r));
    const res = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}${ruta}`, { method });
    return { status: res.status, type: res.headers.get('content-type'), text: await res.text() };
  }
  it('GET (también con consulta) da la ficha de la portada', async () => {
    const r = await pedir(fakeMcp().fetcher, 'GET', `${FICHA_IPC_PATH}?x=1`);
    expect(r).toEqual({ status: 200, type: 'application/json; charset=utf-8', text: fichaBody({ ultimo_dato: { periodo: '2026-10', texto: 'octubre 2026' } }) });
  });
  it('otro método no es la ficha: 404', async () => {
    const r = await pedir(fakeMcp().fetcher, 'POST');
    expect(r.status).toBe(404);
  });
  it('si el INE no responde, la portada no tiene ficha: 404', async () => {
    const r = await pedir(() => Promise.reject(new Error('sin red')));
    expect(r).toEqual({ status: 404, type: 'text/plain', text: 'Not found' });
  });
});
