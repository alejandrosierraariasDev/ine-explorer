import { describe, expect, it } from 'vitest';
import { fakePoblacionFiltrada, servidaFixtures, TABLA_CCAA_SIN_CODIGO, TABLA_NACIONAL_SIN_CODIGO } from '../tests/fake-poblacion.js';
import { AREAS_STYLE } from './ocupados-page.js';
import { fetchPiramide } from './piramide-data.js';
import { PIRAMIDE_STYLE } from './piramide-page.js';
import { consultaDe, pedidoDe } from './piramide-route.js';
import { connect } from './session.js';

type Fake = ReturnType<typeof fakePoblacionFiltrada>;
const tablasPedidas = (fake: Fake): string[] => fake.args.flatMap((a) => (Array.isArray(a.requests) ? (a.requests as Array<{ table_id: string; tv?: string[] }>) : [])).filter((r) => Array.isArray(r.tv)).map((r) => r.table_id);

describe('fetchPiramide de una comunidad', () => {
  it('usa la tabla de comunidades y devuelve su territorio y sus años', async () => {
    const fake = fakePoblacionFiltrada(() => servidaFixtures());
    const consulta = { ...consultaDe('andalucia'), anios: [2010, 2020] as [number, number] };
    const p = await fetchPiramide(await connect({ url: 'u', fetcher: fake.fetcher }), new Date('2026-12-25T10:00:00Z'), consulta);
    expect(tablasPedidas(fake)).toEqual([String(TABLA_CCAA_SIN_CODIGO.Id), String(TABLA_CCAA_SIN_CODIGO.Id)]);
    expect(p.territorio).toBe('Andalucía');
    expect(p.anios).toEqual([2010, 2020]);
  });
  it('España usa la tabla nacional', async () => {
    const fake = fakePoblacionFiltrada(() => servidaFixtures());
    await fetchPiramide(await connect({ url: 'u', fetcher: fake.fetcher }));
    expect(tablasPedidas(fake)).toEqual([String(TABLA_NACIONAL_SIN_CODIGO.Id), String(TABLA_NACIONAL_SIN_CODIGO.Id)]);
  });
});

describe('pedidoDe y hojas de estilo', () => {
  it('una ruta que no es de la pirámide no es un pedido', () => {
    expect(pedidoDe('/data/otro/x.json')).toBeUndefined();
    expect(pedidoDe(undefined)).toBeUndefined();
    expect(pedidoDe('/data/piramide/espana.json')).toEqual({ slug: 'espana', consulta: {}, predeterminada: true });
  });
  it('las hojas llevan sus reglas', () => {
    expect(PIRAMIDE_STYLE).toContain('.pir-detalle{min-height:7rem;margin-bottom:var(--space-2)');
    expect(PIRAMIDE_STYLE).toContain('.pir-select:focus-visible{outline:3px solid var(--color-focus-chart)');
    expect(AREAS_STYLE).toContain('.oc-territorio{display:flex;flex-wrap:wrap;align-items:center');
    expect(AREAS_STYLE).toContain('.oc-select:focus-visible{outline:var(--border-width) solid var(--color-text)');
  });
});
