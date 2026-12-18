import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FONTS } from './fonts.js';

const file = (name: string): Buffer => readFileSync(new URL(`../public/fonts/${name}`, import.meta.url));

describe('fuentes autoalojadas', () => {
  it('publica en /fonts/ los dos ficheros que nombra la hoja de estilos, y ninguno más', () => {
    expect([...FONTS.keys()]).toEqual(['/fonts/fraunces.woff2', '/fonts/geist.woff2']);
  });
  it('cada una lleva los bytes de su fichero de public/fonts, que es un WOFF2', () => {
    for (const name of ['fraunces.woff2', 'geist.woff2']) {
      const body = FONTS.get(`/fonts/${name}`);
      expect(body?.equals(file(name))).toBe(true);
      expect(body?.subarray(0, 4).toString('latin1')).toBe('wOF2');
      expect(body?.length).toBeGreaterThan(20_000);
    }
    expect(FONTS.get('/fonts/fraunces.woff2')?.equals(file('geist.woff2'))).toBe(false);
  });
});
