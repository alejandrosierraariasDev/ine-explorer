#!/usr/bin/env bash
# F6 — Rendimiento (preset TypeScript) sobre la app efímera (qa/publish.json construida y servida, o QA_APP_URL).
# dev:  k6 v2 carga corta (5m, http_req_failed rate<0.01, p(95)<2000) y Lighthouse CI.
# main: además k6 estrés (2× carga), picos (p95<2000), resistencia (1h, tendencia de p95 y RSS) y regresión
#       (≤5 % frente a la referencia).
#       En dev también se ejecutan las de main cuyas métricas qa/gates.json exige ya en dev.
# Carga esperada: QA_K6_VUS usuarios concurrentes (por defecto 20). Páginas: QA_PAGES (rutas, por defecto la raíz).
# Métricas: load_p95_ms, load_error_rate, lighthouse_performance_score, stress_error_rate, spike_p95_ms,
#           soak_degradation_ratio, soak_memory_growth_ratio, perf_regression_ratio.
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

# Resistencia (1h): tendencia, no extremos. k6 deja el p95 de cada ventana de 10 min (soak_window_NN) y,
# en paralelo, se muestrea cada minuto la RSS del proceso que sirve la app (y sus hijos). A cada serie se
# le ajusta una recta por mínimos cuadrados:
#   soak_degradation_ratio   = p95 ajustado en la última ventana / p95 ajustado en la primera − 1
#   soak_memory_growth_ratio = RSS ajustada al final / RSS ajustada tras 5 min de calentamiento − 1
#                              (la recta se ajusta con las muestras posteriores al calentamiento)
# Las dos series y sus rectas quedan en reports/soak-series.json. La RSS solo se mide si se conoce el proceso:
# el servidor efímero de la fase o QA_APP_PID (app desplegada por la CI en esta máquina); si no, se omite.
SOAK_DURATION="1h"
SOAK_DURATION_S=3600
SOAK_WINDOW_S=600
SOAK_MIN_WINDOWS=6
SOAK_WARMUP_S=300
SOAK_RSS_EVERY_S=60

step_soak() {
  local rss="$QA_TMP/soak-rss.tsv" stop="$QA_TMP/soak-rss.stop" sampler="" sampler_rc=0 k6_rc=0
  rm -f "$rss" "$stop"
  if [[ -n "${QA_APP_PID:-}" ]] && kill -0 "$QA_APP_PID" 2>/dev/null; then
    python3 -I - "$QA_APP_PID" "$rss" "$stop" "$SOAK_RSS_EVERY_S" <<'PY' &
import os, sys, time
root, out, stop, every = int(sys.argv[1]), sys.argv[2], sys.argv[3], float(sys.argv[4])

def tree_rss_bytes(pid):
    children = {}
    for d in os.listdir("/proc"):
        if d.isdigit():
            try:
                with open(f"/proc/{d}/stat") as fh:
                    ppid = int(fh.read().rsplit(")", 1)[1].split()[1])
            except (OSError, IndexError, ValueError):
                continue
            children.setdefault(ppid, []).append(int(d))
    total, todo = 0, [pid]
    while todo:
        p = todo.pop()
        try:
            with open(f"/proc/{p}/status") as fh:
                kb = next((int(l.split()[1]) for l in fh if l.startswith("VmRSS:")), 0)
        except OSError:
            if p == pid:
                raise
            continue
        total += kb * 1024
        todo.extend(children.get(p, []))
    return total

t0 = time.monotonic()
k = 0
with open(out, "w") as fh:
    while not os.path.exists(stop):
        try:
            rss = tree_rss_bytes(root)
        except OSError:
            print(f"qa: el proceso de la app ({root}) ha desaparecido durante la prueba", file=sys.stderr)
            sys.exit(3)
        fh.write(f"{time.monotonic() - t0:.1f}\t{rss}\n")
        fh.flush()
        k += 1
        while not os.path.exists(stop) and time.monotonic() < t0 + k * every:
            time.sleep(1)
PY
    sampler=$!
    echo "$sampler" >> "$QA_TMP/bg.pids"
    qa_log "RSS del proceso de la app (PID ${QA_APP_PID}) cada ${SOAK_RSS_EVERY_S} s"
  else
    qa_warn "no se conoce el proceso que sirve la app (QA_APP_PID): soak_memory_growth_ratio no se mide"
  fi
  run_k6 soak "$SOAK_DURATION" || k6_rc=$?
  if [[ -n "$sampler" ]]; then
    : > "$stop"
    wait "$sampler" || sampler_rc=$?
    if [[ $sampler_rc -ne 0 ]]; then
      qa_err "el muestreo de memoria ha fallado (código ${sampler_rc}): soak_memory_growth_ratio no se mide"
      rm -f "$rss"
    fi
  fi
  [[ $k6_rc -eq 0 ]] || return "$k6_rc"
  python3 -I - "$QA_REPORTS/k6-soak.json" "$rss" "$QA_ROOT/reports/soak-series.json" \
    "$SOAK_DURATION_S" "$SOAK_WINDOW_S" "$SOAK_MIN_WINDOWS" "$SOAK_WARMUP_S" > "$QA_TMP/soak.tsv" <<'PY'
import json, os, sys
summary, rss_file, series_out = sys.argv[1:4]
duration, window, min_windows, warmup = (float(v) for v in sys.argv[4:8])

def fit(points):
    """Recta por mínimos cuadrados: devuelve (pendiente, ordenada)."""
    n = len(points)
    mx = sum(x for x, _ in points) / n
    my = sum(y for _, y in points) / n
    sxx = sum((x - mx) ** 2 for x, _ in points)
    slope = sum((x - mx) * (y - my) for x, y in points) / sxx
    return slope, my - slope * mx

result = {"method": "recta por mínimos cuadrados a cada serie; ratio = valor ajustado al final / al principio - 1"}
metrics = {}

# p95 por ventana de 10 min
m = json.load(open(summary))["metrics"]
expected = int(-(-duration // window))
windows = []
for i in range(expected):
    p95 = m.get(f"soak_window_{i:02d}", {}).get("values", {}).get("p(95)")
    start, end = i * window, min((i + 1) * window, duration)
    windows.append({"window": i, "start_s": start, "end_s": end, "mid_s": (start + end) / 2, "p95_ms": p95})
measured = [w for w in windows if w["p95_ms"] is not None]
latency = {"window_s": window, "windows": windows}
if len(measured) < max(min_windows, expected):
    print(f"qa: solo {len(measured)} de {expected} ventanas de 10 min con medidas (mínimo {int(min_windows)}): "
          "soak_degradation_ratio no se mide", file=sys.stderr)
else:
    slope, icept = fit([(w["mid_s"], w["p95_ms"]) for w in measured])
    x0, x1 = measured[0]["mid_s"], measured[-1]["mid_s"]
    y0, y1 = icept + slope * x0, icept + slope * x1
    latency["fit"] = {"slope_ms_per_s": slope, "intercept_ms": icept, "start_s": x0, "fitted_start_ms": y0,
                      "end_s": x1, "fitted_end_ms": y1}
    if y0 <= 0:
        print(f"qa: p95 ajustado al principio no positivo ({y0:.3f} ms): soak_degradation_ratio no se mide",
              file=sys.stderr)
    else:
        metrics["soak_degradation_ratio"] = round(y1 / y0 - 1, 6)
        print(f"qa: p95 ajustado {y0:.2f} ms (ventana 1) -> {y1:.2f} ms (ventana {len(measured)})", file=sys.stderr)
result["p95"] = latency

# RSS del proceso que sirve la app, cada minuto
samples = []
if os.path.exists(rss_file):
    for line in open(rss_file):
        if line.strip():
            t, v = line.split("\t")
            samples.append({"t_s": float(t), "rss_bytes": int(v), "warmup": float(t) < warmup})
memory = {"warmup_s": warmup, "samples": samples}
post = [(s["t_s"], s["rss_bytes"]) for s in samples if not s["warmup"]]
if not samples:
    print("qa: sin muestras de RSS: soak_memory_growth_ratio no se mide", file=sys.stderr)
elif samples[-1]["t_s"] < duration - 120 or len(post) < 2:
    print(f"qa: las muestras de RSS no cubren toda la prueba (última en {samples[-1]['t_s']:.0f} s): "
          "soak_memory_growth_ratio no se mide", file=sys.stderr)
else:
    slope, icept = fit(post)
    x1 = post[-1][0]
    y0, y1 = icept + slope * warmup, icept + slope * x1
    memory["fit"] = {"slope_bytes_per_s": slope, "intercept_bytes": icept, "start_s": warmup,
                     "fitted_start_bytes": y0, "end_s": x1, "fitted_end_bytes": y1}
    if y0 <= 0:
        print(f"qa: RSS ajustada tras el calentamiento no positiva ({y0:.0f}): soak_memory_growth_ratio no se mide",
              file=sys.stderr)
    else:
        metrics["soak_memory_growth_ratio"] = round(y1 / y0 - 1, 6)
        print(f"qa: RSS ajustada {y0 / 2**20:.1f} MiB (min {warmup / 60:.0f}) -> {y1 / 2**20:.1f} MiB "
              f"(min {x1 / 60:.0f})", file=sys.stderr)
result["rss"] = memory
result["metrics"] = metrics

os.makedirs(os.path.dirname(series_out), exist_ok=True)
with open(series_out, "w") as fh:
    json.dump(result, fh, indent=2)
    fh.write("\n")
for name, value in metrics.items():
    print(f"{name}\t{value}")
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
# Proceso que sirve la app (para la RSS de la resistencia): el servidor efímero recién arrancado.
if [[ -z "${QA_APP_PID:-}" && -z "${QA_APP_URL:-}" && -s "$QA_TMP/bg.pids" ]]; then
  QA_APP_PID="$(head -n1 "$QA_TMP/bg.pids")"
fi

qa_step "k6 carga corta (5m, ${QA_K6_VUS:-20} usuarios)" step_load
qa_step "Lighthouse CI" step_lighthouse
if qa_main_tool_wanted stress_error_rate; then qa_step "k6 estrés (2× carga)" step_stress; fi
if qa_main_tool_wanted spike_p95_ms; then qa_step "k6 picos" step_spike; fi
if qa_main_tool_wanted perf_regression_ratio; then qa_step "k6 regresión frente a la referencia" step_regression; fi
if qa_main_tool_wanted soak_degradation_ratio soak_memory_growth_ratio; then
  qa_step "k6 resistencia (1h)" step_soak
fi
