import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { IpcRecord } from './ipc-data.js';
import { EXAMPLE_PERIODS, escapeText, exampleHtml, exampleOf, fieldsHtml, renderSerieDoc, SERIE_URL } from './serie-page.js';
import { contractErrors, SERIE_FIELDS } from './serie.js';

const rec = (m: number): IpcRecord => ({
  indicador: 'IPC general. Variación anual',
  territorio: 'España',
  periodo: `2026-${String(m).padStart(2, '0')}`,
  valor: m / 10,
  unidad: '%',
  fuente: 'INE',
  fecha_descarga: '2026-12-19',
});
const RECORDS = Array.from({ length: 10 }, (_, i) => rec(i + 1));

describe('documento de serie', () => {
  it('lista un campo por fila con su nombre y su tipo', () => {
    const rows = [...fieldsHtml().matchAll(/<span class="serie-mono" data-testid="serie-doc-campo-nombre">(.*?)<\/span><\/th><td><span class="serie-mono" data-testid="serie-doc-campo-tipo">(.*?)<\/span>/g)].map((m) => [m[1], m[2]]);
    expect(rows).toEqual(SERIE_FIELDS.map((f) => [f.nombre, f.tipo]));
    expect(fieldsHtml().split('data-testid="serie-doc-campo"')).toHaveLength(SERIE_FIELDS.length + 1);
  });
  it('cada fila se lee como un solo texto: nombre, tipo y descripción sin cortes de bloque', () => {
    const cells = fieldsHtml().split('<tr data-testid="serie-doc-campo">').slice(1).map((part) => part.split('</tr>')[0] ?? '');
    const span = (testid: string, text: string): string => `<span class="serie-mono" data-testid="serie-doc-campo-${testid}">${text}</span>`;
    expect(cells).toEqual(SERIE_FIELDS.map((f) => `<th scope="row">${span('nombre', f.nombre)}</th><td>${span('tipo', f.tipo)}</td><td>${escapeText(f.descripcion)}</td>`));
    expect(cells.filter((c) => c.includes('<code'))).toEqual([]);
    expect(renderSerieDoc()).toContain('.serie-mono{font-family:var(--font-mono)}');
  });
  it('describe los tres parámetros', () => {
    const page = renderSerieDoc(RECORDS);
    for (const p of ['indicador', 'territorio', 'rango de periodos']) expect(page).toContain(`<code>${p}</code>`);
  });
  it('el ejemplo es JSON válido con la forma del contrato, con los últimos periodos y su URL', () => {
    const html = exampleHtml(RECORDS);
    const json = /data-testid="serie-doc-ejemplo-respuesta">([\s\S]*?)<\/code>/.exec(html)?.[1] ?? '';
    const parsed = JSON.parse(json.replace(/&quot;/g, '"')) as { datos: Array<{ periodo: string }> };
    expect(contractErrors(parsed)).toEqual([]);
    expect(parsed.datos.map((d) => d.periodo)).toEqual(RECORDS.slice(-EXAMPLE_PERIODS).map((r) => r.periodo));
    expect(html).toContain(`href="${SERIE_URL}" data-testid="serie-doc-ejemplo-url"`);
    expect(html).toContain('IPC general');
    expect(html).toContain('España');
    expect(exampleOf(RECORDS).hasta).toBe('2026-10');
  });
  it('sin datos no inventa ejemplo', () => {
    const html = exampleHtml([]);
    expect(html).not.toContain('serie-doc-ejemplo-respuesta');
    expect(html).toContain('serie-doc-ejemplo-url');
    expect(renderSerieDoc()).toContain('no había datos descargados');
  });
  it('escapa el texto', () => {
    expect(escapeText('<a href="x">&</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
  });
  it('genera exactamente el documento publicado, con datos y sin ellos', () => {
    const golden = (name: string): string => readFileSync(new URL(`../tests/fixtures/serie-doc/${name}.html`, import.meta.url), 'utf8');
    expect(renderSerieDoc(RECORDS)).toBe(golden('con-datos'));
    expect(renderSerieDoc()).toBe(golden('sin-datos'));
  });
});
