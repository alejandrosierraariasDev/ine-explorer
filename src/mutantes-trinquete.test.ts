import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { createCruceCache } from './cruce-route.js';
import { chartBaseExp } from './explorador-view.js';
import { pirBloquear, pirFuente, pirMayor, pirUrl, type PirEl } from './piramide-view.js';
import { porAnio, type Piramide } from './piramide.js';

const pir = (grupos: Piramide['grupos'], fuente_url = 'https://www.ine.es/t'): Piramide => ({
  territorio: 'España',
  unidad: 'personas',
  fuente: 'INE',
  fuente_url,
  fecha_descarga: '2026-01-02',
  anios: [2000, 2020],
  grupos,
});

describe('caché del cruce sin descarga propia', () => {
  it('no guarda ninguna descarga si no se le da', () => {
    expect('download' in createCruceCache(0).store).toBe(false);
  });
  it('guarda la descarga que se le da', () => {
    const d = (): never => {
      throw new Error('no');
    };
    expect(createCruceCache(0, undefined, d).store.download).toBe(d);
  });
});

describe('valor de r en la conclusión', () => {
  it('marca r negativa y positiva', () => {
    expect(chartBaseExp('t', 'e', '', 'x r = \u22120,52 y', '')).toContain('<span data-testid="valor-r">r = \u22120,52</span>');
    expect(chartBaseExp('t', 'e', '', 'x r = 1,00 y', '')).toContain('<span data-testid="valor-r">r = 1,00</span>');
  });
});

describe('fuente de la pirámide', () => {
  it('acepta ine.es sin barra final', () => {
    expect(pirFuente(pir([], 'https://ine.es'))).toContain('href="https://ine.es"');
  });
  it('rechaza una dirección que solo contiene ine.es más adelante', () => {
    expect(pirFuente(pir([], 'https://x.com/?u=https://ine.es/'))).toContain('href="https://www.ine.es/"');
  });
});

describe('dirección y grupo mayor de la pirámide', () => {
  it('sustituye solo el espana.json final', () => {
    expect(pirUrl('https://h/espana.json/espana.json', 'galicia', null)).toBe('https://h/espana.json/galicia.json');
  });
  it('sin grupos no hay grupo mayor', () => {
    expect(pirMayor(pir([]), 0)).toBe('');
  });
  it('con todo a cero el mayor es el primero', () => {
    const g = pir([
      { grupo: '0-4', hombres: [0, 0], mujeres: [0, 0] },
      { grupo: '5+', hombres: [0, 0], mujeres: [0, 0] },
    ]);
    expect(pirMayor(g, 0)).toBe('0-4');
  });
});

describe('bloqueo del año del otro selector', () => {
  it('deshabilita el año del otro y habilita los demás', () => {
    const doc = new JSDOM('<select id="s"><option value="2000" disabled>2000</option><option value="2010">2010</option><option value="2020">2020</option></select>').window.document;
    const sel = doc.getElementById('s') as unknown as PirEl;
    pirBloquear(sel, 2020);
    const ops = [...doc.querySelectorAll('option')].map((o) => o.hasAttribute('disabled'));
    expect(ops).toEqual([false, false, true]);
  });
});

describe('valor por año de la pirámide', () => {
  it('una observación fechada gana a otra sin fecha del mismo año', () => {
    const m = porAnio([
      { Anyo: 2020, Valor: 1 },
      { Anyo: 2020, Valor: 2, Fecha: '2020-01-01' },
    ]);
    expect(m.get(2020)).toBe(2);
  });
});
