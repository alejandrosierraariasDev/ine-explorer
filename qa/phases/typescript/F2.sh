#!/usr/bin/env bash
# F2 — Tests unitarios, cobertura y mutación (preset TypeScript).
# Herramientas: vitest (+ testing library del producto), cobertura v8 + diff-cover, Stryker.
# Ajustes del preset: orden aleatorio (shuffle), testTimeout 2000 ms, reintentos 0, 3 ejecuciones para
# detectar inestables, sin red real ni reloj real; cobertura por fichero y de código nuevo ≥ 0,9;
# Stryker con checker typescript, incremental y umbrales break 90 / low 90 / high 95.
# Métricas: unit_test_failures, flaky_tests, line_coverage_new_code, branch_coverage_new_code,
# line_coverage_global, branch_coverage_global, per_file_coverage_violations,
# mutation_score_new_code, mutation_score_global.
set -euo pipefail
# shellcheck source=lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
qa_phase_init F2
QA_CLEANUP_FILES+=("$QA_ROOT/.stryker-tmp")  # sandboxes de Stryker: nunca deben quedar en el repositorio

VITEST_CONFIG="$QA_HERE/vitest.qa.config.mts"
FLAKY_RUNS=3

# Paquetes que el harness necesita junto a vitest del producto (misma versión de cobertura que vitest).
step_prepare() {
  local vitest_v want=()
  vitest_v="$(qa_node_pkg_version vitest)"
  [[ "$(qa_node_pkg_version @vitest/coverage-v8 2>/dev/null || true)" == "$vitest_v" ]] \
    || want+=("@vitest/coverage-v8@${vitest_v}")
  local p
  for p in @stryker-mutator/core @stryker-mutator/vitest-runner @stryker-mutator/typescript-checker; do
    [[ "$(qa_node_pkg_version "$p" 2>/dev/null || true)" == "$QA_V_STRYKER" ]] || want+=("${p}@${QA_V_STRYKER}")
  done
  if ((${#want[@]})); then
    qa_log "instalando para el harness (sin tocar package.json): ${want[*]}"
    npm install --no-save --no-audit --no-fund "${want[@]}" >&2
  fi
}

run_vitest() {
  local i="$1" seed="$2" coverage="$3"
  set +e
  QA_VITEST_SUITE=unit QA_VITEST_SEED="$seed" QA_VITEST_COVERAGE="$coverage" \
    QA_VITEST_COVERAGE_DIR="$QA_REPORTS/coverage" \
    node_modules/.bin/vitest run --config "$VITEST_CONFIG" \
      --reporter=default --reporter=json --outputFile.json="$QA_REPORTS/vitest-run${i}.json"
  local rc=$?
  set -e
  qa_log "vitest ejecución ${i} (semilla ${seed}): código ${rc}"
}

step_unit() {
  local i seed runs=()
  : > "$QA_REPORTS/seeds.txt"
  for ((i = 1; i <= FLAKY_RUNS; i++)); do
    seed=$(( (RANDOM << 15 | RANDOM) + 1 ))
    echo "ejecución ${i}: semilla ${seed}" >> "$QA_REPORTS/seeds.txt"
    run_vitest "$i" "$seed" "$([[ $i -eq 1 ]] && echo 1 || echo 0)"
    runs+=("$QA_REPORTS/vitest-run${i}.json")
  done
  qa_py vitest-results --failures-metric unit_test_failures --flaky-metric flaky_tests "${runs[@]}" \
    > "$QA_TMP/unit.tsv"
  qa_metrics_from "$QA_TMP/unit.tsv"
}

step_coverage() {
  local cov="$QA_REPORTS/coverage" mb bin dc_args=()
  [[ -f "$cov/coverage-summary.json" ]] || { qa_err "vitest no ha generado cobertura"; return 1; }
  mb="$(qa_merge_base)" || mb=""
  if [[ -n "$mb" ]]; then
    bin="$(qa_py_tool diff-cover "diff-cover==${QA_V_DIFF_COVER}")"
    "$bin/diff-cover" "$cov/cobertura-coverage.xml" --compare-branch="$mb" --fail-under=0 \
      --format "json:$QA_REPORTS/diff-cover.json,markdown:$QA_REPORTS/diff-cover.md" >&2
    dc_args=(--diff-cover "$QA_REPORTS/diff-cover.json")
  else
    qa_err "sin rama base: no se puede medir la cobertura del código nuevo ni por fichero cambiado"
  fi
  # Lo ya emitido es medida completa aunque el analizador falle después (p. ej. sin rama base).
  local rc=0
  qa_py coverage --summary "$cov/coverage-summary.json" --lcov "$cov/lcov.info" --merge-base "$mb" \
    --per-file 0.9 "${dc_args[@]}" > "$QA_TMP/cov.tsv" || rc=$?
  qa_metrics_from "$QA_TMP/cov.tsv"
  return "$rc"
}

step_mutation() {
  local cfg="$QA_TMP/stryker.config.json" mb tsconfig=tsconfig.json report="$QA_REPORTS/stryker/mutation.json"
  [[ -f tsconfig.app.json ]] && tsconfig=tsconfig.app.json
  mkdir -p "$QA_REPORTS/stryker"
  python3 -I - "$cfg" "$VITEST_CONFIG" "$tsconfig" "$QA_REPORTS/stryker" \
    "${QA_STRYKER_INCREMENTAL_FILE:-$QA_REPORTS/stryker/stryker-incremental.json}" <<'PY'
import json, sys
cfg, vitest_cfg, tsconfig, out, incremental = sys.argv[1:]
json.dump({
    "testRunner": "vitest",
    "vitest": {"configFile": vitest_cfg},
    "checkers": ["typescript"],
    "tsconfigFile": tsconfig,
    "mutate": [
        "src/**/*.ts", "src/**/*.tsx",
        "!src/**/*.{test,spec}.ts?(x)", "!src/**/__tests__/**", "!src/**/__mocks__/**",
        "!src/**/test/**", "!src/**/tests/**", "!src/**/*.d.ts",
        "!src/**/generated/**", "!src/**/__generated__/**", "!src/**/*.gen.ts?(x)", "!src/**/*.generated.ts?(x)",
    ],
    "thresholds": {"high": 95, "low": 90, "break": 90},
    "incremental": True,
    "incrementalFile": incremental,
    "coverageAnalysis": "perTest",
    "reporters": ["json", "html", "clear-text", "progress"],
    "jsonReporter": {"fileName": f"{out}/mutation.json"},
    "htmlReporter": {"fileName": f"{out}/mutation.html"},
    "tempDirName": ".stryker-tmp",
    "cleanTempDir": "always",
}, open(cfg, "w"), indent=2)
PY
  rm -f "$report"
  set +e
  QA_VITEST_SUITE=unit node_modules/.bin/stryker run "$cfg"
  local rc=$?
  set -e
  # Código 1 también cuando la puntuación no llega a break=90: la medida es válida y la gate decide.
  [[ -s "$report" ]] || { qa_err "Stryker no ha dejado informe (código ${rc})"; return 1; }
  mb="$(qa_merge_base)" || mb=""
  local prc=0
  qa_py mutation --report "$report" --merge-base "$mb" > "$QA_TMP/mut.tsv" || prc=$?
  qa_metrics_from "$QA_TMP/mut.tsv"
  return "$prc"
}

if ! qa_has_product; then
  qa_warn "el producto aún no tiene código TypeScript (no hay package.json): F2 no mide"
  exit 0
fi
qa_step "dependencias del producto (npm ci)" qa_npm_ci
if ! qa_has_node_pkg vitest; then
  qa_warn "el producto no tiene vitest: no hay tests unitarios que medir"
  exit 0
fi
qa_step "herramientas del harness (cobertura v8, Stryker)" step_prepare
qa_step "tests unitarios ×${FLAKY_RUNS} en orden aleatorio (vitest)" step_unit
qa_step "cobertura v8 + diff-cover" step_coverage
qa_step "mutación (Stryker, checker typescript)" step_mutation
