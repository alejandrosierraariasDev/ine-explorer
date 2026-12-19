import http from 'node:http';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/server.js';
import { fakeMcp } from '../fake.js';

// FACT-39: la cabecera de la portada (la que monta la app y el esqueleto estático de dist) lleva icono del
// propio sitio, theme-color de la marca, título con «IPC» y «salarios» y una descripción no vacía.
const servers: http.Server[] = [];
afterEach(() => {
  servers.splice(0).forEach((s) => s.close());
});

async function listen(server: http.Server): Promise<string> {
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

const head = (html: string): string => html.slice(0, html.indexOf('</head>'));
const attr = (tag: string, name: string): string => new RegExp(`${name}="([^"]*)"`).exec(tag)?.[1] ?? '';
const tags = (html: string, re: RegExp): string[] => Array.from(head(html).matchAll(re), (m) => m[0]);

function checkHead(html: string): string {
  const themes = tags(html, /<meta name="theme-color"[^>]*>/g);
  expect(themes).toHaveLength(1);
  expect(attr(themes[0] ?? '', 'content')).toBe('#121416');
  const descriptions = tags(html, /<meta name="description"[^>]*>/g);
  expect(descriptions).toHaveLength(1);
  expect(attr(descriptions[0] ?? '', 'content').trim().length).toBeGreaterThan(0);
  const title = /<title>([^<]*)<\/title>/.exec(head(html))?.[1] ?? '';
  expect(title).toContain('IPC');
  expect(title).toContain('salarios');
  const icons = tags(html, /<link rel="icon"[^>]*>/g);
  expect(icons).toHaveLength(1);
  return attr(icons[0] ?? '', 'href');
}

describe('cabecera de la portada (FACT-39)', () => {
  it('la portada servida declara metadatos y su icono responde 200 desde el mismo origen', async () => {
    const base = await listen(createApp({ url: 'u', fetcher: fakeMcp().fetcher }));
    const page = await fetch(`${base}/`);
    expect(page.status).toBe(200);
    const href = checkHead(await page.text());
    const icon = new URL(href, `${base}/`);
    expect(icon.origin).toBe(new URL(base).origin);
    const res = await fetch(icon);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/svg+xml');
    expect(await res.text()).toMatch(/^<svg[\s\S]*#85CED1[\s\S]*<\/svg>$/);
  });

  it('el esqueleto estático (index.html) declara los mismos metadatos con un icono relativo', () => {
    const href = checkHead(readFileSync('index.html', 'utf8'));
    expect(href).toBe('favicon.svg');
  });
});
