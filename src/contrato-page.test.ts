import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COMPARAR_FIELDS, compararOf } from './comparar.js';
import { CONTRATO_PATH, compararExampleHtml, compararFieldsHtml, compararParamsHtml, renderContratoDoc } from './contrato-page.js';
import type { IpcRecord } from './ipc-data.js';

const RECORDS: IpcRecord[] = [1, 2].map((m) => ({ indicador: 'IPC general. Variación anual', territorio: 'España', periodo: `2026-0${m}`, valor: m / 10, unidad: '%', fuente: 'INE', fecha_descarga: '2026-12-19' }));
const RESP = compararOf(RECORDS);

describe('documento del contrato', () => {
  it('tiene una sección por consulta', () => {
    const html = renderContratoDoc(RESP);
    for (const id of ['serie', 'cruce', 'comparar-territorios']) expect(html.split(`data-testid="contrato-seccion-${id}"`)).toHaveLength(2);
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
    expect(renderContratoDoc(RESP)).toBe(golden('con-datos'));
    expect(renderContratoDoc()).toBe(golden('sin-datos'));
  });
  it('con varios territorios los separa con coma', () => {
    const dos = { ...RESP, total_territorios: 2, territorios: [...RESP.territorios, { ...RESP.territorios[0]!, codigo: 'madrid' }] };
    expect(compararExampleHtml(dos)).toContain('espana</code>, <code data-testid="contrato-comparar-ejemplo-territorio">madrid</code>.');
  });
  it('se publica en contrato.html', () => {
    expect(CONTRATO_PATH).toBe('/contrato.html');
  });
});
