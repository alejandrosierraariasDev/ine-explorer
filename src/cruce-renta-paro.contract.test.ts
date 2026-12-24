import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CCAA, paroDe, rentaDe, rentaParoMcp } from '../tests/renta-paro-mcp.js';
import { cruceAnioPath, CRUCE_FIELDS, CRUCE_PERIODOS_PATH, CRUCE_RENTA_PARO_PATH, cruceSchema, PARO, RENTA, type Cruce } from './cruce.js';
import { createApp } from './server.js';
import { contractErrors } from './serie.js';
import { slug } from './renta-paro-data.js';

// Contrato de «cruce» con renta neta media por persona (€) y tasa de paro (%) de las 17 comunidades autónomas, Ceuta y
// Melilla, servidos por la capa de datos (MCP del INE, aquí un doble con datos de prueba: renta 2021-2023, paro 2021-2022).

/** Errores de un valor frente al JSON Schema de «cruce» (tipos, obligatorios y sin campos de más). */
function schemaErrors(v: unknown, s: Record<string, unknown>, path = '$'): string[] {
  let type: string = typeof v;
  if (Array.isArray(v)) type = 'array';
  else if (v === null) type = 'null';
  if (type !== s.type) return [`${path}: se esperaba ${String(s.type)} y llegó ${type}`];
  if (type === 'array') return (v as unknown[]).flatMap((x, i) => schemaErrors(x, s.items as Record<string, unknown>, `${path}[${i}]`));
  if (type !== 'object') return [];
  const props = s.properties as Record<string, Record<string, unknown>>;
  const o = v as Record<string, unknown>;
  const missing = (s.required as string[]).filter((k) => !(k in o)).map((k) => `${path}.${k}: falta`);
  const extra = Object.keys(o).filter((k) => !(k in props)).map((k) => `${path}.${k}: no documentado`);
  return [...missing, ...extra, ...Object.keys(props).filter((k) => k in o).flatMap((k) => schemaErrors(o[k], props[k] as Record<string, unknown>, `${path}.${k}`))];
}

let app: Server;
let base: string;
beforeAll(async () => {
  app = createApp({ url: 'http://mcp.test/mcp', fetcher: rentaParoMcp().fetcher });
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
});
afterAll(() => {
  app.close();
});

const get = async (path: string): Promise<{ status: number; body: Cruce }> => {
  const res = await fetch(base + path);
  return { status: res.status, body: (await res.json()) as Cruce };
};

describe('contrato de «cruce»: renta y paro de la capa de datos', () => {
  it('la consulta del último año común y el fichero propio cumplen el esquema documentado', async () => {
    for (const path of [`/cruce?indicador_a=${RENTA}&indicador_b=${PARO}&periodo=2022`, CRUCE_RENTA_PARO_PATH]) {
      const { status, body } = await get(path);
      expect(status, path).toBe(200);
      expect(schemaErrors(body, cruceSchema()), path).toEqual([]);
      expect(contractErrors(body, CRUCE_FIELDS), path).toEqual([]);
    }
  });
  it('trae los 19 territorios, cada uno una vez, del año 2022 y con los valores servidos', async () => {
    const { body } = await get(CRUCE_RENTA_PARO_PATH);
    expect(body).toMatchObject({ periodo: '2022', total_territorios: 19, indicador_a: { id: RENTA, unidad: '€' }, indicador_b: { id: PARO, unidad: '%' } });
    expect(body.territorios.map((t) => t.codigo)).toEqual(CCAA.map(([, n]) => slug(n)));
    expect(body.territorios).toEqual(CCAA.map(([, nombre], i) => ({ codigo: slug(nombre), nombre, valor_a: rentaDe(i, 2022), valor_b: paroDe(i, 2022) })));
  });
  it('el esquema detecta un campo de menos, uno de más o un tipo distinto', async () => {
    const { body } = await get(CRUCE_RENTA_PARO_PATH);
    const sinFuente: Record<string, unknown> = { ...body };
    delete sinFuente.fuente;
    expect(schemaErrors(sinFuente, cruceSchema())).toEqual(['$.fuente: falta']);
    expect(schemaErrors({ ...body, extra: 1 }, cruceSchema())).toEqual(['$.extra: no documentado']);
    expect(schemaErrors({ ...body, territorios: [{ ...body.territorios[0], valor_a: '1' }] }, cruceSchema())).toEqual(['$.territorios[0].valor_a: se esperaba number y llegó string']);
  });
  it('el fichero de años lista los años con renta y paro y la consulta «cruce» da los datos de cada uno', async () => {
    const { status, body } = await get(CRUCE_PERIODOS_PATH);
    const { periodos } = body as unknown as { periodos: string[] };
    expect(status).toBe(200);
    expect(periodos).toEqual(['2021', '2022']);
    for (const p of periodos) {
      const consulta = await get(`/cruce?indicador_a=${RENTA}&indicador_b=${PARO}&periodo=${p}`);
      expect(consulta.body.periodo).toBe(p);
      expect(await get(cruceAnioPath(p))).toStrictEqual(consulta);
    }
  });
});
