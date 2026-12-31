/**
 * Medición del LCP dentro de la entrega: `npm run build` la ejecuta al final. Solo mide en el workflow de
 * entrega de GitHub Actions (`pages`), cuyo paso de construcción va sin continue-on-error y antes del despliegue:
 * si el presupuesto se supera, la construcción sale con 1 y la entrega no sigue. Fuera de él no hace nada.
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { LcpOutput } from './lcp-budget.js';

export const LHCI_PACKAGE = '@lhci/cli@0.17.0';
export const DELIVERY_WORKFLOW = 'pages';

type Env = Readonly<Record<string, string | undefined>>;

const DELIVERY_FILE = `/.github/workflows/${DELIVERY_WORKFLOW}.yml@`;

/** ¿Es el workflow de entrega? Por su `name:` o por su fichero (GITHUB_WORKFLOW_REF), por si cambia el nombre. */
export const isDeliveryWorkflow = (env: Env): boolean =>
  env['GITHUB_WORKFLOW'] === DELIVERY_WORKFLOW || env['GITHUB_WORKFLOW_REF']?.includes(DELIVERY_FILE) === true;

/** Mide solo en GitHub Actions, en el workflow de entrega, o si se pide con LCP_CHECK=1. */
export const shouldMeasure = (env: Env): boolean =>
  env['LCP_CHECK'] === '1' || (env['GITHUB_ACTIONS'] === 'true' && isDeliveryWorkflow(env));

/** Argumentos de `npx` para Lighthouse CI en perfil móvil sobre la portada de la web construida. */
export const lhciArgs = (distDir: string): string[] => [
  '--yes',
  LHCI_PACKAGE,
  'collect',
  `--staticDistDir=${distDir}`,
  '--url=/',
  '--numberOfRuns=3',
  '--settings.formFactor=mobile',
  '--settings.screenEmulation.mobile=true',
  '--settings.chromeFlags=--headless=new --no-sandbox',
];

export type Runner = (cmd: string, args: readonly string[], cwd: string) => number;

export interface LcpCiDeps {
  readonly env: Env;
  readonly distDir: string;
  readonly run: Runner;
  readonly out: LcpOutput;
  /** Presupuesto (runLcpCheck de lcp-budget): se inyecta para que Node cargue este módulo sin compilar. */
  readonly check: (path: string, out: LcpOutput) => number;
  readonly workDir?: () => string;
}

const freshDir = (): string => mkdtempSync(join(tmpdir(), 'lcp-ci-'));

/** Mide con Lighthouse y aplica el presupuesto; devuelve el código de salida del paso. */
export const runLcpCi = (deps: LcpCiDeps): number => {
  if (!shouldMeasure(deps.env)) {
    deps.out.log('Medición de LCP: se hace en el workflow de entrega (pages).');
    return 0;
  }
  const cwd = (deps.workDir ?? freshDir)();
  deps.out.log('Midiendo el LCP de la portada con Lighthouse (perfil móvil)…');
  const code = deps.run('npx', lhciArgs(resolve(deps.distDir)), cwd);
  if (code !== 0) {
    deps.out.error(`::error::Lighthouse no pudo medir el LCP de la portada (código ${String(code)})`);
    return 1;
  }
  return deps.check(join(cwd, '.lighthouseci'), deps.out);
};
