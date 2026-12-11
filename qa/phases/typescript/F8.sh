#!/usr/bin/env bash
# F8 — El preset de calidad aprobado para TypeScript no asigna ninguna herramienta a F8 (ni en dev ni en main).
# La fase existe porque qa/run-phases.sh exige F1…F8. No mide nada y por eso no escribe ninguna métrica:
# metrics/F8-typescript.json queda vacío ({}). Lo que se exige a la release (aceptación del PO, criterios
# del item) lo aporta la fábrica.
set -euo pipefail
# shellcheck source=lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
qa_phase_init F8
qa_log "el preset no define herramientas para F8: sin métricas"
