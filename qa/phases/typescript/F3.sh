#!/usr/bin/env bash
# F3 — Integración y contratos (preset TypeScript).
# Herramientas: vitest con testcontainers-node + wiremock / msw (tests de integración del producto) y pact-js
# (contratos, con can-i-deploy contra el broker).
# Convenciones del producto (las mismas que excluye F2):
#   integración: **/*.{int,integration}.{test,spec}.ts(x), test(s)/integration/**, **/__integration__/**
#   contratos:   **/*.{pact,contract}.{test,spec}.ts(x), test(s)/{pact,contract}/**
# Métricas: integration_test_failures, contract_test_failures.
set -euo pipefail
# shellcheck source=lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
qa_phase_init F3

VITEST_CONFIG="$QA_HERE/vitest.qa.config.mts"
TEST_EXT='\.(test|spec)\.[cm]?[jt]sx?$'
INTEGRATION_RX="(\.(int|integration)${TEST_EXT}|(^|/)tests?/integration/.*${TEST_EXT}|(^|/)__integration__/.*${TEST_EXT})"
CONTRACT_RX="(\.(pact|contract)${TEST_EXT}|(^|/)tests?/(pact|contract)/.*${TEST_EXT})"

run_suite() {
  local suite="$1" out="$2"
  set +e
  QA_VITEST_SUITE="$suite" node_modules/.bin/vitest run --config "$VITEST_CONFIG" \
    --reporter=default --reporter=json --outputFile.json="$out"
  local rc=$?
  set -e
  qa_log "vitest (${suite}): código ${rc}"
  [[ -s "$out" ]] || { qa_err "vitest (${suite}) no ha dejado informe"; return 1; }
}

step_integration() {
  local out="$QA_REPORTS/vitest-integration.json"
  run_suite integration "$out"
  qa_py vitest-results --failures-metric integration_test_failures "$out" > "$QA_TMP/int.tsv"
  qa_metrics_from "$QA_TMP/int.tsv"
}

step_contract() {
  local out="$QA_REPORTS/vitest-contract.json" failures tools pacts version branch env names p
  run_suite contract "$out"
  qa_py vitest-results --failures-metric contract_test_failures "$out" > "$QA_TMP/pact.tsv"
  failures="$(cut -f2 "$QA_TMP/pact.tsv")"
  # can_i_deploy: true -> sin broker no hay verificación del proveedor: no se puede medir.
  if [[ -z "${PACT_BROKER_BASE_URL:-}" ]]; then
    qa_err "falta PACT_BROKER_BASE_URL: can-i-deploy es obligatorio en el preset; contract_test_failures sin medir"
    return 1
  fi
  pacts="${QA_PACT_DIR:-pacts}"
  [[ -d "$pacts" ]] || { qa_err "los tests de contrato no han dejado pactos en ${pacts}/"; return 1; }
  tools="$(qa_tool_install pact "@pact-foundation/pact-cli@${QA_V_PACT_CLI}")"
  version="${GITHUB_SHA:-$(git rev-parse HEAD)}"
  branch="${GITHUB_HEAD_REF:-$(git rev-parse --abbrev-ref HEAD)}"
  env="${QA_PACT_ENVIRONMENT:-$([[ "$STAGE" == "main" ]] && echo production || echo preproduction)}"
  "$tools/node_modules/.bin/pact-broker" publish "$pacts" --consumer-app-version "$version" --branch "$branch" >&2
  names="$(python3 -I -c 'import json,glob,sys
print("\n".join(sorted({json.load(open(f))["consumer"]["name"] for f in glob.glob(sys.argv[1]+"/*.json")})))' "$pacts")"
  while IFS= read -r p; do
    [[ -z "$p" ]] && continue
    if ! "$tools/node_modules/.bin/pact-broker" can-i-deploy --pacticipant "$p" --version "$version" \
        --to-environment "$env" --retry-while-unknown 6 --retry-interval 10 >&2; then
      qa_err "can-i-deploy: ${p}@${version} no se puede desplegar en ${env}"
      failures=$((failures + 1))
    fi
  done <<< "$names"
  qa_metric contract_test_failures "$failures"
}

if ! qa_has_product; then
  qa_warn "el producto aún no tiene código TypeScript (no hay package.json): F3 no mide"
  exit 0
fi
qa_step "dependencias del producto (npm ci)" qa_npm_ci
if ! qa_has_node_pkg vitest; then
  qa_warn "el producto no tiene vitest: no hay tests de integración ni de contrato"
  exit 0
fi

if git ls-files | grep -qE "$INTEGRATION_RX"; then
  qa_step "integración (vitest + testcontainers / wiremock / msw)" step_integration
else
  qa_warn "el producto aún no tiene tests de integración: integration_test_failures sin medir"
fi

if git ls-files | grep -qE "$CONTRACT_RX"; then
  qa_step "contratos (pact-js + can-i-deploy)" step_contract
else
  qa_log "el producto no tiene tests de contrato (pact): contract_test_failures no aplica"
fi
