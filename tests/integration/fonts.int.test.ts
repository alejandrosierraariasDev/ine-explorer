import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/server.js';
import { fakeMcp } from '../fake.js';

/**
 * Fuentes autoalojadas (REQ-DIS-6), por HTTP real: se pide la portada a la aplicación, se leen de su hoja de
 * estilos las url() de cada @font-face y se descarga cada una como haría el navegador, resolviéndola contra la
 * dirección de la portada.
 */
const closers: Array<() => void> = [];
afterEach(() => closers.splice(0).forEach((close) => close()));

async function origin(): Promise<string> {
  const app = createApp({ url: 'http://mcp.test/mcp', fetcher: fakeMcp().fetcher });
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  closers.push(() => {
    app.close();
  });
  return `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
}

const facesOf = (html: string): string[] => html.match(/@font-face\{[^}]*\}/g) ?? [];
const srcOf = (face: string): string => String(/src:url\(([^)]*)\)/.exec(face)?.[1]);
const onDisk = (name: string): Buffer => readFileSync(new URL(`../../public/fonts/${name}`, import.meta.url));

describe('las fuentes de la portada se sirven desde el propio sitio', () => {
  it('cada @font-face de la portada servida lleva font-display: swap y una fuente que responde en el mismo origen', async () => {
    const base = await origin();
    const page = `${base}/?utm=1`;
    const html = await (await fetch(page)).text();
    const faces = facesOf(html);
    expect(faces.map((f) => /font-family:([^;]*)/.exec(f)?.[1])).toEqual(['Fraunces', 'Geist']);
    for (const face of faces) {
      expect(face).toContain('font-display:swap');
      const url = new URL(srcOf(face), page);
      expect(url.origin).toBe(base);
      const res = await fetch(url);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('font/woff2');
      const body = Buffer.from(await res.arrayBuffer());
      expect(body.subarray(0, 4).toString('latin1')).toBe('wOF2');
      expect(body.equals(onDisk(url.pathname.slice('/fonts/'.length)))).toBe(true);
    }
  });

  it('la portada no nombra ningún otro origen para estilos ni fuentes', async () => {
    const html = await (await fetch(`${await origin()}/`)).text();
    const head = html.slice(0, html.indexOf('</head>'));
    expect(head).not.toMatch(/url\(\s*["']?(?:[a-z]+:|\/\/)/i);
    expect(head).not.toContain('@import');
    expect(head).not.toMatch(/<link[^>]*rel="(?:stylesheet|preconnect|preload)"/);
    expect(head).not.toMatch(/fonts\.(?:googleapis|gstatic)|vercel|fontsource/i);
  });

  it('servir las fuentes no gasta consultas al INE ni cambia la portada', async () => {
    const fake = fakeMcp();
    const app = createApp({ url: 'http://mcp.test/mcp', fetcher: fake.fetcher });
    await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
    closers.push(() => {
      app.close();
    });
    const base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
    const first = await (await fetch(`${base}/`)).text();
    const calls = fake.calls.length;
    expect((await fetch(`${base}/fonts/geist.woff2`)).status).toBe(200);
    expect((await fetch(`${base}/fonts/fraunces.woff2`)).status).toBe(200);
    expect(fake.calls).toHaveLength(calls);
    expect(await (await fetch(`${base}/`)).text()).toBe(first);
  });
});
