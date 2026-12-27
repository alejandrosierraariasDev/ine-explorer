import { describe, expect, it } from 'vitest';
import { fakeRes } from '../tests/fake-res.js';
import { fakeMcp } from '../tests/fake.js';
import { ccaaFixtures } from '../tests/fake-poblacion.js';
import { PIRAMIDE_STYLE } from './piramide-page.js';
import { chooseCcaa, esCcaaSexoEdad, pickTableCcaa, type TablaPoblacion } from './piramide-data.js';
import { anioDe, cacheDe, createPiramideTerritorios, pedidoDe, servePiramidePedido } from './piramide-route.js';
import { aniosDe, aniosPedidos, celdasDe } from './piramide.js';

const tabla = (Nombre: string, extra: Partial<TablaPoblacion> = {}): TablaPoblacion => ({ Id: 1, Nombre, FK_Periodicidad: 3, ...extra });
const CCAA = 'Población por sexo y grupo quinquenal de edad. Comunidades autónomas';

describe('tabla de comunidades autónomas', () => {
  it('es la que habla de sexo y edad y de comunidades, sin provincias ni otras dimensiones', () => {
    expect(esCcaaSexoEdad(tabla(CCAA))).toBe(true);
    expect(esCcaaSexoEdad(tabla('Población por sexo y edad. Comunidades y ciudades autónomas'))).toBe(true);
    expect(esCcaaSexoEdad(tabla('Población por sexo y edad. Total nacional'))).toBe(false);
    expect(esCcaaSexoEdad(tabla('Población por comunidades autónomas y sexo'))).toBe(false);
    expect(esCcaaSexoEdad(tabla('Población por sexo y edad. Provincias y comunidades autónomas'))).toBe(false);
    expect(esCcaaSexoEdad(tabla('Población por sexo y edad. Comunidades autónomas y nacionalidad'))).toBe(false);
    expect(esCcaaSexoEdad(tabla('Población por sexo y edad. Comunidades autónomas y país de nacimiento'))).toBe(false);
  });
  it('entre varias, la quinquenal y, a igualdad, la de serie más larga', () => {
    const simple = tabla('Población por sexo y edad. Comunidades autónomas', { Id: 2, Anyo_Periodo_ini: '1971' });
    const q2 = tabla(CCAA, { Id: 3, Anyo_Periodo_ini: '2010' });
    const q1 = tabla(CCAA, { Id: 4, Anyo_Periodo_ini: '2002' });
    expect(pickTableCcaa([simple, q2, q1])?.Id).toBe(4);
    expect(pickTableCcaa([q2, simple])?.Id).toBe(3);
    expect(pickTableCcaa([simple])?.Id).toBe(2);
    expect(pickTableCcaa([tabla('Otra')])).toBeUndefined();
    expect(pickTableCcaa([tabla(CCAA), tabla(CCAA, { Id: 5, Anyo_Periodo_ini: '2001' })])?.Id).toBe(5);
  });
  it('en el grupo de comunidades elige la pedida y en los demás lo de siempre; si no está, lanza', () => {
    const valores = [
      { Id: 1, FK_Variable: 3, Nombre: 'Total Nacional' },
      { Id: 2, FK_Variable: 3, Nombre: '12 Galicia' },
    ];
    expect(chooseCcaa(/^galicia$/)('Comunidades y Ciudades Autónomas', valores)).toEqual([valores[1]]);
    expect(chooseCcaa(/^galicia$/)('Sexo', [{ Id: 9, FK_Variable: 1, Nombre: 'Hombres' }, { Id: 8, FK_Variable: 1, Nombre: 'Ambos sexos' }])).toEqual([{ Id: 9, FK_Variable: 1, Nombre: 'Hombres' }]);
    expect(() => chooseCcaa(/^madrid$/)('Comunidad autónoma', valores)).toThrow('comunidad pedida');
  });
});

describe('años pedidos', () => {
  it('deben ser distintos y estar en los datos', () => {
    expect(aniosPedidos([2010, 2020], [2000, 2010, 2020])).toEqual([2010, 2020]);
    expect(() => aniosPedidos([2010, 2010], [2010])).toThrow('distintos');
    expect(() => aniosPedidos([2010, 2021], [2010, 2020])).toThrow('año pedido');
    expect(() => aniosPedidos([1999, 2010], [2010, 2020])).toThrow('año pedido');
  });
  it('los años con datos van de menor a mayor', () => {
    const c = celdasDe([{ Nombre: '0 años. Hombres', Data: [{ Anyo: 2020, Valor: 1, Fecha: 'a' }, { Anyo: 2000, Valor: 1, Fecha: 'b' }] }]);
    expect(aniosDe(c)).toEqual([2000, 2020]);
  });
});

describe('dirección de la consulta', () => {
  it('un año son cuatro cifras', () => {
    expect(anioDe('2010')).toBe(2010);
    expect(anioDe(null)).toBeUndefined();
    expect(anioDe('201')).toBeUndefined();
    expect(anioDe('20100')).toBeUndefined();
    expect(anioDe('x2010')).toBeUndefined();
    expect(anioDe('2010x')).toBeUndefined();
  });
  it('España sin años es la consulta de siempre; con años, o una comunidad, es a medida', () => {
    expect(pedidoDe('/data/piramide/espana.json')).toEqual({ slug: 'espana', consulta: {}, predeterminada: true });
    expect(pedidoDe('/data/piramide/espana.json?x=1')?.predeterminada).toBe(true);
    expect(pedidoDe('/data/piramide/espana.json?anio1=2010&anio2=2020')).toEqual({ slug: 'espana', consulta: { anios: [2010, 2020] }, predeterminada: false });
    const g = pedidoDe('/data/piramide/galicia.json?anio1=2010&anio2=2020');
    expect(g?.consulta.anios).toEqual([2010, 2020]);
    expect(g?.consulta.comunidad?.nombre).toBe('Galicia');
    expect(g?.predeterminada).toBe(false);
    expect(pedidoDe('/data/piramide/galicia.json')?.consulta.anios).toBeUndefined();
    expect(pedidoDe('/data/piramide/galicia.json')?.predeterminada).toBe(false);
  });
  it('no atiende rutas ajenas, territorios desconocidos ni años a medias', () => {
    expect(pedidoDe('/data/otra/espana.json')).toBeUndefined();
    expect(pedidoDe('/data/piramide/espana.json/x')).toBeUndefined();
    expect(pedidoDe('x/data/piramide/espana.json')).toBeUndefined();
    expect(pedidoDe('/data/piramide/espana.jsonx')).toBeUndefined();
    expect(pedidoDe('/data/piramide/atlantida.json')).toBeUndefined();
    expect(pedidoDe('/data/piramide/galicia.json?anio1=2010')).toBeUndefined();
    expect(pedidoDe('/data/piramide/galicia.json?anio2=2010')).toBeUndefined();
    expect(pedidoDe(undefined)).toBeUndefined();
  });
});

describe('caché de cada consulta', () => {
  it('cada consulta tiene su caché y se reutiliza', () => {
    const t = createPiramideTerritorios(5);
    const a = cacheDe(t, 'galicia|');
    expect(cacheDe(t, 'galicia|')).toBe(a);
    expect(cacheDe(t, 'galicia|2010-2020')).not.toBe(a);
    expect(t.ttlMs).toBe(5);
  });
  it('sirve cada pedido con su caché: una segunda petición igual no vuelve al INE', async () => {
    const fake = fakeMcp(ccaaFixtures);
    const t = createPiramideTerritorios();
    const pedido = pedidoDe('/data/piramide/galicia.json?anio1=2010&anio2=2020');
    if (pedido === undefined) throw new Error('sin pedido');
    const a = fakeRes();
    await servePiramidePedido({ url: 'u', fetcher: fake.fetcher }, t, pedido, a.res, 1000);
    const llamadas = fake.calls.length;
    const b = fakeRes();
    await servePiramidePedido({ url: 'u', fetcher: fake.fetcher }, t, pedido, b.res, 1000);
    expect(a.out.status).toBe(200);
    expect(b.out.status).toBe(200);
    expect(fake.calls).toHaveLength(llamadas);
    expect(t.caches.has('galicia|2010-2020')).toBe(true);
  });
});

describe('hoja: selectores y animación', () => {
  it('la animación dura 300 ms, solo sin preferencia de reducir movimiento', () => {
    expect(PIRAMIDE_STYLE).toContain('--pir-anim:300ms}');
    expect(PIRAMIDE_STYLE).toContain('@media (prefers-reduced-motion:no-preference){.pir-barra,.pir-contorno{transition:width var(--pir-anim) ease-out}}');
  });
  it('los selectores: una columna en móvil y tres desde 640 px, con foco visible', () => {
    expect(PIRAMIDE_STYLE).toContain('.pir-controles{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space-3);margin-bottom:var(--space-4)}');
    expect(PIRAMIDE_STYLE).toContain('.pir-campo{display:grid;gap:var(--space-1);min-width:0;font-weight:700;color:var(--color-text)}');
    expect(PIRAMIDE_STYLE).toContain('.pir-select{min-width:0;max-width:100%;min-height:2.75rem;padding:var(--space-1) var(--space-2);font:inherit;font-weight:400;color:var(--color-text);background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md)}');
    expect(PIRAMIDE_STYLE).toContain('.pir-select:focus-visible{outline:3px solid var(--color-focus-chart);outline-offset:2px}');
    expect(PIRAMIDE_STYLE).toContain('@media (min-width:640px){.pir-controles{grid-template-columns:repeat(3,minmax(0,1fr))}}');
  });
});
