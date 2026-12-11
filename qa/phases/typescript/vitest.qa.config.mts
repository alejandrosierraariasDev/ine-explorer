// Configuración de Vitest del harness (propiedad del QE). Carga la configuración del producto
// (vitest.config.* o vite.config.*) y le impone los ajustes del preset; las variables QA_VITEST_* las fija la fase.
//   QA_VITEST_SUITE    unit (F2, por defecto) | integration (F3) | contract (F3)
//   QA_VITEST_SEED     semilla: orden aleatorio (shuffle) reproducible
//   QA_VITEST_COVERAGE 1 = cobertura v8 (json-summary, lcov, cobertura) en QA_VITEST_COVERAGE_DIR
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfigFromFile, mergeConfig } from 'vite';
import { configDefaults, defineConfig } from 'vitest/config';

const here = path.dirname(fileURLToPath(import.meta.url));
// Raíz = directorio de trabajo: en Stryker es su sandbox con el código mutado, no el repositorio original.
const root = process.cwd();
const suite = process.env.QA_VITEST_SUITE ?? 'unit';
const seed = process.env.QA_VITEST_SEED;

const EXT = '?(c|m)[jt]s?(x)';
const INTEGRATION = [
  `**/*.{int,integration}.{test,spec}.${EXT}`,
  `{test,tests}/integration/**/*.{test,spec}.${EXT}`,
  `**/__integration__/**/*.{test,spec}.${EXT}`,
];
const CONTRACT = [`**/*.{pact,contract}.{test,spec}.${EXT}`, `{test,tests}/{pact,contract}/**/*.{test,spec}.${EXT}`];
const E2E = ['**/e2e/**', '**/*.e2e.*', '**/playwright/**', 'qa/**', '.stryker-tmp/**', 'reports/**'];

// Código instrumentado: src sin tests, mocks, tipos ni generados (mismo alcance que la mutación).
const COVERAGE_INCLUDE = ['src/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}'];
const COVERAGE_EXCLUDE = [
  'src/**/*.{test,spec}.*', 'src/**/__tests__/**', 'src/**/__mocks__/**', 'src/**/*.d.ts', 'src/**/*.d.mts',
  'src/**/generated/**', 'src/**/__generated__/**', 'src/**/*.gen.*', 'src/**/*.generated.*',
  'src/**/test/**', 'src/**/tests/**',
];

const PRODUCT_CONFIGS = ['vitest.config', 'vite.config'].flatMap((b) =>
  ['ts', 'mts', 'cts', 'js', 'mjs', 'cjs'].map((e) => `${b}.${e}`),
);

const asArray = <T>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

export default defineConfig(async (env) => {
  const file = PRODUCT_CONFIGS.map((f) => path.join(root, f)).find((f) => fs.existsSync(f));
  const loaded = file ? await loadConfigFromFile(env, file, root) : null;
  const base = (loaded?.config ?? {}) as Record<string, any>;
  const baseTest = (base.test ?? {}) as Record<string, any>;

  const include =
    suite === 'integration' ? INTEGRATION : suite === 'contract' ? CONTRACT : (baseTest.include ?? configDefaults.include);
  const exclude = [
    ...(baseTest.exclude ?? configDefaults.exclude),
    ...E2E,
    ...(suite === 'unit' ? [...INTEGRATION, ...CONTRACT] : []),
  ];
  const setupFiles = [...asArray<string>(baseTest.setupFiles)];
  if (suite === 'unit') setupFiles.push(path.join(here, 'vitest.qa.setup.mts')); // sin red real ni reloj real

  const timeout = suite === 'unit' ? 2000 : 30000; // timeout_unit_s 2, timeout_integration_s 30

  const merged = mergeConfig(base, {
    root,
    test: {
      testTimeout: timeout,
      hookTimeout: timeout,
      retry: 0,
      passWithNoTests: true,
      sequence: seed ? { shuffle: true, seed: Number(seed) } : { shuffle: false },
      coverage: { enabled: false },
    },
  }) as Record<string, any>;
  // Las listas se sustituyen (mergeConfig concatenaría).
  merged.test.include = include;
  merged.test.exclude = exclude;
  merged.test.setupFiles = setupFiles;
  merged.test.retry = 0;
  merged.test.testTimeout = timeout;
  // Sin proyectos/workspaces del producto: una sola ejecución con estos ajustes.
  delete merged.test.projects;
  delete merged.test.workspace;
  if (process.env.QA_VITEST_COVERAGE === '1') {
    merged.test.coverage = {
      enabled: true,
      provider: 'v8',
      include: COVERAGE_INCLUDE,
      exclude: COVERAGE_EXCLUDE,
      reporter: ['json-summary', 'json', 'lcov', 'cobertura', 'text-summary'],
      reportsDirectory: process.env.QA_VITEST_COVERAGE_DIR ?? path.join(root, 'coverage'),
      reportOnFailure: true,
    };
  }
  return merged;
});
