import { describe, expect, it } from 'vitest';
import { CRUCE_EXAMPLE_URL, CRUCE_FIELDS, cruceExampleOf, cruceOf, cruceSchema, parDePath, parPath, parRespuesta, type CruceSource } from './cruce.js';
import { CRUCE_EJEMPLO, CRUCE_SOURCE } from './cruce-snapshot.js';

const SRC: CruceSource = {
  fecha_descarga: '2026-01-01',
  indicadores: {
    a: { nombre: 'A', unidad: 'u', fuente: 'F', territorios: { x: { nombre: 'X', datos: { '2025': 1 } }, y: { nombre: 'Y', datos: { '2025': 2 } } } },
    b: { nombre: 'B', unidad: 'v', fuente: 'G', territorios: { x: { nombre: 'X', datos: { '2025': 10, '2024': 5 } } } },
  },
};

describe('cruceOf', () => {
  it('devuelve ambos valores por territorio con el mismo periodo', () => {
    const r = cruceOf(SRC, 'indicador_a=a&indicador_b=b&periodo=2025');
    expect(r).toEqual({
      ok: true,
      value: {
        periodo: '2025',
        indicador_a: { id: 'a', nombre: 'A', unidad: 'u' },
        indicador_b: { id: 'b', nombre: 'B', unidad: 'v' },
        fuente: 'F; G',
        fecha_descarga: '2026-01-01',
        total_territorios: 1,
        territorios: [{ codigo: 'x', nombre: 'X', valor_a: 1, valor_b: 10 }],
      },
    });
  });
  it('une una fuente común una sola vez', () => {
    const same = { ...SRC, indicadores: { ...SRC.indicadores, b: { ...SRC.indicadores['b']!, fuente: 'F' } } };
    const r = cruceOf(same, 'indicador_a=a&indicador_b=b&periodo=2025');
    expect(r.ok && r.value.fuente).toBe('F');
  });
  it('rechaza parámetros que faltan', () => {
    for (const q of [undefined, 'indicador_b=b&periodo=2025', 'indicador_a=a&periodo=2025', 'indicador_a=a&indicador_b=b']) expect(cruceOf(SRC, q)).toEqual({ ok: false, status: 400, error: 'Faltan parámetros: indicador_a, indicador_b y periodo' });
  });
  it('rechaza indicadores desconocidos, también los heredados', () => {
    expect(cruceOf(SRC, 'indicador_a=zz&indicador_b=b&periodo=2025')).toEqual({ ok: false, status: 400, error: 'Indicador desconocido' });
    expect(cruceOf(SRC, 'indicador_a=a&indicador_b=zz&periodo=2025')).toEqual({ ok: false, status: 400, error: 'Indicador desconocido' });
    expect(cruceOf(SRC, 'indicador_a=toString&indicador_b=b&periodo=2025')).toEqual({ ok: false, status: 400, error: 'Indicador desconocido' });
  });
  it('404 si no hay datos de ese periodo en ambos', () => {
    expect(cruceOf(SRC, 'indicador_a=a&indicador_b=b&periodo=2024')).toEqual({ ok: false, status: 404, error: 'Sin datos de ese periodo' });
    expect(cruceOf(SRC, 'indicador_a=a&indicador_b=b&periodo=toString')).toEqual({ ok: false, status: 404, error: 'Sin datos de ese periodo' });
    expect(cruceOf(SRC, 'indicador_a=b&indicador_b=a&periodo=2024')).toEqual({ ok: false, status: 404, error: 'Sin datos de ese periodo' });
  });
});

describe('ejemplo y esquema', () => {
  it('el ejemplo sale de los datos publicados', () => {
    expect(CRUCE_EXAMPLE_URL).toBe('/cruce?indicador_a=ipc-indice&indicador_b=coste-salarial&periodo=2025');
    expect(CRUCE_EJEMPLO.periodo).toBe('2025');
    expect(CRUCE_EJEMPLO.territorios[0]).toEqual({ codigo: 'espana', nombre: 'España', valor_a: CRUCE_SOURCE.indicadores['ipc-indice']!.territorios['espana']!.datos['2025'], valor_b: 2376.55 });
  });
  it('cruceExampleOf da el ejemplo con los datos publicados y lanza sin ellos', () => {
    expect(cruceExampleOf(CRUCE_SOURCE)).toEqual(CRUCE_EJEMPLO);
    expect(() => cruceExampleOf({ fecha_descarga: '2026-01-01', indicadores: {} })).toThrow('Indicador desconocido');
  });
  it('el esquema exige todos los campos con su tipo', () => {
    const s = cruceSchema() as { required: string[]; properties: Record<string, { type: string; required?: string[]; items?: { required: string[]; properties: Record<string, { type: string }> } }> };
    expect(s.required).toEqual(['periodo', 'indicador_a', 'indicador_b', 'fuente', 'fecha_descarga', 'total_territorios', 'territorios']);
    expect(s.properties['indicador_a']).toMatchObject({ type: 'object', required: ['id', 'nombre', 'unidad'] });
    expect(s.properties['territorios']?.items?.required).toEqual(['codigo', 'nombre', 'valor_a', 'valor_b']);
    expect(s.properties['territorios']?.items?.properties['valor_a']).toEqual({ type: 'number' });
    expect(s.properties['total_territorios']).toEqual({ type: 'number' });
    expect(CRUCE_FIELDS).toHaveLength(17);
  });
});

describe('ficheros propios de un par (líneas en el tiempo)', () => {
  const fuente = JSON.parse(JSON.stringify({
    fecha_descarga: '2026-12-01',
    indicadores: {
      a: { nombre: 'A', unidad: 'u', fuente: 'f', territorios: { espana: { nombre: 'España', datos: { '2023': 1, '2024': 2, '2025': 3 } } } },
      b: { nombre: 'B', unidad: 'u', fuente: 'f', territorios: { espana: { nombre: 'España', datos: { '2024': 5, '2025': 7 } } } },
    },
  })) as CruceSource;
  it('reconoce la ruta del par y su fichero', () => {
    expect(parDePath('/data/cruce/a/b/periodos.json')).toEqual({ a: 'a', b: 'b', fichero: 'periodos' });
    expect(parDePath('/data/cruce/a-1/b-2/2024.json')).toEqual({ a: 'a-1', b: 'b-2', fichero: '2024' });
    expect(parDePath('/data/cruce/a/b/x.json')).toBeUndefined();
    expect(parDePath('/data/cruce/a/2024.json')).toBeUndefined();
    expect(parPath('a', 'b', '2024')).toBe('/data/cruce/a/b/2024.json');
  });
  it('sirve los periodos en común y la respuesta de cada año', () => {
    expect(parRespuesta(fuente, { a: 'a', b: 'b', fichero: 'periodos' })).toMatchObject({ ok: true, value: { periodos: ['2024', '2025'] } });
    const r = parRespuesta(fuente, { a: 'a', b: 'b', fichero: '2025' });
    expect(r.ok && 'territorios' in r.value ? r.value.territorios : []).toEqual([{ codigo: 'espana', nombre: 'España', valor_a: 3, valor_b: 7 }]);
    expect(parRespuesta(fuente, { a: 'a', b: 'b', fichero: '2019' })).toMatchObject({ ok: false, status: 404 });
    expect(parRespuesta(fuente, { a: 'a', b: 'zz', fichero: 'periodos' })).toMatchObject({ ok: false, status: 404 });
  });
});
