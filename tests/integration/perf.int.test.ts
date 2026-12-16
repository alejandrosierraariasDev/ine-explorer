import net, { type AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/server.js';
import { after, before, BUDGET, NOW, serve } from '../baseline.js';
import { fakeMcp } from '../fake.js';

/**
 * Tamaño transferido de la portada (AC-CHART-8-3), medido en el cable: todos los bytes que devuelve el servidor
 * a un GET / (línea de estado, cabeceras y cuerpo). La base B se mide igual, en la misma ejecución, sirviendo la
 * portada de antes del cambio con las mismas cabeceras.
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

/** Bytes recibidos por el socket al pedir un documento con HTTP/1.1 y cerrar la conexión. */
function transferred(url: string): Promise<Buffer> {
  const { hostname, port, pathname } = new URL(url);
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const socket = net.connect(Number(port), hostname, () => socket.end(`GET ${pathname} HTTP/1.1\r\nHost: ${hostname}\r\nConnection: close\r\n\r\n`));
    socket.on('data', (chunk: Buffer) => chunks.push(chunk));
    socket.on('end', () => resolve(Buffer.concat(chunks)));
    socket.on('error', reject);
  });
}

async function appUrl(): Promise<string> {
  const app = createApp({ url: 'http://mcp.test/mcp', fetcher: fakeMcp().fetcher });
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  closers.push(() => {
    app.close();
  });
  return `http://127.0.0.1:${(app.address() as AddressInfo).port}/`;
}

async function baseUrl(): Promise<string> {
  const base = await serve({ antes: before() });
  closers.push(base.close);
  return `${base.url}antes`;
}

const bodyOf = (raw: Buffer): Buffer => raw.subarray(raw.indexOf('\r\n\r\n') + 4);

/**
 * Línea de estado y cabeceras, con el valor de content-length sustituido: es lo único de la cabecera que depende
 * del cuerpo, y ocupa un byte más cuando la portada pasa de 9999 bytes.
 */
const headOf = (raw: Buffer): string =>
  raw
    .subarray(0, raw.indexOf('\r\n\r\n') + 4)
    .toString()
    .replace(/^content-length: \d+$/im, 'content-length: N');

describe('tamaño transferido de la portada frente a la base B', () => {
  it('la aplicación transfiere como mucho 1,10 × lo que transfería la portada de antes', async () => {
    const now = await transferred(await appUrl());
    const base = await transferred(await baseUrl());
    expect(base.length).toBeGreaterThan(before().length);
    expect(now.length / base.length).toBeLessThanOrEqual(BUDGET);
  });

  it('se miden en las mismas condiciones: mismas cabeceras, y cada cuerpo es su portada entera', async () => {
    const now = await transferred(await appUrl());
    const base = await transferred(await baseUrl());
    expect(now.subarray(0, 15).toString()).toBe('HTTP/1.1 200 OK');
    expect(base.subarray(0, 15).toString()).toBe('HTTP/1.1 200 OK');
    expect(bodyOf(base).equals(before())).toBe(true);
    expect(bodyOf(now).equals(await after())).toBe(true);
    expect(headOf(now)).toContain('content-length: N');
    expect(headOf(now)).toHaveLength(headOf(base).length);
  });

  it('la base responde 404 a lo que no es su documento', async () => {
    const base = await serve({ antes: before() });
    closers.push(base.close);
    expect((await transferred(`${base.url}otra`)).subarray(0, 22).toString()).toBe('HTTP/1.1 404 Not Found');
  });
});
