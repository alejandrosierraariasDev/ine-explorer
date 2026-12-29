import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function texto(ruta: string): string {
  return readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');
}

function json(ruta: string): Record<string, unknown> {
  return JSON.parse(texto(ruta)) as Record<string, unknown>;
}

const scripts = json('package.json')['scripts'] as Record<string, string>;
const PASO = 'node scripts/peso-carga.mjs dist';

describe('paso de peso en la integración continua', () => {
  it('la construcción de la CI (qa/publish.json) ejecuta npm run build', () => {
    expect(String(json('qa/publish.json')['build'])).toMatch(/\bnpm run build\b/);
  });

  it('npm run build construye dist y, como paso propio (postbuild), mide su peso: si falla, falla la construcción', () => {
    const pasos = scripts['build']?.split('&&').map((p) => p.trim());
    expect(pasos?.[0]).toBe('tsc -p tsconfig.build.json');
    expect(pasos).not.toContain(PASO);
    expect(scripts['postbuild']).toBe(PASO);
  });

  it('el paso también se puede ejecutar aparte con npm run peso', () => {
    expect(scripts['peso']).toBe(PASO);
  });

  it('la imagen de la app se construye sin que el presupuesto la bloquee, pero muestra el peso', () => {
    const run = texto('Dockerfile').split('\n').find((l) => l.startsWith('RUN npm run build'));
    expect(run).toBe('RUN npm run build --ignore-scripts && { npm run peso || echo "Aviso: el presupuesto de peso falla (la CI lo rechaza)"; } && npm prune --omit=dev');
  });
});
