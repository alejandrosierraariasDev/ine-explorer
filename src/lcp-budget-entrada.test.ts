import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { lcpInputPath, readLcpMs, runLcpCheck } from './lcp-budget.js';

let root = '';
const lhr = (ms: number): string => JSON.stringify({ audits: { 'largest-contentful-paint': { numericValue: ms } } });
const file = (name: string, ms: number): string => {
  const p = join(root, name);
  writeFileSync(p, lhr(ms));
  return p;
};
const capture = (): { lines: string[]; errors: string[]; out: { log(l: string): void; error(l: string): void } } => {
  const lines: string[] = [];
  const errors: string[] = [];
  return { lines, errors, out: { log: (l) => lines.push(l), error: (l) => errors.push(l) } };
};

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'lcp-'));
  const dir = join(root, 'lhci');
  mkdirSync(dir);
  writeFileSync(join(dir, 'lhr-run1.json'), lhr(1000));
  writeFileSync(join(dir, 'lhr-run2.json'), lhr(2000));
  writeFileSync(join(dir, 'lhr-run3.json'), lhr(3000));
  writeFileSync(join(dir, 'xlhr-run4.json'), lhr(9000));
  writeFileSync(join(dir, 'lhr-run5.json.bak'), lhr(9000));
  writeFileSync(join(dir, 'manifest.json'), '[]');
  mkdirSync(join(root, 'vacia'));
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('entrada del presupuesto de LCP', () => {
  it('lee un informe suelto', () => {
    expect(readLcpMs(file('r.json', 2100))).toBe(2100);
  });
  it('en una carpeta usa la mediana solo de lhr-*.json', () => {
    expect(readLcpMs(join(root, 'lhci'))).toBe(2000);
  });
  it('elige la ruta: argumento, LIGHTHOUSE_REPORT y .lighthouseci', () => {
    expect(lcpInputPath(['node', 's', 'a.json'], { LIGHTHOUSE_REPORT: 'b.json' })).toBe('a.json');
    expect(lcpInputPath(['node', 's'], { LIGHTHOUSE_REPORT: 'b.json' })).toBe('b.json');
    expect(lcpInputPath(['node', 's'], {})).toBe('.lighthouseci');
  });
});

describe('ejecución del presupuesto de LCP', () => {
  it('2,1 s: muestra la cifra y sale con 0', () => {
    const c = capture();
    expect(runLcpCheck(file('a.json', 2100), c.out)).toBe(0);
    expect(c.lines).toEqual(['LCP de la portada (Lighthouse, móvil): 2,1 s']);
    expect(c.errors).toEqual([]);
  });
  it('3,1 s: muestra la cifra antes del mensaje y sale con 1', () => {
    const c = capture();
    expect(runLcpCheck(file('b.json', 3100), c.out)).toBe(1);
    expect(c.lines).toEqual([
      'LCP de la portada (Lighthouse, móvil): 3,1 s',
      'Se superó el presupuesto de LCP de 2,5 s por 0,6 s',
    ]);
    expect(c.errors).toEqual(['::error::Se superó el presupuesto de LCP de 2,5 s por 0,6 s']);
  });
  it('2,5 s exactos no fallan', () => {
    const c = capture();
    expect(runLcpCheck(file('c.json', 2500), c.out)).toBe(0);
    expect(c.lines).toEqual(['LCP de la portada (Lighthouse, móvil): 2,5 s']);
  });
  it('sin mediciones falla con el motivo', () => {
    const c = capture();
    expect(runLcpCheck(join(root, 'vacia'), c.out)).toBe(1);
    expect(c.lines).toEqual([]);
    expect(c.errors).toEqual(['::error::No hay ninguna medición de LCP']);
  });
});
