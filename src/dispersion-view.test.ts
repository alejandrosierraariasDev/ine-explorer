import { describe, expect, it } from 'vitest';
import { cruceOf, type CruceSource } from './cruce.js';
import { CRUCE_SOURCE } from './cruce-snapshot.js';
import {
  c1, cargarCruce, cruceDatos, cruceUrl, DISPERSION_FUNCTIONS, DISPERSION_SCRIPT, dec1, dispersion, euros, isTerritorio, LOADER_CRUCE, marcasLineales, montarDispersion, pasoLineal, type CruceDatos,
} from './dispersion-view.js';

const T = (codigo: string, nombre: string, valor_a: number, valor_b: number) => ({ codigo, nombre, valor_a, valor_b });
const DATOS: CruceDatos = { periodo: '2022', territorios: [T('a', 'Alfa', 10000, 5), T('b', 'Beta', 20000, 25)] };

/** Fuente de prueba (SUP-1): renta en 2022 y 2023, paro solo hasta 2022. */
const SRC: CruceSource = {
  fecha_descarga: '2026-01-01',
  indicadores: {
    'renta-neta-media-persona': { nombre: 'Renta', unidad: '€', fuente: 'F', territorios: { x: { nombre: 'X', datos: { '2022': 10000, '2023': 11000 } } } },
    'tasa-paro': { nombre: 'Paro', unidad: '%', fuente: 'G', territorios: { x: { nombre: 'X', datos: { '2022': 12 } } } },
  },
};
const viaCruce = (source: CruceSource) => (url: string): Promise<unknown> => {
  const r = cruceOf(source, url.split('?')[1]);
  return r.ok ? Promise.resolve(r.value) : Promise.reject(new Error(`HTTP ${r.status}`));
};

describe('datos de «cruce»', () => {
  it('pide renta y paro del año', () => {
    expect(cruceUrl(2022)).toBe('cruce?indicador_a=renta-neta-media-persona&indicador_b=tasa-paro&periodo=2022');
  });
  it('isTerritorio exige nombre y dos números', () => {
    expect(isTerritorio(T('a', 'A', 1, 2))).toBe(true);
    for (const x of [null, 3, {}, { ...T('a', 'A', 1, 2), valor_b: '2' }, { ...T('a', 'A', 1, 2), valor_a: NaN }, { ...T('a', 'A', 1, 2), nombre: 1 }, { ...T('a', 'A', 1, 2), codigo: 1 }]) expect(isTerritorio(x)).toBe(false);
  });
  it('cruceDatos deja cada territorio una vez y rechaza lo inválido', () => {
    const d = cruceDatos({ periodo: '2022', territorios: [T('a', 'A', 1, 2), T('a', 'A', 3, 4), { x: 1 }, T('b', 'B', 5, 6)] });
    expect(d.territorios.map((t) => t.codigo)).toEqual(['a', 'b']);
    expect(d.territorios[0]).toEqual(T('a', 'A', 1, 2));
    for (const x of [null, {}, { periodo: 2022, territorios: [] }, { periodo: '2022', territorios: 'x' }, { periodo: '2022', territorios: [] }]) expect(() => cruceDatos(x)).toThrow();
  });
});

describe('último año común (AC-REL-1-3)', () => {
  it('con renta en 2022 y 2023 y paro hasta 2022 usa 2022 para ambos', async () => {
    const d = await cargarCruce(viaCruce(SRC), 2026);
    expect(d.periodo).toBe('2022');
    expect(d.territorios).toEqual([T('x', 'X', 10000, 12)]);
  });
  it('propaga un fallo que no sea «sin datos»', async () => {
    await expect(cargarCruce(() => Promise.reject(new Error('HTTP 500')), 2026)).rejects.toThrow('HTTP 500');
    await expect(cargarCruce(() => Promise.reject('x'), 2026)).rejects.toBe('x');
  });
  it('se rinde tras los intentos y pide un año menos cada vez', async () => {
    const pedidos: string[] = [];
    await expect(cargarCruce((u) => (pedidos.push(u), Promise.reject(new Error('HTTP 404'))), 2026, 3)).rejects.toThrow('No hay un año');
    expect(pedidos).toEqual([cruceUrl(2026), cruceUrl(2025), cruceUrl(2024)]);
  });
  it('con los datos publicados son 19 territorios del último año común', async () => {
    const d = await cargarCruce(viaCruce(CRUCE_SOURCE), 2030);
    expect(d.territorios).toHaveLength(19);
    expect(Number(d.periodo)).toBeGreaterThanOrEqual(2024);
  });
});

describe('escalas y cifras', () => {
  it('pasoLineal, marcasLineales, euros, c1 y dec1', () => {
    expect([pasoLineal(8), pasoLineal(1000), pasoLineal(3.2), pasoLineal(7000)]).toEqual([2, 500, 1, 2000]);
    expect(marcasLineales(9000, 17000)).toEqual([8000, 10000, 12000, 14000, 16000, 18000]);
    expect(marcasLineales(0, 25)).toEqual([0, 10, 20, 30]);
    expect(marcasLineales(5, 5).length).toBeGreaterThan(1);
    expect(euros(12345.6)).toBe('12\u00a0346 €');
    expect(euros(900)).toBe('900 €');
    expect([c1(1.04), c1(2), dec1(3.14), dec1(-0.04)]).toEqual(['1', '2', '3,1', '0,0']);
  });
});

describe('dispersion', () => {
  const svg = dispersion(DATOS, 640);
  it('dibuja un punto por territorio con su nombre y su posición', () => {
    expect(svg.match(/data-testid="relaciones-punto"/g)).toHaveLength(2);
    expect(svg).toContain('aria-label="Alfa"');
    expect(svg).toContain('data-renta="10000" data-paro="5"');
    const [x1, x2] = [...svg.matchAll(/class="punto punto-disp" cx="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(x2).toBeGreaterThan(x1 as number);
    const [y1, y2] = [...svg.matchAll(/ cy="([\d.]+)" r="6"/g)].map((m) => Number(m[1]));
    expect(y2).toBeLessThan(y1 as number);
  });
  it('rotula los ejes con magnitud y unidad', () => {
    expect(svg).toContain('data-testid="relaciones-eje-x" x="344" y="376" text-anchor="middle">Renta neta media por persona (€)</text>');
    expect(svg).toContain('data-testid="relaciones-eje-y"');
    expect(svg).toContain('>Tasa de paro (%)</text>');
    expect(svg).toContain('aria-label="Renta neta media por persona y tasa de paro por comunidad autónoma, 2022"');
  });
  it('sin ancho usa 640 y limita el alto', () => {
    expect(dispersion(DATOS, 0)).toContain('viewBox="0 0 640 384"');
    expect(dispersion(DATOS, 100)).toContain('viewBox="0 0 100 280"');
    expect(dispersion(DATOS, 2000)).toContain('viewBox="0 0 2000 440"');
  });
});

describe('montaje y script', () => {
  const nodo = () => ({ innerHTML: '', textContent: '' as string | null, clientWidth: 500 });
  const doc = (caja: ReturnType<typeof nodo> | null, aviso: ReturnType<typeof nodo> | null) => ({ getElementById: (id: string) => (id === 'rel-dispersion' ? caja : id === 'rel-dispersion-aviso' ? aviso : null) });
  it('dibuja con la respuesta, redibuja al cambiar el ancho y avisa del año', async () => {
    const [caja, aviso, oyentes] = [nodo(), nodo(), new Map<string, () => void>()];
    await montarDispersion(doc(caja, aviso), () => Promise.resolve({ periodo: '2022', territorios: DATOS.territorios }), { addEventListener: (t, f) => oyentes.set(t, f) }, 2022);
    expect(caja.innerHTML).toContain('<svg');
    expect(aviso.textContent).toBe('2 territorios, año 2022');
    caja.innerHTML = '';
    oyentes.get('resize')?.();
    expect(caja.innerHTML).toContain('<svg');
  });
  it('sin aviso en la página también dibuja; sin caja no hace nada', async () => {
    const caja = nodo();
    await montarDispersion(doc(caja, null), () => Promise.resolve(DATOS), { addEventListener: () => undefined }, 2022);
    expect(caja.innerHTML).toContain('<svg');
    await expect(montarDispersion(doc(null, null), () => Promise.reject(new Error('x')), { addEventListener: () => undefined })).resolves.toBeUndefined();
  });
  it('si «cruce» falla lo dice y no dibuja', async () => {
    const [caja, aviso] = [nodo(), nodo()];
    caja.innerHTML = 'viejo';
    await montarDispersion(doc(caja, aviso), () => Promise.reject(new Error('HTTP 500')), { addEventListener: () => undefined }, 2022);
    expect(caja.innerHTML).toBe('');
    expect(aviso.textContent).toContain('No se han podido cargar');
    await montarDispersion(doc(caja, null), () => Promise.reject(new Error('HTTP 500')), { addEventListener: () => undefined }, 2022);
    expect(caja.innerHTML).toBe('');
  });
  it('el script lleva cada función y su arranque', () => {
    expect(DISPERSION_FUNCTIONS).toHaveLength(12);
    for (const f of DISPERSION_FUNCTIONS) expect(DISPERSION_SCRIPT).toContain(String(f));
    expect(DISPERSION_SCRIPT.startsWith('(function(){\n')).toBe(true);
    expect(DISPERSION_SCRIPT.endsWith(`montarDispersion(document,${LOADER_CRUCE},window);})();\n`)).toBe(true);
    expect(LOADER_CRUCE).not.toContain('ipcEstado');
  });
});
