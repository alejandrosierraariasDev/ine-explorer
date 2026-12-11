#!/usr/bin/env bash
# F1 — Análisis estático, seguridad de código y dependencias (preset TypeScript).
# Herramientas: eslint + tsc, complejidad (eslint + sonarjs), npm audit, dependency-cruiser, opengrep,
# betterleaks, jscpd, SBOM CycloneDX y licencias.
# Métricas: lint_errors, max_cyclomatic_complexity, max_cognitive_complexity, vulnerabilities_high_critical,
# architecture_violations, secrets_found, duplication_ratio, sbom_generated, license_violations.
set -euo pipefail
# shellcheck source=lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
qa_phase_init F1

lint_tools() {
  qa_tool_install eslint "eslint@${QA_V_ESLINT}" "@eslint/js@${QA_V_ESLINT_JS}" \
    "typescript-eslint@${QA_V_TS_ESLINT}" "eslint-plugin-sonarjs@${QA_V_SONARJS}" \
    "typescript@${QA_V_TS_FOR_LINT}" "globals@${QA_V_GLOBALS}"
}

# Ejecuta ESLint del harness sobre el código versionado. $1 = lint|measure, $2 = informe JSON.
run_eslint() {
  local mode="$1" out="$2" tools files
  tools="$(lint_tools)"
  cp "$QA_HERE/eslint.qa.config.mjs" "$tools/eslint.config.mjs"
  files="$QA_TMP/eslint-files.txt"
  qa_code_files > "$files"
  [[ -s "$files" ]] || { qa_warn "no hay código TypeScript/JavaScript que analizar"; return 1; }
  local -a list
  mapfile -t list < "$files"
  set +e
  # --no-inline-config: los comentarios eslint-disable del código no pueden ocultar avisos.
  QA_ESLINT_MODE="$mode" "$tools/node_modules/.bin/eslint" \
    --config "$tools/eslint.config.mjs" --no-inline-config --no-warn-ignored \
    --format json --output-file "$out" "${list[@]}"
  local rc=$?
  set -e
  # 0 = limpio, 1 = hay avisos/errores (medidos); 2 = ESLint no ha podido ejecutarse.
  [[ $rc -le 1 && -s "$out" ]] || { qa_err "ESLint no ha podido ejecutarse (código $rc)"; return 1; }
}

# tsc con strict + noUncheckedIndexedAccess sobre cada proyecto (sigue las referencias de tsconfig.json).
run_tsc() {
  local out="$1" tools tsc projects p
  [[ -f tsconfig.json ]] || { qa_err "no hay tsconfig.json"; return 1; }
  tools="$(lint_tools)"
  if [[ -x node_modules/.bin/tsc ]]; then tsc="node_modules/.bin/tsc"; else tsc="$tools/node_modules/.bin/tsc"; fi
  projects="$(node -e '
    const ts = require(process.argv[1]); const path = require("path");
    const seen = new Set(); const out = [];
    const visit = (file) => {
      file = path.resolve(file);
      if (seen.has(file)) return; seen.add(file);
      const { config, error } = ts.readConfigFile(file, ts.sys.readFile);
      if (error) throw new Error(ts.flattenDiagnosticMessageText(error.messageText, "\n"));
      const refs = (config.references || []).map((r) => {
        const p = path.resolve(path.dirname(file), r.path);
        return ts.sys.directoryExists(p) ? path.join(p, "tsconfig.json") : p;
      });
      const solutionOnly = Array.isArray(config.files) && config.files.length === 0 && !config.include;
      if (!solutionOnly) out.push(path.relative(process.cwd(), file));
      refs.forEach(visit);
    };
    visit("tsconfig.json");
    console.log(out.join("\n"));
  ' "$tools/node_modules/typescript")"
  [[ -n "$projects" ]] || { qa_err "tsconfig.json no define ningún proyecto"; return 1; }
  : > "$out"
  while IFS= read -r p; do
    qa_log "tsc -p $p --strict --noUncheckedIndexedAccess"
    "$tsc" --noEmit -p "$p" --strict --noUncheckedIndexedAccess --pretty false >> "$out" 2>&1 || true
  done <<< "$projects"
  if grep -qE '^error TS(5[0-9]{3}|6[0-9]{3})' "$out"; then
    # Errores de configuración/opciones: tsc no ha comprobado el código.
    qa_err "tsc no ha podido comprobar el proyecto"; cat "$out" >&2; return 1
  fi
}

step_lint() {
  local eslint_out="$QA_REPORTS/eslint.json" tsc_out="$QA_REPORTS/tsc.log" e t
  run_eslint lint "$eslint_out"
  run_tsc "$tsc_out"
  e="$(qa_py eslint-count --report "$eslint_out")"
  t="$(qa_py tsc-count --log "$tsc_out")"
  qa_log "ESLint: $e errores/avisos; tsc: $t errores"
  qa_metric lint_errors "$((e + t))"
}

step_complexity() {
  local out="$QA_REPORTS/eslint-complexity.json"
  run_eslint measure "$out"
  qa_py eslint-max --report "$out" --rule complexity --regex 'complexity of (\d+)' \
    --metric max_cyclomatic_complexity > "$QA_TMP/cc.tsv"
  qa_py eslint-max --report "$out" --rule sonarjs/cognitive-complexity --regex 'Complexity from (\d+)' \
    --metric max_cognitive_complexity > "$QA_TMP/cog.tsv"
  qa_metrics_from "$QA_TMP/cc.tsv"
  qa_metrics_from "$QA_TMP/cog.tsv"
}

# Alta/crítica, y media con arreglo disponible. Deja el recuento en $QA_TMP/vuln-audit.
step_npm_audit() {
  local out="$QA_REPORTS/npm-audit.json"
  npm audit --json > "$out" 2> "$QA_REPORTS/npm-audit.stderr" || true
  qa_py npm-audit --report "$out" > "$QA_TMP/vuln-audit"
}

# opengrep con owasp-top-ten + typescript; cuentan los hallazgos de severidad ERROR. Deja $QA_TMP/vuln-sast.
step_opengrep() {
  local bin src out="$QA_REPORTS/opengrep.json"
  bin="$(qa_bin_download opengrep \
    "https://github.com/opengrep/opengrep/releases/download/v${QA_V_OPENGREP}/opengrep_linux_x86")"
  # Copia de los ficheros versionados (sin qa/): los .semgrepignore del producto no pueden excluir código.
  src="$QA_TMP/sast-src"
  mkdir -p "$src"
  git ls-files -z | grep -zvE '^qa/' | xargs -0 -r cp --parents -t "$src" 2>/dev/null || true
  find "$src" -name '.semgrepignore' -delete
  # Sin "nosem": un comentario en el código no puede ocultar un hallazgo.
  set +e
  "$bin" scan --config p/owasp-top-ten --config p/typescript --disable-nosem --no-git-ignore \
    --json-output="$out" --quiet "$src" > /dev/null 2> "$QA_REPORTS/opengrep.stderr"
  local rc=$?
  set -e
  [[ -s "$out" ]] || { qa_err "opengrep no ha dejado informe (código $rc)"; return 1; }
  qa_py opengrep-count --report "$out" --severity ERROR > "$QA_TMP/vuln-sast"
}

step_vulnerabilities() {
  # Una sola métrica para código y dependencias: solo se escribe si se han medido las dos fuentes.
  if [[ -s "$QA_TMP/vuln-audit" && -s "$QA_TMP/vuln-sast" ]]; then
    qa_metric vulnerabilities_high_critical "$(( $(cat "$QA_TMP/vuln-audit") + $(cat "$QA_TMP/vuln-sast") ))"
  else
    qa_err "vulnerabilities_high_critical sin medir: falta npm audit u opengrep"
    return 1
  fi
}

# Historial completo de la rama; sin ficheros de exclusión del producto ni comentarios de "allow".
step_secrets() {
  local bin out="$QA_REPORTS/betterleaks.json" tgz="betterleaks_${QA_V_BETTERLEAKS}_linux_x64.tar.gz"
  bin="$(qa_bin_download betterleaks \
    "https://github.com/betterleaks/betterleaks/releases/download/v${QA_V_BETTERLEAKS}/${tgz}" betterleaks)"
  "$bin" git --no-banner --log-opts="--full-history HEAD" --gitleaks-ignore-path "$QA_HERE" \
    --ignore-gitleaks-allow --redact --exit-code 0 --report-format json --report-path "$out" "$QA_ROOT"
  qa_py betterleaks-count --report "$out" > "$QA_TMP/secrets.tsv"
  qa_metrics_from "$QA_TMP/secrets.tsv"
}

step_architecture() {
  local tools out="$QA_REPORTS/dependency-cruiser.json" target=src
  tools="$(qa_tool_install depcruise "dependency-cruiser@${QA_V_DEPCRUISE}" "typescript@${QA_V_TS_FOR_LINT}")"
  [[ -d src ]] || target="."
  set +e
  "$tools/node_modules/.bin/depcruise" --config "$QA_HERE/depcruise.qa.cjs" --output-type json \
    --output-to "$out" "$target"
  local rc=$?
  set -e
  [[ -s "$out" ]] || { qa_err "dependency-cruiser no ha dejado informe (código $rc)"; return 1; }
  qa_py depcruise-count --report "$out" > "$QA_TMP/arch.tsv"
  qa_metrics_from "$QA_TMP/arch.tsv"
}

step_duplication() {
  local tools files="$QA_TMP/cpd-files.txt"
  tools="$(qa_tool_install jscpd "jscpd@${QA_V_JSCPD}")"
  # Código entregado: sin tests ni ficheros de configuración.
  qa_code_files | grep -vE '(^|/)(__tests__|__mocks__|tests?|e2e)/|\.(test|spec)\.[cm]?[jt]sx?$|(^|/)[^/]+\.config\.[cm]?[jt]s$' \
    > "$files" || true
  [[ -s "$files" ]] || { qa_warn "no hay código entregado que analizar"; return 1; }
  local -a list
  mapfile -t list < "$files"
  "$tools/node_modules/.bin/jscpd" --silent --min-tokens 50 --mode strict \
    --reporters json --output "$QA_REPORTS/jscpd" "${list[@]}" > /dev/null
  qa_py jscpd-ratio --report "$QA_REPORTS/jscpd/jscpd-report.json" > "$QA_TMP/dup.tsv"
  qa_metrics_from "$QA_TMP/dup.tsv"
}

step_sbom() {
  local tools out="$QA_REPORTS/sbom.cdx.json"
  tools="$(qa_tool_install cyclonedx "@cyclonedx/cyclonedx-npm@${QA_V_CYCLONEDX}")"
  "$tools/node_modules/.bin/cyclonedx-npm" --output-format JSON --output-file "$out" \
    --spec-version 1.6 || qa_err "cyclonedx-npm ha fallado"
  qa_py sbom-check --sbom "$out" > "$QA_TMP/sbom.tsv"
  qa_metrics_from "$QA_TMP/sbom.tsv"
}

step_licenses() {
  npm query .prod > "$QA_TMP/prod.json"
  npm query .dev > "$QA_TMP/dev.json"
  qa_py licenses --prod "$QA_TMP/prod.json" --dev "$QA_TMP/dev.json" \
    --approvals "$QA_HERE/license-approvals.json" --report "$QA_REPORTS/licenses.json" > "$QA_TMP/lic.tsv"
  qa_metrics_from "$QA_TMP/lic.tsv"
}

# Los secretos se buscan siempre (también en un repositorio sin código).
qa_step "secretos (betterleaks, historial de la rama)" step_secrets

if ! qa_has_product; then
  qa_warn "el producto aún no tiene código TypeScript (no hay package.json): el resto de F1 no mide"
  exit 0
fi

qa_step "dependencias del producto (npm ci)" qa_npm_ci
qa_step "lint (eslint recommended-type-checked + sonarjs, tsc strict)" step_lint
qa_step "complejidad (ciclomática y cognitiva)" step_complexity
qa_step "vulnerabilidades de dependencias (npm audit)" step_npm_audit
qa_step "seguridad del código (opengrep)" step_opengrep
qa_step "vulnerabilidades altas/críticas (total)" step_vulnerabilities
qa_step "arquitectura (dependency-cruiser)" step_architecture
qa_step "duplicación (jscpd)" step_duplication
qa_step "SBOM CycloneDX" step_sbom
qa_step "licencias" step_licenses
