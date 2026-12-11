# shellcheck shell=bash
# Biblioteca común de las fases del preset TypeScript. La cargan qa/phases/typescript/F<n>.sh.
# Propiedad del QE. Sin secretos: todo lo sensible llega por variables de entorno de la CI.
#
# Contrato de cada fase:
#   - STAGE=dev|main (lo exporta qa/run-phases.sh). En main se ejecutan también las herramientas de main;
#     en dev, además, las de main cuyas métricas qa/gates.json ya exige en dev.
#   - Escribe metrics/F<n>-typescript.json SOLO con lo medido. Lo que no se puede medir se omite
#     (la gate falla por falta de evidencia). Nunca se rellenan valores.
#   - Las métricas de negocio e integridad (categoría en qa/gates.json) las aporta la fábrica: no se escriben.
#   - Un fallo de una herramienta no aborta la fase: se registra, se omite su métrica y sigue la siguiente.
#   - Evidencia detallada en reports/typescript/F<n>/ (la CI la sube como artefacto).
set -euo pipefail
shopt -s inherit_errexit  # set -e también dentro de $(...)

QA_STACK="typescript"
QA_HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
QA_ROOT="$(git rev-parse --show-toplevel)"  # qa/run-phases.sh se ejecuta en la raíz del repositorio
cd "$QA_ROOT"
export QA_ROOT QA_HERE

STAGE="${STAGE:-dev}"
case "$STAGE" in
  dev|main) ;;
  *) echo "::error::STAGE debe ser dev o main (recibido: '$STAGE')"; exit 2 ;;
esac
export STAGE

# Versiones fijadas de las herramientas propias del harness (las de los tests salen del producto).
QA_V_ESLINT="10.16.0"
QA_V_ESLINT_JS="10.0.1"
QA_V_TS_ESLINT="8.75.0"
QA_V_SONARJS="4.2.3"
QA_V_TS_FOR_LINT="6.0.3"
QA_V_GLOBALS="17.15.0"
QA_V_DEPCRUISE="18.9.1"
QA_V_JSCPD="4.3.0"
QA_V_CYCLONEDX="7.0.1"
QA_V_STRYKER="10.1.1"
QA_V_DIFF_COVER="12.0.0"
QA_V_BETTERLEAKS="1.10.1"
QA_V_OPENGREP="2.1.0"
QA_V_K6="2.4.0"
QA_V_SERVE="14.2.8"
QA_V_LHCI="0.17.0"
QA_V_PLAYWRIGHT_TOOLS="1.66.0"
QA_V_AXE="4.14.1"
QA_V_SPECTRAL="6.17.1"
QA_V_OWASP_RULESET="2.0.1"
QA_V_BRUNO="3.5.3"
QA_V_PACT_CLI="19.0.1"
QA_ZAP_IMAGE="ghcr.io/zaproxy/zaproxy:2.17.1"

# Herramientas fuera del repositorio en la CI (RUNNER_TEMP); el directorio debe permitir ejecutar binarios.
QA_TOOLS_DIR="${QA_TOOLS_DIR:-${RUNNER_TEMP:-$QA_ROOT/.qa-tools}/qa-tools-typescript}"
mkdir -p "$QA_TOOLS_DIR"
export QA_TOOLS_DIR

qa_py() { python3 -I "$QA_HERE/qa_tools.py" "$@"; }

qa_log()  { echo "[${QA_PHASE:-qa}] $*" >&2; }
qa_warn() { echo "::warning::[${QA_PHASE:-qa}] $*" >&2; }
qa_err()  { echo "::error::[${QA_PHASE:-qa}] $*" >&2; }

QA_BG_PIDS=()
QA_CLEANUP_FILES=()  # ficheros temporales que una fase crea en el repositorio y se borran al acabar

# qa_phase_init F<n>: prepara salida, temporales y el volcado final de métricas.
qa_phase_init() {
  QA_PHASE="$1"
  QA_METRICS_OUT="$QA_ROOT/metrics/${QA_PHASE}-${QA_STACK}.json"
  QA_REPORTS="$QA_ROOT/reports/${QA_STACK}/${QA_PHASE}"
  rm -f "$QA_METRICS_OUT"
  mkdir -p "$QA_ROOT/metrics" "$QA_REPORTS"
  QA_TMP="$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/qa-${QA_PHASE}.XXXXXX")"
  QA_METRICS_TMP="$QA_TMP/metrics.tsv"
  : > "$QA_METRICS_TMP"
  export QA_PHASE QA_REPORTS QA_TMP
  trap qa_phase_finish EXIT
  qa_log "fase ${QA_PHASE} (${QA_STACK}), paso ${STAGE}"
}

qa_phase_finish() {
  local rc=$? pid
  if [[ -f "$QA_TMP/bg.pids" ]]; then
    while read -r pid; do QA_BG_PIDS+=("$pid"); done < "$QA_TMP/bg.pids"
  fi
  for pid in "${QA_BG_PIDS[@]}"; do
    kill "$pid" 2>/dev/null || true
  done
  if ((${#QA_CLEANUP_FILES[@]})); then rm -rf "${QA_CLEANUP_FILES[@]}" || true; fi
  qa_py write-metrics --gates "$QA_ROOT/qa/gates.json" --input "$QA_METRICS_TMP" --output "$QA_METRICS_OUT" || rc=1
  rm -rf "$QA_TMP" || true
  exit "$rc"
}

# qa_metric NOMBRE VALOR: registra una métrica medida (número). Se llama desde la fase o desde un paso.
qa_metric() {
  local name="$1" value="$2"
  if [[ ! "$value" =~ ^-?[0-9]+(\.[0-9]+)?([eE][-+]?[0-9]+)?$ ]]; then
    qa_err "valor no numérico para ${name}: '${value}' (se omite)"
    return 0
  fi
  printf '%s\t%s\n' "$name" "$value" >> "$QA_METRICS_TMP"
  qa_log "métrica ${name} = ${value}"
}

# qa_metrics_from FICHERO: registra las líneas "nombre<TAB>valor" que deja un analizador.
qa_metrics_from() {
  local f="$1" name value
  [[ -s "$f" ]] || return 0
  while IFS=$'\t' read -r name value; do
    [[ -n "$name" ]] && qa_metric "$name" "$value"
  done < "$f"
  return 0
}

# qa_step NOMBRE FUNCION [args]: ejecuta un paso aislado; si falla, se registra y la fase continúa.
# Las métricas que el paso haya registrado antes de fallar se conservan (cada una es una medida completa).
qa_step() {
  local name="$1"; shift
  local rc
  echo "::group::[${QA_PHASE}] ${name}"
  set +e
  ( set -euo pipefail; shopt -s inherit_errexit; "$@" )
  rc=$?
  set -e
  echo "::endgroup::"
  if [[ $rc -ne 0 ]]; then
    qa_warn "el paso '${name}' no ha podido medir (código ${rc}); sus métricas pendientes se omiten"
  fi
  return 0
}

# ¿Se ejecuta en este paso una herramienta marcada para main? En main siempre; en dev solo si alguna
# de sus métricas está exigida en dev por qa/gates.json (el plan adelantó la gate a dev).
qa_main_tool_wanted() {
  [[ "$STAGE" == "main" ]] && return 0
  qa_py gate-required --gates "$QA_ROOT/qa/gates.json" --stage "$STAGE" "$@"
}

qa_has_product() { [[ -f "$QA_ROOT/package.json" ]]; }

qa_has_node_pkg() { (cd "$QA_ROOT" && node -e "require.resolve('$1/package.json')" >/dev/null 2>&1); }

qa_node_pkg_version() { (cd "$QA_ROOT" && node -p "require('$1/package.json').version"); }

# Instala las dependencias del producto una sola vez por job (todas las fases comparten node_modules).
qa_npm_ci() {
  if [[ ! -f "$QA_ROOT/package-lock.json" ]]; then
    qa_err "falta package-lock.json: no se pueden instalar las dependencias de forma reproducible"
    return 1
  fi
  local stamp="$QA_ROOT/node_modules/.qa-npm-ci.sha" want
  want="$(sha256sum "$QA_ROOT/package-lock.json" | cut -d' ' -f1)"
  if [[ -f "$stamp" && "$(cat "$stamp")" == "$want" ]]; then
    return 0
  fi
  (cd "$QA_ROOT" && npm ci --no-audit --no-fund) >&2 || return 1
  echo "$want" > "$stamp"
}

# qa_tool_install NOMBRE paquete@versión...: instala herramientas aisladas en QA_TOOLS_DIR/NOMBRE.
qa_tool_install() {
  local name="$1"; shift
  local dir="$QA_TOOLS_DIR/$name" want
  want="$(printf '%s\n' "$@" | sha256sum | cut -d' ' -f1)"
  if [[ -f "$dir/.qa-stamp" && "$(cat "$dir/.qa-stamp")" == "$want" ]]; then
    echo "$dir"; return 0
  fi
  rm -rf "$dir"; mkdir -p "$dir"
  echo '{"name":"qa-tools","private":true}' > "$dir/package.json"
  npm install --prefix "$dir" --no-audit --no-fund --loglevel=error --save-exact "$@" >&2 || return 1
  echo "$want" > "$dir/.qa-stamp"
  echo "$dir"
}

# qa_py_tool NOMBRE paquete==versión: instala una herramienta Python aislada (venv) e imprime su bin/.
qa_py_tool() {
  local name="$1" spec="$2" dir="$QA_TOOLS_DIR/py-$1"
  if [[ ! -f "$dir/.qa-stamp" || "$(cat "$dir/.qa-stamp")" != "$spec" ]]; then
    rm -rf "$dir"
    python3 -m venv "$dir" >&2 || return 1
    "$dir/bin/pip" install --quiet --disable-pip-version-check "$spec" >&2 || return 1
    echo "$spec" > "$dir/.qa-stamp"
  fi
  echo "$dir/bin"
}

# qa_bin_download NOMBRE URL [miembro-del-tar]: descarga un binario fijado a QA_TOOLS_DIR/bin.
qa_bin_download() {
  local name="$1" url="$2" member="${3:-}"
  local bin="$QA_TOOLS_DIR/bin/$name" dl
  mkdir -p "$QA_TOOLS_DIR/bin"
  if [[ -x "$bin" ]]; then echo "$bin"; return 0; fi
  dl="$(mktemp -d "$QA_TOOLS_DIR/dl.XXXXXX")"
  curl -fsSL --retry 3 -o "$dl/pkg" "$url" || return 1
  if [[ -n "$member" ]]; then
    tar -xzf "$dl/pkg" -C "$dl" || return 1
    mv "$dl/$member" "$bin" || return 1
  else
    mv "$dl/pkg" "$bin" || return 1
  fi
  chmod +x "$bin"
  rm -rf "$dl"
  echo "$bin"
}

# Referencia del "código nuevo": la rama destino del PR (dev o main).
qa_base_ref() {
  local cand
  for cand in ${QA_BASE_REF:-} ${GITHUB_BASE_REF:+origin/$GITHUB_BASE_REF} ${GITHUB_BASE_REF:-} origin/dev dev origin/main main; do
    if git rev-parse --verify --quiet "${cand}^{commit}" >/dev/null; then
      echo "$cand"; return 0
    fi
  done
  return 1
}

qa_merge_base() {
  local ref
  ref="$(qa_base_ref)" || { qa_err "no hay rama base con la que comparar"; return 1; }
  git merge-base HEAD "$ref"
}

# Ficheros versionados de código TypeScript/JavaScript del producto (sin qa/, artefactos ni generados).
qa_code_files() {
  git ls-files -- '*.ts' '*.tsx' '*.mts' '*.cts' '*.js' '*.jsx' '*.mjs' '*.cjs' \
    | grep -vE '^(qa/|\.github/|dist/|build/|coverage/|reports/|metrics/)' \
    | grep -vE '(^|/)node_modules/|(^|/)(generated|__generated__)/|\.gen\.[cm]?[jt]sx?$|\.generated\.[cm]?[jt]sx?$|\.d\.[cm]?ts$' || true
}

qa_wait_http() {
  local url="$1" tries="${2:-60}" i
  for ((i = 0; i < tries; i++)); do
    if curl -fsS -o /dev/null "$url" 2>/dev/null; then return 0; fi
    sleep 1
  done
  qa_err "no responde ${url}"
  return 1
}

qa_free_port() { python3 -I -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()'; }

# qa_build_app DIRECTORIO_REPO: construye la web estática con qa/publish.json (igual que el despliegue).
# Imprime la ruta absoluta del directorio publicado.
qa_build_app() {
  local repo="$1" build dir
  [[ -f "$repo/qa/publish.json" ]] || { qa_err "falta qa/publish.json en $repo"; return 1; }
  [[ -f "$repo/package.json" ]] || { qa_warn "no hay package.json en $repo: no hay app que construir"; return 1; }
  build="$(qa_py publish-field --file "$repo/qa/publish.json" --field build)" || return 1
  dir="$(qa_py publish-field --file "$repo/qa/publish.json" --field dir)" || return 1
  (cd "$repo" && bash -euo pipefail -c "$build") >&2 || { qa_err "la construcción de la app ha fallado"; return 1; }
  [[ -f "$repo/$dir/index.html" ]] || { qa_err "la construcción no deja $dir/index.html"; return 1; }
  (cd "$repo/$dir" && pwd)
}

# qa_serve_app DIR_PUBLICADO PUERTO: sirve la app efímera (estática, SPA con vuelta a index.html)
# en la misma ruta base con la que se construyó. Imprime la URL de la app. Se para al acabar la fase.
qa_serve_app() {
  local dist="$1" port="$2" tools base www
  tools="$(qa_tool_install serve "serve@${QA_V_SERVE}")" || return 1
  base="${QA_APP_BASE:-$(qa_py detect-base --dist "$dist")}" || return 1
  www="$(mktemp -d "$QA_TMP/www.XXXXXX")" || return 1
  qa_py serve-config --dist "$dist" --base "$base" --www "$www" > "$www.serve.json" || return 1
  "$tools/node_modules/.bin/serve" --no-clipboard --no-port-switching --no-request-logging \
    --config "$www.serve.json" -l "tcp://127.0.0.1:${port}" "$www" >"$QA_REPORTS/serve-${port}.log" 2>&1 &
  QA_BG_PIDS+=("$!")
  echo "$!" >> "$QA_TMP/bg.pids"
  qa_wait_http "http://127.0.0.1:${port}${base}" 60 || return 1
  echo "http://127.0.0.1:${port}${base}"
}

# Arranca la app efímera de esta rama (o usa QA_APP_URL si la CI ya la ha desplegado) y deja su URL
# en QA_APP. Debe llamarse desde la fase (no dentro de qa_step) para que el servidor siga vivo.
qa_start_app() {
  QA_APP=""
  if [[ -n "${QA_APP_URL:-}" ]]; then QA_APP="$QA_APP_URL"; return 0; fi
  qa_has_product || { qa_warn "el producto aún no tiene app (no hay package.json)"; return 1; }
  qa_npm_ci || return 1
  local dist port
  dist="$(qa_build_app "$QA_ROOT")" || return 1
  port="$(qa_free_port)"
  QA_APP="$(qa_serve_app "$dist" "$port")" || return 1
  qa_log "app efímera en ${QA_APP}"
}

# Chrome/Chromium para Lighthouse y Playwright del harness: el del sistema o el de Playwright.
qa_chromium() {
  local c tools
  for c in "${CHROME_PATH:-}" google-chrome google-chrome-stable chromium chromium-browser; do
    [[ -z "$c" ]] && continue
    if command -v "$c" >/dev/null 2>&1; then command -v "$c"; return 0; fi
  done
  tools="$(qa_tool_install chromium "playwright@${QA_V_PLAYWRIGHT_TOOLS}")" || return 1
  # --with-deps instala las librerías del sistema (sudo en la CI); sin permisos, solo el navegador.
  PLAYWRIGHT_BROWSERS_PATH="$QA_TOOLS_DIR/ms-playwright" "$tools/node_modules/.bin/playwright" install --with-deps chromium >&2 </dev/null \
    || PLAYWRIGHT_BROWSERS_PATH="$QA_TOOLS_DIR/ms-playwright" "$tools/node_modules/.bin/playwright" install chromium >&2 \
    || return 1
  PLAYWRIGHT_BROWSERS_PATH="$QA_TOOLS_DIR/ms-playwright" node -e \
    "process.stdout.write(require(process.argv[1]).chromium.executablePath())" "$tools/node_modules/playwright"
}
