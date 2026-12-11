#!/usr/bin/env bash
# F5 — Comportamiento de la API (preset TypeScript).
# Herramienta: Bruno CLI 3.x con reporter junit, sobre las colecciones del producto (carpetas con bruno.json).
# Entorno (CI): QA_API_URL (API efímera; se pasa a la colección como variable baseUrl) y QA_BRUNO_ENV
#   (entorno de la colección, por defecto "ci"). Si el producto no tiene API ni colecciones, no escribe métricas.
# Métrica: api_behavior_failures.
set -euo pipefail
# shellcheck source=lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
qa_phase_init F5

step_bruno() {
  local tools dir n=0 reports=() env_args=()
  [[ -n "${QA_API_URL:-}" ]] || { qa_err "falta QA_API_URL: no hay API en ejecución contra la que probar"; return 1; }
  tools="$(qa_tool_install bruno "@usebruno/cli@${QA_V_BRUNO}")"
  env_args=(--env "${QA_BRUNO_ENV:-ci}" --env-var "baseUrl=${QA_API_URL}")
  while IFS= read -r dir; do
    n=$((n + 1))
    qa_log "colección Bruno: ${dir}"
    # Sin --bail: se ejecutan todas las peticiones y se cuentan todos los fallos.
    (cd "$dir" && "$tools/node_modules/.bin/bru" run -r "${env_args[@]}" \
      --reporter-junit "$QA_REPORTS/bruno-${n}.xml" --reporter-json "$QA_REPORTS/bruno-${n}.json") >&2 || true
    [[ -s "$QA_REPORTS/bruno-${n}.xml" ]] || { qa_err "Bruno no ha dejado informe JUnit en ${dir}"; return 1; }
    reports+=("$QA_REPORTS/bruno-${n}.xml")
  done <<< "$COLLECTIONS"
  qa_py junit-failures --metric api_behavior_failures "${reports[@]}" > "$QA_TMP/bruno.tsv"
  qa_metrics_from "$QA_TMP/bruno.tsv"
}

COLLECTIONS="$(git ls-files | grep -E '(^|/)bruno\.json$' | grep -vE '^(qa|node_modules)/' | xargs -r -n1 dirname || true)"
if [[ -z "$COLLECTIONS" ]]; then
  qa_log "el producto no tiene colecciones Bruno (ni API que probar): F5 no aplica y no escribe métricas"
  exit 0
fi
qa_step "comportamiento de la API (Bruno CLI, junit)" step_bruno
