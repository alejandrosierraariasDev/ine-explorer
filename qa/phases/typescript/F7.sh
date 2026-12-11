#!/usr/bin/env bash
# F7 — Interfaz de usuario sobre la app efímera (preset TypeScript).
# dev:  Playwright (runner TypeScript) con la suite e2e del producto como regresión completa: reintentos 0,
#       trace retain-on-failure, screenshot only-on-failure, toHaveScreenshot maxDiffPixelRatio 0.01;
#       y barrido de accesibilidad con @axe-core/playwright (wcag2a, wcag2aa, wcag21aa, wcag22aa).
# main: además el humo de interfaz (tests del producto etiquetados @smoke: recorridos críticos).
# La suite del producto navega con rutas relativas a baseURL (la app se sirve en su ruta base de publicación).
# acceptance_criteria_verified_on_app_ratio y ui_smoke_failures son de negocio en qa/gates.json: las aporta la
# fábrica (el filtro de lib.sh no las escribe); la evidencia queda en reports/.
# Métricas: regression_failures, accessibility_serious_violations (+ ui_smoke_failures, ver arriba).
set -euo pipefail
# shellcheck source=lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
qa_phase_init F7

PW_WRAPPER="$QA_ROOT/playwright.qa-harness.config.ts"

product_pw_config() {
  local f
  for f in playwright.config.ts playwright.config.mts playwright.config.cts playwright.config.js \
           playwright.config.mjs playwright.config.cjs; do
    [[ -f "$f" ]] && { echo "$f"; return 0; }
  done
  return 1
}

# Configuración que impone el preset sobre la del producto (también en cada proyecto).
write_wrapper() {
  local cfg="$1" spec
  spec="./${cfg%.*}"
  [[ "$cfg" == *.ts ]] || spec="./${cfg}"
  cat > "$PW_WRAPPER" <<EOF
// Generado por qa/phases/typescript/F7.sh: no editar ni versionar.
import base from '${spec}';

const env = process.env;
const use = { baseURL: env.QA_APP_URL, trace: 'retain-on-failure' as const, screenshot: 'only-on-failure' as const };
const visual = (e: any) => ({ ...(e ?? {}), toHaveScreenshot: { ...(e?.toHaveScreenshot ?? {}), maxDiffPixelRatio: 0.01 } });
const b: any = base;

export default {
  ...b,
  retries: 0,
  webServer: undefined,
  outputDir: env.QA_PW_OUTPUT,
  reporter: [['list'], ['json', { outputFile: env.QA_PW_JSON }], ['junit', { outputFile: env.QA_PW_JUNIT }],
             ['html', { outputFolder: env.QA_PW_HTML, open: 'never' }]],
  use: { ...(b.use ?? {}), ...use },
  expect: visual(b.expect),
  projects: b.projects?.map((p: any) => ({
    ...p, retries: 0, use: { ...(p.use ?? {}), ...use }, ...(p.expect ? { expect: visual(p.expect) } : {}),
  })),
};
EOF
}

# run_suite NOMBRE MÉTRICA [args de playwright]
run_suite() {
  local name="$1" metric="$2"; shift 2
  local out="$QA_REPORTS/playwright-${name}"
  rm -rf "$out"; mkdir -p "$out"
  set +e
  QA_APP_URL="${QA_APP%/}/" QA_PW_OUTPUT="$out/test-results" QA_PW_JSON="$out/results.json" \
    QA_PW_JUNIT="$out/results.xml" QA_PW_HTML="$out/html" \
    node_modules/.bin/playwright test --config "$PW_WRAPPER" --retries=0 --trace=retain-on-failure "$@" >&2
  local rc=$?
  set -e
  [[ -s "$out/results.json" ]] || { qa_err "Playwright (${name}) no ha dejado informe (código ${rc})"; return 1; }
  qa_py playwright --report "$out/results.json" --metric "$metric" > "$QA_TMP/${name}.tsv"
  qa_metrics_from "$QA_TMP/${name}.tsv"
}

step_browsers() {
  node_modules/.bin/playwright install --with-deps </dev/null >&2 || node_modules/.bin/playwright install >&2
}

step_regression() {
  run_suite regression regression_failures
}

step_smoke() {
  # Recorridos críticos: tests del producto etiquetados @smoke.
  node_modules/.bin/playwright test --config "$PW_WRAPPER" --list --grep @smoke 2>/dev/null \
    | grep -qE '@smoke' || { qa_err "el producto no tiene tests @smoke (recorridos críticos)"; return 1; }
  run_suite smoke ui_smoke_failures --grep @smoke
}

step_a11y() {
  local tools out="$QA_REPORTS/axe.json"
  tools="$(qa_tool_install a11y "@playwright/test@${QA_V_PLAYWRIGHT_TOOLS}" "@axe-core/playwright@${QA_V_AXE}")"
  cp "$QA_HERE/a11y.qa.spec.mjs" "$tools/a11y.qa.spec.mjs"
  cat > "$tools/playwright.config.mjs" <<'EOF'
export default { testDir: '.', testMatch: 'a11y.qa.spec.mjs', retries: 0, workers: 1, reporter: 'list',
  use: { browserName: 'chromium', headless: true } };
EOF
  export PLAYWRIGHT_BROWSERS_PATH="$QA_TOOLS_DIR/ms-playwright"
  "$tools/node_modules/.bin/playwright" install --with-deps chromium </dev/null >&2 \
    || "$tools/node_modules/.bin/playwright" install chromium >&2
  rm -f "$out"
  (cd "$tools" && QA_APP_URL="${QA_APP%/}/" QA_A11Y_OUT="$out" \
    node_modules/.bin/playwright test --config playwright.config.mjs) >&2 || true
  [[ -s "$out" ]] || { qa_err "el barrido de accesibilidad no ha dejado resultados"; return 1; }
  qa_py axe --report "$out" > "$QA_TMP/axe.tsv"
  qa_metrics_from "$QA_TMP/axe.tsv"
}

# El servidor de la app debe vivir durante toda la fase: se arranca fuera de qa_step.
if ! qa_start_app; then
  qa_warn "el producto aún no tiene interfaz desplegable: F7 no escribe métricas"
  exit 0
fi

qa_step "accesibilidad (@axe-core/playwright, WCAG 2.2 AA)" step_a11y

if PW_CONFIG="$(product_pw_config)" && qa_has_node_pkg @playwright/test; then
  QA_CLEANUP_FILES+=("$PW_WRAPPER")
  write_wrapper "$PW_CONFIG"
  qa_step "navegadores de Playwright" step_browsers
  qa_step "regresión completa de interfaz (Playwright)" step_regression
  if qa_main_tool_wanted ui_smoke_failures; then
    qa_step "humo de interfaz (Playwright @smoke)" step_smoke
  fi
else
  qa_warn "el producto aún no tiene suite Playwright (playwright.config.* + @playwright/test): regression_failures sin medir"
fi
