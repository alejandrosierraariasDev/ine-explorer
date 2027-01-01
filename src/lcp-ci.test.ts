import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runLcpCheck } from './lcp-budget.js';
import { DELIVERY_WORKFLOW, LHCI_PACKAGE, lhciArgs, runLcpCi, shouldMeasure, type Runner } from './lcp-ci.js';

let root = '';
const PAGES = { GITHUB_ACTIONS: 'true', GITHUB_WORKFLOW: 'pages' };

const capture = (): { lines: string[]; errors: string[]; out: { log(l: string): void; error(l: string): void } } => {
  const lines: string[] = [];
  const errors: string[] = [];
  return { lines, errors, out: { log: (l) => lines.push(l), error: (l) => errors.push(l) } };
};

/** Doble de Lighthouse CI: deja un lhr-*.json con el LCP dado en .lighthouseci del directorio de trabajo. */
const fakeLhci = (ms: number, calls: { cmd: string; args: readonly string[]; cwd: string }[] = []): Runner => {
  return (cmd, args, cwd) => {
    calls.push({ cmd, args, cwd });
    const dir = join(cwd, '.lighthouseci');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'lhr-1.json'), JSON.stringify({ audits: { 'largest-contentful-paint': { numericValue: ms } } }));
    return 0;
  };
};

let n = 0;
const workDir = (): string => {
  n += 1;
  const d = join(root, `w${String(n)}`);
  mkdirSync(d);
  return d;
};

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'lcp-ci-test-'));
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('cuándo se mide el LCP', () => {
  it('mide en el workflow de entrega de GitHub Actions', () => {
    expect(DELIVERY_WORKFLOW).toBe('pages');
    expect(shouldMeasure(PAGES)).toBe(true);
  });
  it('no mide en otros workflows, fuera de Actions ni en local', () => {
    expect(shouldMeasure({ GITHUB_ACTIONS: 'true', GITHUB_WORKFLOW: 'pipeline' })).toBe(false);
    expect(shouldMeasure({ GITHUB_WORKFLOW: 'pages' })).toBe(false);
    expect(shouldMeasure({ GITHUB_ACTIONS: 'false', GITHUB_WORKFLOW: 'pages' })).toBe(false);
    expect(shouldMeasure({})).toBe(false);
    expect(shouldMeasure({ LCP_CHECK: '0' })).toBe(false);
  });
  it('reconoce el workflow de entrega por su fichero aunque cambie su nombre', () => {
    const ref = 'org/repo/.github/workflows/pages.yml@refs/heads/dev';
    expect(shouldMeasure({ GITHUB_ACTIONS: 'true', GITHUB_WORKFLOW: 'Publicar', GITHUB_WORKFLOW_REF: ref })).toBe(true);
    expect(shouldMeasure({ GITHUB_ACTIONS: 'false', GITHUB_WORKFLOW_REF: ref })).toBe(false);
    const other = 'org/repo/.github/workflows/pipeline.yml@refs/heads/dev';
    expect(shouldMeasure({ GITHUB_ACTIONS: 'true', GITHUB_WORKFLOW: 'pipeline', GITHUB_WORKFLOW_REF: other })).toBe(false);
    expect(shouldMeasure({ GITHUB_ACTIONS: 'true', GITHUB_WORKFLOW_REF: 'org/repo/.github/workflows/pages.yml' })).toBe(false);
  });
  it('se puede pedir con LCP_CHECK=1', () => {
    expect(shouldMeasure({ LCP_CHECK: '1' })).toBe(true);
  });
  it('lanza Lighthouse CI en perfil móvil sobre la portada', () => {
    expect(LHCI_PACKAGE).toBe('@lhci/cli@0.17.0');
    expect(lhciArgs('/x/dist')).toEqual([
      '--yes',
      '@lhci/cli@0.17.0',
      'collect',
      '--staticDistDir=/x/dist',
      '--url=/',
      '--numberOfRuns=3',
      '--settings.formFactor=mobile',
      '--settings.screenEmulation.mobile=true',
      '--settings.chromeFlags=--headless=new --no-sandbox',
    ]);
  });
});

describe('paso de medición en la entrega', () => {
  it('fuera de la entrega no lanza Lighthouse y no falla', () => {
    const c = capture();
    const calls: { cmd: string; args: readonly string[]; cwd: string }[] = [];
    expect(runLcpCi({ env: {}, distDir: 'dist', run: fakeLhci(9000, calls), out: c.out, check: runLcpCheck, workDir })).toBe(0);
    expect(calls).toEqual([]);
    expect(c.lines).toEqual(['Medición de LCP: se hace en el workflow de entrega (pages).']);
    expect(c.errors).toEqual([]);
  });
  it('con 2,1 s muestra la cifra y la entrega sigue', () => {
    const c = capture();
    const calls: { cmd: string; args: readonly string[]; cwd: string }[] = [];
    expect(runLcpCi({ env: PAGES, distDir: 'dist', run: fakeLhci(2100, calls), out: c.out, check: runLcpCheck, workDir })).toBe(0);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.cmd).toBe('npx');
    expect(calls[0]?.args).toEqual(lhciArgs(resolve('dist')));
    expect(c.lines).toEqual([
      'Midiendo el LCP de la portada con Lighthouse (perfil móvil)…',
      'LCP de la portada (Lighthouse, móvil): 2,1 s',
    ]);
    expect(c.errors).toEqual([]);
  });
  it('con 3,1 s muestra la cifra y falla por el presupuesto', () => {
    const c = capture();
    expect(runLcpCi({ env: PAGES, distDir: 'dist', run: fakeLhci(3100), out: c.out, check: runLcpCheck, workDir })).toBe(1);
    expect(c.lines).toContain('LCP de la portada (Lighthouse, móvil): 3,1 s');
    expect(c.errors).toEqual(['::error::Se superó el presupuesto de LCP de 2,5 s por 0,6 s']);
  });
  it('si Lighthouse no puede medir, falla sin evaluar', () => {
    const c = capture();
    let checked = false;
    const check = (): number => {
      checked = true;
      return 0;
    };
    expect(runLcpCi({ env: PAGES, distDir: 'dist', run: () => 2, out: c.out, check, workDir })).toBe(1);
    expect(checked).toBe(false);
    expect(c.errors).toEqual(['::error::Lighthouse no pudo medir el LCP de la portada (código 2)']);
  });
  it('sin directorio dado usa uno temporal nuevo', () => {
    const c = capture();
    const calls: { cmd: string; args: readonly string[]; cwd: string }[] = [];
    expect(runLcpCi({ env: PAGES, distDir: 'dist', run: fakeLhci(1800, calls), out: c.out, check: runLcpCheck })).toBe(0);
    const cwd = calls[0]?.cwd ?? '';
    expect(cwd.startsWith(join(tmpdir(), 'lcp-ci-'))).toBe(true);
    rmSync(cwd, { recursive: true, force: true });
  });
});
