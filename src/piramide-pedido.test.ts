import { describe, expect, it } from 'vitest';
import { aniosDeUrl, consultaDe, pedidoDe } from './piramide-route.js';

// FACT-79: la dirección de la consulta «piramide»: territorio y años, por piezas.
const p = (q: string): URLSearchParams => new URLSearchParams(q);

describe('aniosDeUrl', () => {
  it('los dos años, ninguno o null si solo viene uno (o no son años)', () => {
    expect(aniosDeUrl(p('anio1=2010&anio2=2020'))).toEqual([2010, 2020]);
    expect(aniosDeUrl(p(''))).toBeUndefined();
    expect(aniosDeUrl(p('anio1=2010'))).toBeNull();
    expect(aniosDeUrl(p('anio2=2020'))).toBeNull();
    expect(aniosDeUrl(p('anio1=x&anio2=2020'))).toBeNull();
  });
});

describe('consultaDe', () => {
  it('España sin comunidad, una comunidad con su nombre y null si no es un territorio', () => {
    expect(consultaDe('espana')).toEqual({});
    expect(consultaDe('andalucia')?.comunidad?.nombre).toBe('Andalucía');
    expect(consultaDe('galicia')?.comunidad?.ine.test('galicia')).toBe(true);
    expect(consultaDe('atlantida')).toBeNull();
    expect(consultaDe('')).toBeNull();
  });
});

describe('pedidoDe', () => {
  it('España con años no es la predeterminada; Andalucía con años lleva los dos', () => {
    expect(pedidoDe('/data/piramide/espana.json?anio1=2008&anio2=2024')).toEqual({ slug: 'espana', consulta: { anios: [2008, 2024] }, predeterminada: false });
    const a = pedidoDe('/data/piramide/andalucia.json?anio1=2010&anio2=2020');
    expect(a?.slug).toBe('andalucia');
    expect(a?.consulta.anios).toEqual([2010, 2020]);
    expect(a?.consulta.comunidad?.nombre).toBe('Andalucía');
    expect(a?.predeterminada).toBe(false);
  });
});
