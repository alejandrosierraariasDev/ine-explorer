import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function json(ruta: string): Record<string, unknown> {
  return JSON.parse(readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8')) as Record<string, unknown>;
}

const scripts = json('package.json')['scripts'] as Record<string, string>;

describe('paso de peso en la integración continua', () => {
  it('la construcción de la CI (qa/publish.json) ejecuta npm run build', () => {
    expect(String(json('qa/publish.json')['build'])).toMatch(/\bnpm run build\b/);
  });

  it('npm run build termina midiendo el peso de dist, de modo que un fallo de peso falla la construcción', () => {
    const pasos = scripts['build']?.split('&&').map((p) => p.trim());
    expect(pasos?.at(-1)).toBe('node scripts/peso-carga.mjs dist');
    expect(pasos?.[0]).toBe('tsc -p tsconfig.build.json');
  });

  it('el paso también se puede ejecutar aparte con npm run peso', () => {
    expect(scripts['peso']).toBe('node scripts/peso-carga.mjs dist');
  });
});
