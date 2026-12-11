// Configuración de ESLint del harness (propiedad del QE). F1 la copia junto a las herramientas aisladas
// y la usa con --config; la configuración de ESLint del producto NO se usa (no puede relajar las reglas).
//   QA_ESLINT_MODE=lint     -> recommended-type-checked + sonarjs + límites del preset (lint_errors)
//   QA_ESLINT_MODE=measure  -> solo mide complejidad ciclomática y cognitiva de TODAS las funciones
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import sonarjs from 'eslint-plugin-sonarjs';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const root = process.env.QA_ROOT ?? process.cwd();
const mode = process.env.QA_ESLINT_MODE ?? 'lint';

const TS = ['**/*.ts', '**/*.tsx', '**/*.mts', '**/*.cts'];
const JS = ['**/*.js', '**/*.jsx', '**/*.mjs', '**/*.cjs'];
const ignores = [
  '**/node_modules/**', 'dist/**', 'build/**', 'coverage/**', 'reports/**', 'metrics/**', 'qa/**',
  '.stryker-tmp/**', 'playwright-report/**', 'test-results/**', '**/*.d.ts',
];
const languageOptions = {
  ecmaVersion: 'latest',
  sourceType: 'module',
  globals: { ...globals.browser, ...globals.node },
};

// Límites del preset (complejidad): cyclomatic 10, cognitive 15, function_lines 50, params 5, nesting 3.
const presetLimits = {
  complexity: ['error', 10],
  'sonarjs/cognitive-complexity': ['error', 15],
  'max-lines-per-function': ['error', { max: 50 }],
  'max-params': ['error', 5],
  'max-depth': ['error', 3],
};

const lint = defineConfig(
  { basePath: root, ignores },
  {
    basePath: root,
    files: [...TS, ...JS],
    extends: [js.configs.recommended, sonarjs.configs.recommended],
    languageOptions,
    rules: presetLimits,
  },
  {
    basePath: root,
    files: TS,
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      ...languageOptions,
      parserOptions: {
        projectService: { allowDefaultProject: ['*.js', '*.mjs', '*.cjs', '*.ts', '*.mts', '*.cts'] },
        tsconfigRootDir: root,
      },
    },
  },
  {
    basePath: root,
    files: JS,
    extends: [tseslint.configs.disableTypeChecked],
  },
);

const measure = defineConfig(
  { basePath: root, ignores },
  {
    basePath: root,
    files: [...TS, ...JS],
    plugins: { sonarjs },
    languageOptions: { ...languageOptions, parser: tseslint.parser },
    rules: {
      // Umbral 0: se informa de cada función con su valor y se toma el máximo.
      complexity: ['warn', 0],
      'sonarjs/cognitive-complexity': ['warn', 0],
    },
  },
);

export default mode === 'measure' ? measure : lint;
