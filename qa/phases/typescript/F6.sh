#!/usr/bin/env bash
# F6 — Rendimiento (preset TypeScript) sobre la app efímera (qa/publish.json construida y servida, o QA_APP_URL).
# dev:  k6 v2 carga corta (5m, http_req_failed rate<0.01, p(95)<2000) y Lighthouse CI.
# main: además k6 estrés (2× carga), picos (p95<2000), resistencia (1h) y regresión (≤5 % frente a la referencia).
#       En dev también se ejecutan las de main cuyas métricas qa/gates.json exige ya en dev.
# Carga esperada: QA_K6_VUS usuarios concurrentes (por defecto 20). Páginas: QA_PAGES (rutas, por defecto la raíz).
# Métricas: load_p95_ms, load_error_rate, lighthouse_performance_score, stress_error_rate, spike_p95_ms,
#           soak_degradation_ratio, perf_regression_ratio.
set -euo pipefail
# shellcheck source=lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
qa_phase_init F6

K6_SCRIPT="$QA_HERE/k6.qa.js"

k6_bin() {
  qa_bin_download k6 \
    "https://github.com/grafana/k6/releases/download/v${QA_V_K6}/k6-v${QA_V_K6}-linux-amd64.tar.gz" \
    "k6-v${QA_V_K6}-linux-amd64/k6"
}

# run_k6 PERFIL DURACIÓN [env extra...]: deja el resumen en $QA_REPORTS/k6-PERFIL.json
run_k6() {
  local profile="$1" duration="$2"; shift 2
  local bin out="$QA_REPORTS/k6-${profile}.json"
  bin="$(k6_bin)"
  rm -f "$out"
  set +e
  env "$@" QA_K6_PROFILE="$profile" QA_K6_DURATION="$duration" QA_APP_URL="$QA_APP" \
    QA_K6_VUS="${QA_K6_VUS:-20}" QA_PAGES="${QA_PAGES:-}" QA_K6_SUMMARY="$out" \
    "$bin" run --quiet --no-color --no-usage-report "$K6_SCRIPT" >&2
  local rc=$?
  set -e
  # 99 = se ha superado un umbral del preset: la medida es válida y la gate decide.
  [[ -s "$out" ]] || { qa_err "k6 (${profile}) no ha dejado resumen (código ${rc})"; return 1; }
  qa_log "k6 ${profile}: código ${rc}"
}

step_load() {
  run_k6 load 5m
  qa_py k6 --summary "$QA_REPORTS/k6-load.json" \
    --emit "load_p95_ms:http_req_duration:p(95)" --emit "load_error_rate:http_req_failed:rate" > "$QA_TMP/load.tsv"
  qa_metrics_from "$QA_TMP/load.tsv"
}

step_stress() {
  run_k6 stress 7m
  qa_py k6 --summary "$QA_REPORTS/k6-stress.json" --emit "stress_error_rate:http_req_failed:rate" > "$QA_TMP/stress.tsv"
  qa_metrics_from "$QA_TMP/stress.tsv"
}

step_spike() {
  run_k6 spike 80s
  qa_py k6 --summary "$QA_REPORTS/k6-spike.json" --emit "spike_p95_ms:http_req_duration:p(95)" > "$QA_TMP/spike.tsv"
  qa_metrics_from "$QA_TMP/spike.tsv"
}

step_soak() {
  run_k6 soak 1h
  python3 -I - "$QA_REPORTS/k6-soak.json" > "$QA_TMP/soak.tsv" <<'PY'
import json, sys
m = json.load(open(sys.argv[1]))["metrics"]
early = m["soak_early_duration"]["values"]["p(95)"]
late = m["soak_late_duration"]["values"]["p(95)"]
if not early or early <= 0:
    sys.exit("sin medidas al inicio de la prueba de resistencia")
print(f"qa: p95 primeros 10 min {early:.2f} ms, últimos 10 min {late:.2f} ms", file=sys.stderr)
print(f"soak_degradation_ratio\t{round(late / early - 1, 6)}")
PY
  qa_metrics_from "$QA_TMP/soak.tsv"
}

# Regresión: misma carga a la vez contra la referencia (punta de la rama destino, construida igual) y la rama.
# Si la referencia no tiene app, se compara con load_p95_ms de qa/baseline.json; sin ninguna, no se mide.
step_regression() {
  local ref wt dist port base_url ref_value
  ref="$(qa_base_ref || true)"
  if [[ -n "$ref" ]] && git cat-file -e "${ref}:package.json" 2>/dev/null; then
    wt="$QA_TMP/base-worktree"
    git worktree add --detach "$wt" "$ref" >&2
    trap 'git -C "$QA_ROOT" worktree remove --force "$wt" >/dev/null 2>&1 || true' RETURN
    (cd "$wt" && npm ci --no-audit --no-fund) >&2
    dist="$(qa_build_app "$wt")"
    port="$(qa_free_port)"
    base_url="$(qa_serve_app "$dist" "$port")"
    run_k6 regression 3m QA_BASE_APP_URL="$base_url"
    qa_py k6-ratio --current "$QA_REPORTS/k6-regression.json" --metric "http_req_duration{target:current}" \
      --stat "p(95)" --baseline-summary "$QA_REPORTS/k6-regression.json" --name perf_regression_ratio \
      --baseline-metric "http_req_duration{target:base}" > "$QA_TMP/reg.tsv"
  elif ref_value="$(qa_py baseline-value --file "$QA_ROOT/qa/baseline.json" --metric load_p95_ms 2>/dev/null)" \
       && [[ -s "$QA_REPORTS/k6-load.json" ]]; then
    qa_log "la referencia (${ref:-sin rama base}) no tiene app: se compara con load_p95_ms de qa/baseline.json"
    qa_py k6-ratio --current "$QA_REPORTS/k6-load.json" --metric http_req_duration --stat "p(95)" \
      --baseline-value "$ref_value" --name perf_regression_ratio > "$QA_TMP/reg.tsv"
  else
    qa_err "no hay referencia de rendimiento (ni app en ${ref:-la rama base} ni load_p95_ms en qa/baseline.json)"
    return 1
  fi
  qa_metrics_from "$QA_TMP/reg.tsv"
}

step_lighthouse() {
  local tools chrome dir="$QA_TMP/lhci" urls=() pages=() p
  tools="$(qa_tool_install lhci "@lhci/cli@${QA_V_LHCI}")"
  chrome="$(qa_chromium)"
  IFS=',' read -r -a pages <<< "${QA_PAGES:-}"
  [[ ${#pages[@]} -gt 0 ]] || pages=("")
  for p in "${pages[@]}"; do urls+=("--url=${QA_APP%/}/${p#/}"); done
  mkdir -p "$dir"
  (cd "$dir" && CHROME_PATH="$chrome" timeout 900 "$tools/node_modules/.bin/lhci" collect "${urls[@]}" --numberOfRuns=3 \
    --settings.chromeFlags="--headless=new --no-sandbox") >&2
  mkdir -p "$QA_REPORTS/lighthouse"
  cp "$dir"/.lighthouseci/lhr-*.json "$QA_REPORTS/lighthouse/" 2>/dev/null || true
  qa_py lighthouse --dir "$dir/.lighthouseci" > "$QA_TMP/lh.tsv"
  qa_metrics_from "$QA_TMP/lh.tsv"
}

# El servidor de la app debe vivir durante toda la fase: se arranca fuera de qa_step.
if ! qa_start_app; then
  qa_warn "no hay app efímera que medir: F6 no escribe métricas"
  exit 0
fi

qa_step "k6 carga corta (5m, ${QA_K6_VUS:-20} usuarios)" step_load
qa_step "Lighthouse CI" step_lighthouse
if qa_main_tool_wanted stress_error_rate; then qa_step "k6 estrés (2× carga)" step_stress; fi
if qa_main_tool_wanted spike_p95_ms; then qa_step "k6 picos" step_spike; fi
if qa_main_tool_wanted perf_regression_ratio; then qa_step "k6 regresión frente a la referencia" step_regression; fi
if qa_main_tool_wanted soak_degradation_ratio; then qa_step "k6 resistencia (1h)" step_soak; fi
