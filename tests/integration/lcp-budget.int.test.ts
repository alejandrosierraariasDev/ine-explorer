import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

let root = '';
const report = (ms: number): string => {
  const p = join(root, `${ms}.json`);
  writeFileSync(p, JSON.stringify({ audits: { 'largest-contentful-paint': { numericValue: ms } } }));
  return p;
};
const run = (args: string[], env: Record<string, string> = {}): { code: number | null; out: string } => {
  const r = spawnSync(process.execPath, ['scripts/lcp-budget.mjs', ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
};

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'lcp-int-'));
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('script del presupuesto de LCP (check:lcp)', () => {
  it('2,1 s pasa y muestra la cifra', () => {
    const r = run([report(2100)]);
    expect(r.code).toBe(0);
    expect(r.out).toContain('2,1 s');
  });
  it('3,1 s falla por 0,6 s, leyendo LIGHTHOUSE_REPORT', () => {
    const r = run([], { LIGHTHOUSE_REPORT: report(3100) });
    expect(r.code).toBe(1);
    expect(r.out).toContain('3,1 s');
    expect(r.out).toContain('Se superó el presupuesto de LCP de 2,5 s por 0,6 s');
  });
  it('2,5 s exactos pasan sin mensaje', () => {
    const r = run([report(2500)]);
    expect(r.code).toBe(0);
    expect(r.out).not.toContain('Se superó');
  });
});
