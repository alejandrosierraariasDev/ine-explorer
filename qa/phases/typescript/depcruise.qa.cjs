// Reglas de arquitectura del harness (dependency-cruiser). Propiedad del QE.
// Si el producto declara además sus propias reglas (.dependency-cruiser.*), se suman (extends):
// las del harness no se pueden quitar desde el producto.
const fs = require('node:fs');
const path = require('node:path');

const root = process.env.QA_ROOT || process.cwd();
const TESTS = '(^|/)(__tests__|__mocks__|tests?|e2e)/|[.](test|spec)[.][cm]?[jt]sx?$';
const GENERATED = '(^|/)(generated|__generated__)/|[.]gen(erated)?[.][cm]?[jt]sx?$';

const productConfig = [
  '.dependency-cruiser.cjs', '.dependency-cruiser.js', '.dependency-cruiser.mjs', '.dependency-cruiser.json',
].map((f) => path.join(root, f)).find((f) => fs.existsSync(f));

const tsConfig = ['tsconfig.app.json', 'tsconfig.json']
  .map((f) => path.join(root, f)).find((f) => fs.existsSync(f));

/** @type {import('dependency-cruiser').IConfiguration} */
const config = {
  forbidden: [
    {
      name: 'qa-no-circular', severity: 'error',
      comment: 'Ciclos de dependencias entre módulos',
      from: {}, to: { circular: true },
    },
    {
      name: 'qa-no-orphans', severity: 'error',
      comment: 'Módulos huérfanos: ni importan ni son importados (código muerto)',
      from: {
        orphan: true,
        pathNot: [
          '(^|/)[.][^/]+[.](?:js|cjs|mjs|ts|cts|mts|json)$', '[.]d[.][cm]?ts$', '(^|/)tsconfig[^/]*[.]json$',
          '(^|/)[^/]+[.]config[.][cm]?[jt]s$', TESTS, GENERATED,
        ],
      },
      to: {},
    },
    {
      name: 'qa-not-to-unresolvable', severity: 'error',
      comment: 'Importaciones que no se pueden resolver',
      from: {}, to: { couldNotResolve: true, pathNot: '[?]' },
    },
    {
      name: 'qa-no-non-package-json', severity: 'error',
      comment: 'Dependencias npm no declaradas en package.json',
      from: {}, to: { dependencyTypes: ['npm-no-pkg', 'npm-unknown'] },
    },
    {
      name: 'qa-not-to-dev-dep', severity: 'error',
      comment: 'El código entregado no puede depender de devDependencies (licencias y SBOM de lo entregado)',
      from: { path: '^src/', pathNot: [TESTS, '[.]d[.][cm]?ts$'] },
      to: { dependencyTypes: ['npm-dev'], dependencyTypesNot: ['type-only'], pathNot: ['node_modules/@types/'] },
    },
    {
      name: 'qa-not-to-test', severity: 'error',
      comment: 'El código entregado no importa código de pruebas',
      from: { pathNot: TESTS },
      to: { path: TESTS },
    },
    {
      name: 'qa-no-deprecated-core', severity: 'error',
      comment: 'Módulos del núcleo de Node obsoletos',
      from: {}, to: { dependencyTypes: ['core'], path: '^(punycode|domain|constants|sys|_linklist|_stream_wrap)$' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(^|/)(node_modules|dist|build|coverage|reports|metrics|qa|[.]stryker-tmp)/' },
    tsPreCompilationDeps: true,
    combinedDependencies: false,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      mainFields: ['module', 'main', 'types', 'typings'],
    },
    skipAnalysisNotInRules: true,
  },
};

if (tsConfig) config.options.tsConfig = { fileName: tsConfig };
if (productConfig) config.extends = productConfig;

module.exports = config;
