#!/usr/bin/env bash
# F6 — Rendimiento (preset TypeScript) sobre la app efímera (qa/publish.json construida y servida, o QA_APP_URL).
# dev:  k6 v2 carga corta (QA_LOAD_DURATION, http_req_failed rate<0.01, p(95)<2000) y Lighthouse CI.
# main: además k6 estrés (2× carga), picos (p95<2000), resistencia (tendencia de p95 y RSS, ≤10 %)
#       y regresión (≤5 % frente a la referencia).
#       En dev también se ejecutan las de main cuyas métricas qa/gates.json exige ya en dev.
# Duraciones (SIZE-1): las exporta qa/run-phases.sh según el tamaño del producto (qa/sizes.json); si no están,
# se usan las de siempre: QA_LOAD_DURATION (5m), QA_STRESS_DURATION (7m), QA_SPIKE_DURATION (80s),
# QA_SOAK_DURATION (1h), QA_SOAK_WINDOW_S (600: ventana del p95 de la resistencia) y QA_SOAK_WARMUP_S
# (300: calentamiento antes de medir la memoria).
# Carga esperada: QA_K6_VUS usuarios concurrentes (por defecto 20). Páginas: QA_PAGES (rutas, por defecto la raíz).
# Métricas: load_p95_ms, load_error_rate, lighthouse_performance_score, stress_error_rate, spike_p95_ms,
#           soak_degradation_ratio, soak_memory_growth_ratio, perf_regression_ratio.
set -euo pipefail
# shellcheck source=lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
qa_phase_init F6

K6_SCRIPT="$QA_HERE/k6.qa.js"

LOAD_DURATION="${QA_LOAD_DURATION:-5m}"
STRESS_DURATION="${QA_STRESS_DURATION:-7m}"
SPIKE_DURATION="${QA_SPIKE_DURATION:-80s}"
SOAK_DURATION="${QA_SOAK_DURATION:-1h}"
SOAK_WINDOW_S="${QA_SOAK_WINDOW_S:-600}"
SOAK_WARMUP_S="${QA_SOAK_WARMUP_S:-300}"

# Duración k6 válida (p. ej. 80s, 5m, 1h30m): si no lo es, el paso no mide (no se cambia por otra).
qa_k6_duration_ok() { [[ "$1" =~ ^([0-9]+(ms|s|m|h))+$ && ! "$1" =~ ^(0+(ms|s|m|h))+$ ]]; }
qa_positive_int() { [[ "$1" =~ ^[0-9]+$ ]] && (( 10#$1 > 0 )); }

k6_bin() {
  qa_bin_download k6 \
    "https://github.com/grafana/k6/releases/download/v${QA_V_K6}/k6-v${QA_V_K6}-linux-amd64.tar.gz" \
    "k6-v${QA_V_K6}-linux-amd64/k6"
}

# run_k6 PERFIL DURACIÓN [env extra...]: deja el resumen en $QA_REPORTS/k6-PERFIL.json
run_k6() {
  local profile="$1" duration="$2"; shift 2
  local bin out="$QA_REPORTS/k6-${profile}.json"
  qa_k6_duration_ok "$duration" || { qa_err "duración k6 no válida para ${profile}: '${duration}'"; return 1; }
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
  run_k6 load "$LOAD_DURATION"
  qa_py k6 --summary "$QA_REPORTS/k6-load.json" \
    --emit "load_p95_ms:http_req_duration:p(95)" --emit "load_error_rate:http_req_failed:rate" > "$QA_TMP/load.tsv"
  qa_metrics_from "$QA_TMP/load.tsv"
}

step_stress() {
  run_k6 stress "$STRESS_DURATION"
  qa_py k6 --summary "$QA_REPORTS/k6-stress.json" --emit "stress_error_rate:http_req_failed:rate" > "$QA_TMP/stress.tsv"
  qa_metrics_from "$QA_TMP/stress.tsv"
}

step_spike() {
  run_k6 spike "$SPIKE_DURATION"
  qa_py k6 --summary "$QA_REPORTS/k6-spike.json" --emit "spike_p95_ms:http_req_duration:p(95)" > "$QA_TMP/spike.tsv"
  qa_metrics_from "$QA_TMP/spike.tsv"
}

# Resistencia (tendencia, no extremos): SOAK_DURATION a la carga esperada. p95 de cada ventana de SOAK_WINDOW_S
# segundos (≥ 6) y RSS del proceso que sirve la app (con sus hijos) cada minuto. Recta por mínimos cuadrados a
# cada serie:
#   soak_degradation_ratio   = p95 ajustado al final (t = fin) / p95 ajustado al principio (t = 0) − 1
#   soak_memory_growth_ratio = RSS ajustada al final / RSS ajustada tras el calentamiento (t = SOAK_WARMUP_S) − 1
#                              (la recta de RSS se ajusta con las muestras posteriores al calentamiento)
# Series en reports/soak-series.json. Sin proceso local conocido (QA_APP_URL externa sin QA_APP_PID) no se
# mide la memoria: soak_memory_growth_ratio se omite.
SOAK_MIN_WINDOWS=6
SOAK_RSS_EVERY_S=60

# soak_rss_sampler PID SALIDA: "segundos<TAB>bytes" cada minuto hasta recibir SIGTERM (toma una última muestra).
soak_rss_sampler() {
  exec python3 -I - "$1" "$2" "$SOAK_RSS_EVERY_S" <<'PY'
import os, signal, sys, time
pid, out, every = int(sys.argv[1]), sys.argv[2], float(sys.argv[3])
t0 = time.monotonic()

def tree_rss(root):
    children = {}
    for d in os.listdir("/proc"):
        if not d.isdigit():
            continue
        try:
            with open(f"/proc/{d}/stat") as fh:
                ppid = int(fh.read().rsplit(")", 1)[1].split()[1])
        except (OSError, IndexError, ValueError):
            continue
        children.setdefault(ppid, []).append(int(d))
    total, todo = 0, [root]
    while todo:
        p = todo.pop()
        try:
            with open(f"/proc/{p}/status") as fh:
                for line in fh:
                    if line.startswith("VmRSS:"):
                        total += int(line.split()[1]) * 1024
        except OSError:
            if p == root:
                return None
        todo.extend(children.get(p, []))
    return total

def sample():
    rss = tree_rss(pid)
    if rss:
        with open(out, "a") as fh:
            fh.write(f"{time.monotonic() - t0:.1f}\t{rss}\n")
    return rss

def stop(*_):
    sample()
    sys.exit(0)

signal.signal(signal.SIGTERM, stop)
n = 0
while sample():
    n += 1
    time.sleep(max(0.0, t0 + n * every - time.monotonic()))
PY
}

step_soak() {
  local rss="$QA_TMP/soak-rss.tsv" sampler=""
  qa_positive_int "$SOAK_WINDOW_S" || { qa_err "QA_SOAK_WINDOW_S no válida: '${SOAK_WINDOW_S}'"; return 1; }
  [[ "$SOAK_WARMUP_S" =~ ^[0-9]+$ ]] || { qa_err "QA_SOAK_WARMUP_S no válida: '${SOAK_WARMUP_S}'"; return 1; }
  qa_k6_duration_ok "$SOAK_DURATION" || { qa_err "QA_SOAK_DURATION no válida: '${SOAK_DURATION}'"; return 1; }
  : > "$rss"
  if [[ -n "${QA_APP_PID:-}" ]] && kill -0 "$QA_APP_PID" 2>/dev/null; then
    soak_rss_sampler "$QA_APP_PID" "$rss" &
    sampler=$!
    echo "$sampler" >> "$QA_TMP/bg.pids"
  else
    qa_err "no se conoce el proceso que sirve la app (QA_APP_URL externa sin QA_APP_PID): soak_memory_growth_ratio no se mide"
  fi
  run_k6 soak "$SOAK_DURATION" QA_SOAK_WINDOW_S="$SOAK_WINDOW_S"
  if [[ -n "$sampler" ]]; then
    kill -TERM "$sampler" 2>/dev/null || true
    wait "$sampler" 2>/dev/null || true
  fi
  mkdir -p "$QA_ROOT/reports"
  python3 -I - "$QA_REPORTS/k6-soak.json" "$rss" "$QA_ROOT/reports/soak-series.json" \
    "$SOAK_WINDOW_S" "$SOAK_MIN_WINDOWS" "$SOAK_WARMUP_S" "$SOAK_RSS_EVERY_S" > "$QA_TMP/soak.tsv" <<'PY'
import json, re, sys
summary, rss_path, series_path = sys.argv[1:4]
window_s, min_windows, warmup_s, every_s = float(sys.argv[4]), int(sys.argv[5]), float(sys.argv[6]), float(sys.argv[7])

def fit(points):
    n = len(points)
    mx = sum(x for x, _ in points) / n
    my = sum(y for _, y in points) / n
    sxx = sum((x - mx) ** 2 for x, _ in points)
    if sxx <= 0:
        return None
    slope = sum((x - mx) * (y - my) for x, y in points) / sxx
    return slope, my - slope * mx

metrics = json.load(open(summary))["metrics"]
windows = []
for key, m in metrics.items():
    k = re.fullmatch(r"http_req_duration\{soak_window:(\d+)\}", key)
    if not k:
        continue
    v = m.get("values", m)
    if not v.get("count") or v.get("p(95)") is None:
        continue
    i = int(k.group(1))
    windows.append({"window": i, "start_s": i * window_s, "end_s": (i + 1) * window_s,
                    "mid_s": (i + 0.5) * window_s, "requests": int(v["count"]), "p95_ms": float(v["p(95)"])})
windows.sort(key=lambda w: w["window"])

rss = []
try:
    with open(rss_path) as fh:
        for line in fh:
            if line.strip():
                t, b = line.split("\t")
                rss.append({"t_s": float(t), "rss_bytes": int(b)})
except OSError:
    pass

series = {"method": f"recta por mínimos cuadrados; p95 por ventana de {window_s:g} s y RSS por minuto",
          "window_s": window_s, "warmup_s": warmup_s, "p95_windows": windows, "rss_samples": rss}
out = []
if len(windows) < min_windows:
    print(f"qa: solo {len(windows)} ventanas de {window_s:g} s con medidas (mínimo {min_windows}): "
          "soak_degradation_ratio no se mide", file=sys.stderr)
else:
    end_s = windows[-1]["end_s"]
    f = fit([(w["mid_s"], w["p95_ms"]) for w in windows])
    if not f or f[1] <= 0:
        print("qa: la recta de p95 no da un valor inicial positivo: soak_degradation_ratio no se mide", file=sys.stderr)
    else:
        start_p95, end_p95 = f[1], f[0] * end_s + f[1]
        ratio = round(end_p95 / start_p95 - 1, 6)
        series["p95_fit"] = {"slope_ms_per_s": f[0], "intercept_ms": f[1], "start_s": 0, "start_p95_ms": start_p95,
                             "end_s": end_s, "end_p95_ms": end_p95, "soak_degradation_ratio": ratio}
        print(f"qa: p95 ajustado {start_p95:.2f} ms (t=0) -> {end_p95:.2f} ms (t={end_s:.0f}s)", file=sys.stderr)
        out.append(f"soak_degradation_ratio\t{ratio}")

post = [(s["t_s"], s["rss_bytes"]) for s in rss if s["t_s"] >= warmup_s]
needed = int(windows[-1]["end_s"] - warmup_s) // int(every_s) if windows else 0
if not rss:
    print("qa: sin muestras de RSS: soak_memory_growth_ratio no se mide", file=sys.stderr)
elif rss[0]["t_s"] > every_s or not windows or len(post) < max(2, int(0.9 * needed)):
    print(f"qa: muestras de RSS incompletas ({len(post)} tras el calentamiento, se esperaban {needed}): "
          "soak_memory_growth_ratio no se mide", file=sys.stderr)
else:
    end_t = post[-1][0]
    f = fit(post)
    base = f[0] * warmup_s + f[1] if f else 0
    if base <= 0:
        print("qa: la recta de RSS no da un valor positivo tras el calentamiento: "
              "soak_memory_growth_ratio no se mide", file=sys.stderr)
    else:
        final = f[0] * end_t + f[1]
        ratio = round(final / base - 1, 6)
        series["rss_fit"] = {"slope_bytes_per_s": f[0], "intercept_bytes": f[1], "start_s": warmup_s,
                             "start_rss_bytes": base, "end_s": end_t, "end_rss_bytes": final,
                             "soak_memory_growth_ratio": ratio}
        print(f"qa: RSS ajustada {base / 2**20:.1f} MiB (t={warmup_s:.0f}s) -> {final / 2**20:.1f} MiB "
              f"(t={end_t:.0f}s)", file=sys.stderr)
        out.append(f"soak_memory_growth_ratio\t{ratio}")

with open(series_path, "w", encoding="utf-8") as fh:
    json.dump(series, fh, indent=2)
    fh.write("\n")
print("\n".join(out))
PY
  cp "$QA_ROOT/reports/soak-series.json" "$QA_REPORTS/soak-series.json"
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
# Proceso que sirve la app efímera (para la RSS de la resistencia): el primero que arrancó la fase.
if [[ -z "${QA_APP_PID:-}" && -z "${QA_APP_URL:-}" && -s "$QA_TMP/bg.pids" ]]; then
  QA_APP_PID="$(head -n1 "$QA_TMP/bg.pids")"
fi
export QA_APP_PID="${QA_APP_PID:-}"

qa_step "k6 carga corta (${LOAD_DURATION}, ${QA_K6_VUS:-20} usuarios)" step_load
qa_step "Lighthouse CI" step_lighthouse
if qa_main_tool_wanted stress_error_rate; then qa_step "k6 estrés (2× carga, ${STRESS_DURATION})" step_stress; fi
if qa_main_tool_wanted spike_p95_ms; then qa_step "k6 picos (${SPIKE_DURATION})" step_spike; fi
if qa_main_tool_wanted perf_regression_ratio; then qa_step "k6 regresión frente a la referencia" step_regression; fi
if qa_main_tool_wanted soak_degradation_ratio soak_memory_growth_ratio; then
  qa_step "k6 resistencia (${SOAK_DURATION}, tendencia de p95 y RSS)" step_soak
fi
