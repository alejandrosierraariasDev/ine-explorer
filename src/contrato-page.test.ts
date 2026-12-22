import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COMPARAR_FIELDS, compararOf } from './comparar.js';
import { CRUCE_EJEMPLO } from './cruce-snapshot.js';
import { CONTRATO_PATH, cruceExampleHtml, compararExampleHtml, compararFieldsHtml, compararParamsHtml, renderContratoDoc } from './contrato-page.js';
import type { IpcRecord } from './ipc-data.js';

const RECORDS: IpcRecord[] = [1, 2].map((m) => ({ indicador: 'IPC general. Variación anual', territorio: 'España', periodo: `2026-0${m}`, valor: m / 10, unidad: '%', fuente: 'INE', fecha_descarga: '2026-12-19' }));
const RESP = compararOf(RECORDS);

describe('documento del contrato', () => {
  it('tiene una sección por consulta', () => {
    const html = renderContratoDoc(RESP);
    for (const id of ['contrato-seccion-serie', 'cruce-seccion', 'contrato-seccion-comparar-territorios']) expect(html.split(`data-testid="${id}"`)).toHaveLength(2);
    expect(html).toContain('Consulta «comparar territorios»');
  });
  it('nombra los dos parámetros', () => {
    const html = compararParamsHtml();
    expect(html.split('data-testid="contrato-comparar-parametro"')).toHaveLength(3);
    expect(html).toContain('<span class="serie-mono">indicador</span>');
    expect(html).toContain('<span class="serie-mono">territorios</span>');
  });
  it('lista cada campo con nombre y tipo', () => {
    const html = compararFieldsHtml();
    const rows = [...html.matchAll(/data-testid="campo-nombre">(.*?)<\/span><\/th><td><span class="serie-mono" data-testid="campo-tipo">(.*?)<\/span>/g)].map((m) => [m[1], m[2]]);
    expect(rows).toEqual(COMPARAR_FIELDS.map((f) => [f.nombre, f.tipo]));
    expect(html.split('data-testid="contrato-comparar-campo"')).toHaveLength(COMPARAR_FIELDS.length + 1);
  });
  it('el ejemplo es la respuesta servida, con su petición, indicador y territorios', () => {
    const html = compararExampleHtml(RESP);
    const json = /data-testid="contrato-comparar-ejemplo-respuesta">([\s\S]*?)<\/code>/.exec(html)?.[1] ?? '';
    expect(JSON.parse(json.replace(/&quot;/g, '"'))).toEqual(RESP);
    expect(html).toContain('data-testid="contrato-comparar-ejemplo-peticion">GET data/comparar/ipc-general.json<');
    expect(html).toContain('data-testid="contrato-comparar-ejemplo-indicador">ipc-general<');
    expect(html).toContain('data-testid="contrato-comparar-ejemplo-territorio">espana<');
  });
  it('sin datos no inventa ejemplo', () => {
    expect(compararExampleHtml()).not.toContain('ejemplo-respuesta');
    expect(renderContratoDoc()).toContain('no había datos descargados');
  });
  it('el documento completo coincide byte a byte con el publicado', () => {
    const golden = (name: string): string => readFileSync(new URL(`../tests/fixtures/contrato-doc/${name}.html`, import.meta.url), 'utf8');
    expect(renderContratoDoc(RESP, CRUCE_EJEMPLO)).toBe(golden('con-datos'));
    expect(renderContratoDoc()).toBe(golden('sin-datos'));
  });
  it('con varios territorios los separa con coma', () => {
    const dos = { ...RESP, total_territorios: 2, territorios: [...RESP.territorios, { ...RESP.territorios[0]!, codigo: 'madrid' }] };
    expect(compararExampleHtml(dos)).toContain('espana</code>, <code data-testid="contrato-comparar-ejemplo-territorio">madrid</code>.');
  });
});

describe('sección cruce del contrato', () => {
  it('cruce: tres parámetros, respuesta, esquema y ejemplo', () => {
    const html = renderContratoDoc(RESP, CRUCE_EJEMPLO);
    expect(html.split('data-testid="cruce-parametro"')).toHaveLength(4);
    expect(html).toContain('data-testid="cruce-respuesta"');
    const schema = /cruce-esquema">([\s\S]*?)<\/code>/.exec(html)?.[1] ?? '';
    expect(JSON.parse(schema.replace(/&quot;/g, '"'))).toHaveProperty('required');
    const json = /cruce-ejemplo-respuesta">([\s\S]*?)<\/code>/.exec(html)?.[1] ?? '';
    expect(JSON.parse(json.replace(/&quot;/g, '"'))).toEqual(CRUCE_EJEMPLO);
    expect(html).toContain('cruce-ejemplo-peticion">/cruce?indicador_a=ipc-indice&amp;indicador_b=coste-salarial&amp;periodo=2025<');
  });
  it('cruce sin datos no inventa ejemplo', () => {
    expect(cruceExampleHtml()).not.toContain('cruce-ejemplo-respuesta');
    expect(cruceExampleHtml()).toContain('no había datos');
  });
  it('se publica en contrato.html', () => {
    expect(CONTRATO_PATH).toBe('/contrato.html');
  });
});
