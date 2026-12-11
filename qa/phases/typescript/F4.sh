#!/usr/bin/env bash
# F4 — Contrato y seguridad de la API (preset TypeScript).
# Herramientas: Spectral (spectral:oas + OWASP 2.0.1 + reglas propias, falla desde warn), OWASP ZAP API scan
# pasivo con usuario autenticado y matriz IDOR (2 usuarios × rol × endpoint con ID).
# En main, además: ZAP activo completo y matriz IDOR completa (todos los usuarios/tenants × endpoints × verbos).
# Si el producto no tiene API (no hay especificación OpenAPI), la fase no escribe métricas.
# Entorno (CI): QA_API_URL (API efímera), ZAP_AUTH_HEADER_VALUE (p. ej. "Bearer …", secreto),
#   QA_IDOR_FIXTURE (por defecto tests/idor/fixture.json; tokens por las variables que indique).
# Métricas: openapi_lint_errors, dast_high_findings, idor_failures, dast_full_high_findings, idor_full_failures.
set -euo pipefail
# shellcheck source=lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
qa_phase_init F4

find_spec() {
  if [[ -n "${QA_OPENAPI:-}" ]]; then echo "$QA_OPENAPI"; return 0; fi
  git ls-files | grep -E '(^|/)((openapi|swagger)|[^/]+\.openapi)\.(ya?ml|json)$' | grep -vE '^(qa|node_modules)/' | head -1
}

step_spectral() {
  local tools out="$QA_REPORTS/spectral.json"
  tools="$(qa_tool_install spectral "@stoplight/spectral-cli@${QA_V_SPECTRAL}" \
    "@stoplight/spectral-owasp-ruleset@${QA_V_OWASP_RULESET}" "@stoplight/spectral-rulesets@1.23.1" \
    "@stoplight/spectral-functions@1.11.1")"
  cp "$QA_HERE/spectral.qa.mjs" "$tools/spectral.qa.mjs"
  set +e
  "$tools/node_modules/.bin/spectral" lint "$SPEC" --ruleset "$tools/spectral.qa.mjs" \
    --fail-severity warn --format json --output "$out" --quiet
  local rc=$?
  set -e
  [[ -s "$out" ]] || { qa_err "Spectral no ha dejado informe (código ${rc})"; return 1; }
  qa_py spectral-count --report "$out" --metric openapi_lint_errors > "$QA_TMP/spectral.tsv"
  qa_metrics_from "$QA_TMP/spectral.tsv"
}

# $1 = pasivo|activo, $2 = métrica
step_zap() {
  local mode="$1" metric="$2" out="zap-${1}.json" args=()
  [[ -n "${QA_API_URL:-}" ]] || { qa_err "falta QA_API_URL: no hay API en ejecución que escanear"; return 1; }
  [[ -n "${ZAP_AUTH_HEADER_VALUE:-}" ]] || { qa_err "falta ZAP_AUTH_HEADER_VALUE: el escaneo exige usuario"; return 1; }
  command -v docker >/dev/null || { qa_err "no hay docker para ejecutar ZAP"; return 1; }
  [[ "$mode" == "pasivo" ]] && args+=(-S)   # -S: sin escaneo activo (solo reglas pasivas)
  cp "$QA_ROOT/$SPEC" "$QA_TMP/openapi.${SPEC##*.}"
  cp "$QA_HERE/zap-rules.tsv" "$QA_TMP/zap-rules.tsv"
  chmod -R a+rwX "$QA_TMP"
  set +e
  docker run --rm --network host -v "$QA_TMP:/zap/wrk:rw" \
    -e ZAP_AUTH_HEADER_VALUE -e ZAP_AUTH_HEADER="${ZAP_AUTH_HEADER:-Authorization}" \
    "$QA_ZAP_IMAGE" zap-api-scan.py -t "/zap/wrk/openapi.${SPEC##*.}" -f openapi -O "$QA_API_URL" \
    -c /zap/wrk/zap-rules.tsv -J "$out" -I "${args[@]}"
  local rc=$?
  set -e
  [[ -s "$QA_TMP/$out" ]] || { qa_err "ZAP no ha dejado informe (código ${rc})"; return 1; }
  cp "$QA_TMP/$out" "$QA_REPORTS/$out"
  qa_py zap-count --report "$QA_REPORTS/$out" --rules "$QA_HERE/zap-rules.tsv" --metric "$metric" > "$QA_TMP/$metric.tsv"
  qa_metrics_from "$QA_TMP/$metric.tsv"
}

# $1 = dev|full, $2 = métrica
step_idor() {
  local scope="$1" metric="$2" fixture="${QA_IDOR_FIXTURE:-tests/idor/fixture.json}" tools full=()
  [[ -n "${QA_API_URL:-}" ]] || { qa_err "falta QA_API_URL: no hay API en ejecución"; return 1; }
  [[ -f "$fixture" ]] || { qa_err "falta la fixture de usuarios IDOR (${fixture})"; return 1; }
  tools="$(qa_tool_install js-yaml "js-yaml@4.1.0")"
  [[ "$scope" == "full" ]] && full=(--full)
  QA_JS_YAML="$tools/node_modules/js-yaml" qa_py idor --spec "$SPEC" --fixture "$fixture" \
    --base-url "$QA_API_URL" --metric "$metric" "${full[@]}" > "$QA_TMP/$metric.tsv"
  qa_metrics_from "$QA_TMP/$metric.tsv"
}

SPEC="$(find_spec || true)"
if [[ -z "$SPEC" ]]; then
  qa_log "el producto no tiene API (ninguna especificación OpenAPI): F4 no aplica y no escribe métricas"
  exit 0
fi
qa_log "especificación OpenAPI: ${SPEC}"

qa_step "contrato OpenAPI (Spectral)" step_spectral
qa_step "DAST pasivo autenticado (OWASP ZAP API scan)" step_zap pasivo dast_high_findings
qa_step "matriz IDOR (2 usuarios × rol × endpoint con ID)" step_idor dev idor_failures

if qa_main_tool_wanted dast_full_high_findings; then
  qa_step "DAST activo completo (OWASP ZAP)" step_zap activo dast_full_high_findings
fi
if qa_main_tool_wanted idor_full_failures; then
  qa_step "matriz IDOR completa (tenants × roles × endpoints × verbos)" step_idor full idor_full_failures
fi
