#!/usr/bin/env python3
"""Analizadores del harness TypeScript (solo biblioteca estándar).

Cada subcomando lee la salida de una herramienta y escribe "métrica<TAB>valor" (o un dato auxiliar)
por la salida estándar. Si la salida de la herramienta no permite medir, sale con código != 0 y no
imprime la métrica: nunca se inventa un valor.
"""

from __future__ import annotations

import argparse
import glob
import json
import os
import re
import statistics
import subprocess
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path
from typing import Any

FACTORY_CATEGORIES = {"business", "integrity"}  # las mide la fábrica, no el harness


def fail(msg: str) -> None:
    print(f"qa_tools: {msg}", file=sys.stderr)
    sys.exit(1)


def emit(name: str, value: float) -> None:
    if isinstance(value, float):
        value = round(value, 6)
    print(f"{name}\t{value}")


def load_json(path: str) -> Any:
    try:
        with open(path, encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, json.JSONDecodeError) as exc:
        fail(f"no se puede leer {path}: {exc}")


def root() -> Path:
    return Path(os.environ.get("QA_ROOT", os.getcwd())).resolve()


def rel(path: str) -> str:
    p = Path(path)
    if not p.is_absolute():
        p = root() / p
    try:
        return p.resolve().relative_to(root()).as_posix()
    except ValueError:
        return p.as_posix()


# --------------------------------------------------------------------------------------------- plan
def cmd_write_metrics(a: argparse.Namespace) -> None:
    plan = load_json(a.gates) if os.path.exists(a.gates) else {"gates": []}
    category = {g["name"]: g.get("category") for g in plan.get("gates", [])}
    out: dict[str, float] = {}
    with open(a.input, encoding="utf-8") as fh:
        for line in fh:
            if not line.strip():
                continue
            name, value = line.rstrip("\n").split("\t", 1)
            v = float(value)
            if category.get(name) in FACTORY_CATEGORIES:
                print(f"qa_tools: {name} es de categoría {category[name]}: la aporta la fábrica", file=sys.stderr)
                continue
            if name in out and out[name] != v:
                fail(f"{name} medida dos veces con valores distintos ({out[name]} y {v})")
            out[name] = int(v) if v.is_integer() and "." not in value and "e" not in value.lower() else v
    os.makedirs(os.path.dirname(a.output) or ".", exist_ok=True)
    with open(a.output, "w", encoding="utf-8") as fh:
        json.dump(dict(sorted(out.items())), fh, indent=2)
        fh.write("\n")
    print(f"qa_tools: {a.output}: {len(out)} métricas", file=sys.stderr)


def cmd_gate_required(a: argparse.Namespace) -> None:
    plan = load_json(a.gates)
    wanted = {"dev"} if a.stage == "dev" else {"dev", "main"}
    required = {g["name"] for g in plan.get("gates", []) if g.get("stage") in wanted}
    sys.exit(0 if required.intersection(a.metrics) else 1)


def cmd_publish_field(a: argparse.Namespace) -> None:
    data = load_json(a.file)
    if a.field not in data or not isinstance(data[a.field], str):
        fail(f"{a.file} no define '{a.field}'")
    print(data[a.field])


# ---------------------------------------------------------------------------------------------- app
def cmd_detect_base(a: argparse.Namespace) -> None:
    """Ruta base de la build: prefijo de las URL absolutas de index.html que no existe en dist."""
    dist = Path(a.dist)
    html = (dist / "index.html").read_text(encoding="utf-8", errors="replace")
    for url in re.findall(r'(?:src|href)\s*=\s*["\'](/[^"\'?#]*)', html):
        if url.startswith("//"):
            continue
        parts = [p for p in url.split("/") if p]
        for i in range(len(parts)):
            if (dist.joinpath(*parts[i:])).is_file():
                print("/" + "".join(p + "/" for p in parts[:i]))
                return
    print("/")


def cmd_serve_config(a: argparse.Namespace) -> None:
    base = "/" + a.base.strip("/") + "/" if a.base.strip("/") else "/"
    www = Path(a.www)
    target = www.joinpath(*[p for p in base.split("/") if p]) if base != "/" else None
    if target is None:
        for item in Path(a.dist).iterdir():
            (www / item.name).symlink_to(item.resolve())
    else:
        target.parent.mkdir(parents=True, exist_ok=True)
        target.symlink_to(Path(a.dist).resolve(), target_is_directory=True)
    cfg = {
        "public": str(www),
        "symlinks": True,
        "cleanUrls": False,
        "rewrites": [{"source": f"{base}**", "destination": f"{base}index.html"}],
    }
    print(json.dumps(cfg))


# ------------------------------------------------------------------------------------------------ F1
def cmd_eslint_count(a: argparse.Namespace) -> None:
    data = load_json(a.report)
    total = sum(int(f.get("errorCount", 0)) + int(f.get("warningCount", 0)) for f in data)
    print(total)


def cmd_eslint_max(a: argparse.Namespace) -> None:
    data = load_json(a.report)
    rx = re.compile(a.regex)
    best = 0
    seen = 0
    for f in data:
        for m in f.get("messages", []):
            if m.get("fatal"):
                fail(f"{f.get('filePath')}: no se puede analizar ({m.get('message')})")
            if m.get("ruleId") != a.rule:
                continue
            hit = rx.search(m.get("message", ""))
            if not hit:
                fail(f"mensaje de {a.rule} sin número: {m.get('message')}")
            seen += 1
            best = max(best, int(hit.group(1)))
    print(f"qa_tools: {a.rule}: {seen} funciones medidas, máximo {best}", file=sys.stderr)
    emit(a.metric, best)


def cmd_tsc_count(a: argparse.Namespace) -> None:
    text = Path(a.log).read_text(encoding="utf-8", errors="replace")
    print(len(re.findall(r"error TS\d+", text)))


def cmd_npm_audit(a: argparse.Namespace) -> None:
    data = load_json(a.report)
    vulns = data.get("vulnerabilities")
    if not isinstance(vulns, dict) or "error" in data:
        fail(f"npm audit sin resultado utilizable: {data.get('error')}")
    hits = []
    for name, v in vulns.items():
        sev = v.get("severity")
        if sev in ("high", "critical") or (sev == "moderate" and v.get("fixAvailable")):
            hits.append(f"{name} ({sev})")
    print(f"qa_tools: npm audit: {len(hits)} bloqueantes {hits}", file=sys.stderr)
    print(len(hits))


def cmd_opengrep_count(a: argparse.Namespace) -> None:
    data = load_json(a.report)
    if "results" not in data:
        fail("informe de opengrep sin 'results'")
    errors = [e for e in data.get("errors", []) if e.get("level") == "error"]
    if errors:
        fail(f"opengrep terminó con errores: {[e.get('message', '')[:200] for e in errors]}")
    hits = [r for r in data["results"] if r.get("extra", {}).get("severity") == a.severity]
    for r in hits:
        print(f"qa_tools: {r.get('check_id')} {r.get('path')}:{r.get('start', {}).get('line')}", file=sys.stderr)
    print(len(hits))


def cmd_betterleaks_count(a: argparse.Namespace) -> None:
    data = load_json(a.report)
    if not isinstance(data, list):
        fail("informe de betterleaks inesperado")
    for f in data:
        print(f"qa_tools: secreto {f.get('RuleID')} en {f.get('File')}:{f.get('StartLine')} "
              f"(commit {str(f.get('Commit', ''))[:12]})", file=sys.stderr)  # fmt: skip
    emit("secrets_found", len(data))


def cmd_depcruise_count(a: argparse.Namespace) -> None:
    data = load_json(a.report)
    summary = data.get("summary")
    if not isinstance(summary, dict):
        fail("informe de dependency-cruiser sin 'summary'")
    for v in summary.get("violations", []):
        print(f"qa_tools: {v.get('rule', {}).get('name')}: {v.get('from')} -> {v.get('to')}", file=sys.stderr)
    emit("architecture_violations", int(summary.get("error", 0)) + int(summary.get("warn", 0)))


def cmd_jscpd_ratio(a: argparse.Namespace) -> None:
    data = load_json(a.report)
    total = data.get("statistics", {}).get("total")
    if not total or not total.get("lines"):
        fail("jscpd no ha analizado ninguna línea")
    emit("duplication_ratio", total["duplicatedLines"] / total["lines"])


def cmd_sbom_check(a: argparse.Namespace) -> None:
    ok = False
    if os.path.exists(a.sbom):
        try:
            data = load_json(a.sbom)
            ok = data.get("bomFormat") == "CycloneDX" and isinstance(data.get("components"), list)
        except SystemExit:
            ok = False
    emit("sbom_generated", 1 if ok else 0)


PERMISSIVE_SHIPPED = re.compile(r"^(MIT|Apache-2\.0|ISC|0BSD|BSD(-[0-9A-Za-z.-]+)?)$")
PERMISSIVE_TEST = re.compile(
    r"^(MIT|MIT-0|Apache-2\.0|ISC|0BSD|BSD(-[0-9A-Za-z.-]+)?|CC0-1\.0|Unlicense|BlueOak-1\.0\.0|"
    r"Python-2\.0|CC-BY-[34]\.0|Zlib|WTFPL|Artistic-2\.0|BSL-1\.0)$"
)
WEAK_COPYLEFT = re.compile(r"^(MPL-[0-9.]+|LGPL-[0-9.]+(-only|-or-later|\+)?)$")


def license_of(pkg: dict[str, Any]) -> str:
    lic = pkg.get("license")
    if isinstance(lic, dict):
        lic = lic.get("type")
    if not lic and isinstance(pkg.get("licenses"), list):
        lic = " OR ".join(str(x.get("type", x) if isinstance(x, dict) else x) for x in pkg["licenses"])
    return str(lic or "UNKNOWN").strip()


def spdx_ok(expr: str, ok_id) -> bool:
    """Evalúa una expresión SPDX simple (OR/AND, paréntesis) con un predicado por identificador."""
    tokens = re.findall(r"\(|\)|\bOR\b|\bAND\b|[^\s()]+", expr)
    pos = 0

    def parse_or() -> bool:
        nonlocal pos
        val = parse_and()
        while pos < len(tokens) and tokens[pos] == "OR":
            pos += 1
            val = parse_and() or val
        return val

    def parse_and() -> bool:
        nonlocal pos
        val = parse_atom()
        while pos < len(tokens) and tokens[pos] == "AND":
            pos += 1
            val = parse_atom() and val
        return val

    def parse_atom() -> bool:
        nonlocal pos
        if pos >= len(tokens):
            return False
        tok = tokens[pos]
        pos += 1
        if tok == "(":
            val = parse_or()
            pos += 1  # ')'
            return val
        tok = re.sub(r"\s+WITH\s+.*$", "", tok)
        return bool(ok_id(tok))

    try:
        result = parse_or()
    except IndexError:
        return False
    return result and pos >= len(tokens)


def cmd_licenses(a: argparse.Namespace) -> None:
    prod = load_json(a.prod)
    dev = load_json(a.dev)
    approvals = load_json(a.approvals) if os.path.exists(a.approvals) else {}
    approved = {str(x) for x in approvals.get("test_only_approved", [])}
    forbidden = {str(x) for x in approvals.get("forbidden_packages", [])}
    violations: list[str] = []
    seen: set[str] = set()
    for pkg in prod:
        if not pkg.get("location"):
            continue
        key = f"{pkg.get('name')}@{pkg.get('version')}"
        if key in seen:
            continue
        seen.add(key)
        lic = license_of(pkg)
        if pkg.get("name") in forbidden:
            violations.append(f"{key}: paquete prohibido")
        elif not spdx_ok(lic, PERMISSIVE_SHIPPED.match):
            violations.append(f"{key}: licencia '{lic}' no permitida en lo entregado")
    for pkg in dev:
        if not pkg.get("location"):
            continue
        key = f"{pkg.get('name')}@{pkg.get('version')}"
        if key in seen:
            continue
        seen.add(key)
        lic = license_of(pkg)
        name = str(pkg.get("name"))

        def test_ok(ident: str, _name: str = name) -> bool:
            if PERMISSIVE_TEST.match(ident):
                return True
            return bool(WEAK_COPYLEFT.match(ident)) and (_name in approved or key in approved)

        if name in forbidden:
            violations.append(f"{key}: paquete prohibido")
        elif not spdx_ok(lic, test_ok):
            violations.append(f"{key}: licencia '{lic}' no permitida en pruebas (o MPL/LGPL sin aprobar)")
    with open(a.report, "w", encoding="utf-8") as fh:
        json.dump({"checked": len(seen), "violations": violations}, fh, indent=2, ensure_ascii=False)
    for v in violations:
        print(f"qa_tools: {v}", file=sys.stderr)
    if not seen:
        print("qa_tools: el producto no tiene dependencias de terceros", file=sys.stderr)
    emit("license_violations", len(violations))


# ------------------------------------------------------------------------------------- diff (nuevo)
def changed_lines(merge_base: str) -> dict[str, set[int]]:
    out = subprocess.run(
        ["git", "diff", "-U0", "--no-color", "--no-ext-diff", "--diff-filter=AMRC", merge_base, "--"],
        cwd=root(), check=True, capture_output=True, text=True,
    ).stdout  # fmt: skip
    files: dict[str, set[int]] = defaultdict(set)
    current = None
    for line in out.splitlines():
        if line.startswith("+++ "):
            current = line[6:] if line.startswith("+++ b/") else None
        elif line.startswith("@@") and current:
            m = re.match(r"@@ -\S+ \+(\d+)(?:,(\d+))? @@", line)
            if m:
                start, count = int(m.group(1)), int(m.group(2) or 1)
                files[current].update(range(start, start + count))
    return files


# ------------------------------------------------------------------------------------------------ F2
def vitest_outcomes(path: str) -> dict[str, str]:
    data = load_json(path)
    outcomes: dict[str, str] = {}
    for suite in data.get("testResults", []):
        file = rel(suite.get("name", "?"))
        tests = suite.get("assertionResults", [])
        if suite.get("status") == "failed" and not any(t.get("status") == "failed" for t in tests):
            outcomes[f"{file} > <fichero>"] = "failed"  # el fichero no carga o falla fuera de un test
        for t in tests:
            status = t.get("status")
            if status in ("passed", "failed"):
                outcomes[f"{file} > {t.get('fullName') or t.get('title')}"] = status
    return outcomes


def cmd_vitest_results(a: argparse.Namespace) -> None:
    runs = [vitest_outcomes(p) for p in a.runs if os.path.exists(p)]
    if not runs or len(runs) < len(a.runs) and a.require_all:
        fail("faltan informes de vitest")
    ids = set().union(*runs)
    executed = [i for i in ids if not i.endswith("<fichero>")]
    if not ids:
        fail("no se ha ejecutado ningún test")
    failed = sorted(i for i in ids if any(r.get(i) == "failed" for r in runs))
    for i in failed:
        print(f"qa_tools: fallo: {i}", file=sys.stderr)
    print(f"qa_tools: {len(executed)} tests en {len(runs)} ejecuciones", file=sys.stderr)
    emit(a.failures_metric, len(failed))
    if a.flaky_metric:
        if len(runs) < len(a.runs):
            fail("no hay las ejecuciones necesarias para medir la inestabilidad")
        flaky = sorted(i for i in ids if len({r.get(i, "missing") for r in runs}) > 1)
        for i in flaky:
            print(f"qa_tools: inestable: {i} -> {[r.get(i, 'no ejecutado') for r in runs]}", file=sys.stderr)
        emit(a.flaky_metric, len(flaky))


def parse_lcov(path: str) -> dict[str, dict[str, Any]]:
    files: dict[str, dict[str, Any]] = {}
    cur: dict[str, Any] | None = None
    with open(path, encoding="utf-8") as fh:
        for raw in fh:
            line = raw.strip()
            if line.startswith("SF:"):
                cur = {"lines": {}, "branches": defaultdict(list)}
                files[rel(line[3:])] = cur
            elif cur is None:
                continue
            elif line.startswith("DA:"):
                ln, hits = line[3:].split(",")[:2]
                cur["lines"][int(ln)] = int(hits)
            elif line.startswith("BRDA:"):
                ln, _blk, _br, taken = line[5:].split(",")
                cur["branches"][int(ln)].append(0 if taken == "-" else int(taken))
    return files


def cmd_coverage(a: argparse.Namespace) -> None:
    summary = load_json(a.summary)
    total = summary.get("total")
    if not total:
        fail("coverage-summary.json sin 'total'")
    if not total["lines"]["total"]:
        fail("la cobertura no ha instrumentado ninguna línea")
    emit("line_coverage_global", total["lines"]["covered"] / total["lines"]["total"])
    b_total = total["branches"]["total"]
    emit("branch_coverage_global", (total["branches"]["covered"] / b_total) if b_total else 1.0)

    if not a.merge_base:
        fail("sin rama base: no se mide el código nuevo ni la cobertura por fichero cambiado")
    per_file = {rel(k): v for k, v in summary.items() if k != "total"}
    changed = changed_lines(a.merge_base)
    violations = []
    for path in sorted(changed):
        if path not in per_file:
            continue
        cov = per_file[path]
        lines = cov["lines"]["covered"] / cov["lines"]["total"] if cov["lines"]["total"] else 1.0
        branches = cov["branches"]["covered"] / cov["branches"]["total"] if cov["branches"]["total"] else 1.0
        if lines < a.per_file or branches < a.per_file:
            violations.append(f"{path}: líneas {lines:.1%}, ramas {branches:.1%}")
    for v in violations:
        print(f"qa_tools: cobertura por fichero < {a.per_file:.0%}: {v}", file=sys.stderr)
    emit("per_file_coverage_violations", len(violations))

    if a.diff_cover and os.path.exists(a.diff_cover):
        dc = load_json(a.diff_cover)
        if "total_percent_covered" not in dc:
            fail("informe de diff-cover sin total_percent_covered")
        print(f"qa_tools: diff-cover: {dc.get('total_num_lines')} líneas nuevas, "
              f"{dc.get('total_num_violations')} sin cubrir", file=sys.stderr)  # fmt: skip
        emit("line_coverage_new_code", float(dc["total_percent_covered"]) / 100)

    lcov = parse_lcov(a.lcov)
    covered = total_br = 0
    for path, lines in changed.items():
        info = lcov.get(path)
        if not info:
            continue
        for ln in lines:
            for taken in info["branches"].get(ln, []):
                total_br += 1
                covered += 1 if taken > 0 else 0
    print(f"qa_tools: ramas en código nuevo: {covered}/{total_br}", file=sys.stderr)
    # Sin ramas nuevas, 0 de 0 sin cubrir: mismo criterio que diff-cover con las líneas.
    emit("branch_coverage_new_code", covered / total_br if total_br else 1.0)


DETECTED = {"Killed", "Timeout"}
UNDETECTED = {"Survived", "NoCoverage"}


def cmd_mutation(a: argparse.Namespace) -> None:
    data = load_json(a.report)
    files = data.get("files")
    if not isinstance(files, dict):
        fail("informe de Stryker sin 'files'")
    changed = changed_lines(a.merge_base) if a.merge_base else {}
    g_det = g_tot = n_det = n_tot = 0
    survivors = []
    for path, info in files.items():
        rpath = rel(path)
        new_lines = changed.get(rpath, set())
        for m in info.get("mutants", []):
            status = m.get("status")
            if status not in DETECTED and status not in UNDETECTED:
                continue
            det = status in DETECTED
            g_tot += 1
            g_det += det
            loc = m.get("location", {})
            span = set(range(loc.get("start", {}).get("line", 0), loc.get("end", {}).get("line", 0) + 1))
            if span & new_lines:
                n_tot += 1
                n_det += det
                if not det:
                    survivors.append(f"{rpath}:{loc.get('start', {}).get('line')} {m.get('mutatorName')} ({status})")
    if not g_tot:
        fail("Stryker no ha generado ningún mutante válido")
    for s in survivors:
        print(f"qa_tools: mutante vivo en código nuevo: {s}", file=sys.stderr)
    print(f"qa_tools: mutación global {g_det}/{g_tot}, código nuevo {n_det}/{n_tot}", file=sys.stderr)
    emit("mutation_score_global", g_det / g_tot)
    if not a.merge_base:
        fail("sin rama base: no se mide la mutación del código nuevo")
    # Sin mutantes en el código nuevo, 0 de 0 vivos: mismo criterio que la cobertura del código nuevo.
    emit("mutation_score_new_code", n_det / n_tot if n_tot else 1.0)


# ------------------------------------------------------------------------------------------------ F3
def cmd_junit_failures(a: argparse.Namespace) -> None:
    total = failures = 0
    for path in a.reports:
        try:
            tree = ET.parse(path)
        except (OSError, ET.ParseError) as exc:
            fail(f"no se puede leer {path}: {exc}")
        for case in tree.getroot().iter("testcase"):
            total += 1
            if case.find("failure") is not None or case.find("error") is not None:
                failures += 1
    if not total:
        fail("los informes JUnit no contienen ningún caso")
    print(f"qa_tools: {failures}/{total} casos fallidos", file=sys.stderr)
    emit(a.metric, failures)


# ------------------------------------------------------------------------------------------------ F4
def cmd_spectral_count(a: argparse.Namespace) -> None:
    data = load_json(a.report)
    if not isinstance(data, list):
        fail("informe de Spectral inesperado")
    hits = [r for r in data if int(r.get("severity", 3)) <= 1]  # 0 error, 1 warn (fail_severity: warn)
    for r in hits:
        print(f"qa_tools: {r.get('code')}: {r.get('message')} ({'.'.join(map(str, r.get('path', [])))})",
              file=sys.stderr)  # fmt: skip
    emit(a.metric, len(hits))


def zap_exceptions(path: str) -> set[str]:
    ignored: set[str] = set()
    if path and os.path.exists(path):
        for line in Path(path).read_text(encoding="utf-8").splitlines():
            parts = line.split("\t")
            if len(parts) >= 2 and not line.startswith("#") and parts[1].strip() == "IGNORE":
                ignored.add(parts[0].strip())
    return ignored


def cmd_zap_count(a: argparse.Namespace) -> None:
    data = load_json(a.report)
    if "site" not in data:
        fail("informe de ZAP sin 'site'")
    ignored = zap_exceptions(a.rules)
    hits = []
    for site in data["site"]:
        for alert in site.get("alerts", []):
            if str(alert.get("pluginid")) in ignored:
                continue
            if int(alert.get("riskcode", 0)) >= 2:  # Medium (2) o High (3)
                hits.append(f"{alert.get('pluginid')} {alert.get('name')} ({alert.get('riskdesc')})")
    for h in hits:
        print(f"qa_tools: ZAP: {h}", file=sys.stderr)
    emit(a.metric, len(hits))


HTTP_VERBS = ("get", "put", "post", "delete", "patch")


def openapi_load(path: str) -> dict[str, Any]:
    if path.endswith(".json"):
        return load_json(path)
    out = subprocess.run(
        ["node", "-e", "const y=require(process.argv[1]);const fs=require('fs');"
         "process.stdout.write(JSON.stringify(y.load(fs.readFileSync(process.argv[2],'utf8'))))",
         os.environ.get("QA_JS_YAML", "js-yaml"), path],
        check=True, capture_output=True, text=True,
    ).stdout  # fmt: skip
    return json.loads(out)


def cmd_idor(a: argparse.Namespace) -> None:
    """Matriz IDOR: cada usuario pide los recursos de los demás; se espera 403/404.

    Fixture (del producto): {"users": [{"name", "role", "tenant", "token_env",
    "resources": {"/ruta/{id}": {"id": "valor"}}}]}. Los tokens llegan por variables de entorno.
    """
    spec = openapi_load(a.spec)
    fixture = load_json(a.fixture)
    users = fixture.get("users", [])
    base = a.base_url.rstrip("/")
    endpoints = []
    for path, item in spec.get("paths", {}).items():
        if "{" not in path:
            continue
        verbs = [v for v in HTTP_VERBS if v in item]
        if not a.full:
            verbs = [v for v in verbs if v == "get"]
        endpoints += [(path, v) for v in verbs]
    if not endpoints:
        fail("la especificación no tiene endpoints con identificador")
    pairs = []
    if a.full:
        pairs = [(u, o) for u in users for o in users if u is not o and
                 (u.get("tenant") != o.get("tenant") or u.get("name") != o.get("name"))]  # fmt: skip
    else:
        by_role: dict[str, list[dict[str, Any]]] = defaultdict(list)
        for u in users:
            by_role[str(u.get("role"))].append(u)
        for role, members in by_role.items():
            if len(members) < 2:
                fail(f"el rol {role} necesita al menos 2 usuarios en la fixture")
            pairs += [(members[0], members[1]), (members[1], members[0])]
    if not pairs:
        fail("la fixture no tiene usuarios suficientes")
    failures = []
    for actor, owner in pairs:
        token = os.environ.get(str(actor.get("token_env", "")), "")
        if not token:
            fail(f"falta el token de {actor.get('name')} ({actor.get('token_env')})")
        for path, verb in endpoints:
            params = owner.get("resources", {}).get(path)
            cell = f"{actor.get('name')} -> {owner.get('name')} {verb.upper()} {path}"
            if not params:
                failures.append(f"{cell}: sin recurso del propietario en la fixture (celda sin verificar)")
                continue
            url = base + re.sub(r"\{(\w+)\}", lambda m, p=params: str(p.get(m.group(1), m.group(0))), path)
            body = b"{}" if verb in ("put", "post", "patch") else None
            req = urllib.request.Request(url, data=body, method=verb.upper(), headers={
                "Authorization": f"Bearer {token}", "Content-Type": "application/json"})  # fmt: skip
            try:
                with urllib.request.urlopen(req, timeout=30) as resp:
                    status = resp.status
            except urllib.error.HTTPError as exc:
                status = exc.code
            except (urllib.error.URLError, TimeoutError) as exc:
                fail(f"{cell}: sin respuesta ({exc})")
            if status not in (403, 404):
                failures.append(f"{cell}: {status}")
    for f in failures:
        print(f"qa_tools: IDOR: {f}", file=sys.stderr)
    emit(a.metric, len(failures))


# ------------------------------------------------------------------------------------------------ F6
def k6_values(path: str, metric: str) -> dict[str, float]:
    data = load_json(path)
    m = data.get("metrics", {}).get(metric)
    if not m:
        fail(f"{path}: k6 no ha registrado {metric}")
    values = m.get("values", m)
    return values


def cmd_k6(a: argparse.Namespace) -> None:
    data = load_json(a.summary)
    reqs = data.get("metrics", {}).get("http_reqs", {})
    count = reqs.get("values", reqs).get("count", 0)
    if not count:
        fail(f"{a.summary}: k6 no ha hecho ninguna petición")
    for spec in a.emit:
        name, metric, stat = spec.split(":", 2)
        values = k6_values(a.summary, metric)
        if stat not in values:
            fail(f"{a.summary}: {metric} no tiene {stat}")
        emit(name, float(values[stat]))


def cmd_k6_ratio(a: argparse.Namespace) -> None:
    """Empeoramiento relativo: actual/referencia - 1 (negativo = mejora)."""
    cur = float(k6_values(a.current, a.metric)[a.stat])
    if a.baseline_summary:
        ref = float(k6_values(a.baseline_summary, a.baseline_metric or a.metric)[a.stat])
    else:
        ref = float(a.baseline_value)
    if ref <= 0:
        fail("referencia de rendimiento no válida")
    print(f"qa_tools: {a.metric} {a.stat}: actual {cur:.2f}, referencia {ref:.2f}", file=sys.stderr)
    emit(a.name, cur / ref - 1)


def cmd_baseline_value(a: argparse.Namespace) -> None:
    if not os.path.exists(a.file):
        fail("no hay referencia")
    data = load_json(a.file)
    if a.metric not in data:
        fail(f"la referencia no tiene {a.metric}")
    print(float(data[a.metric]))


def cmd_lighthouse(a: argparse.Namespace) -> None:
    per_url: dict[str, list[float]] = defaultdict(list)
    for path in glob.glob(os.path.join(a.dir, "lhr-*.json")):
        lhr = load_json(path)
        score = lhr.get("categories", {}).get("performance", {}).get("score")
        if score is None:
            fail(f"{path}: Lighthouse no ha calculado la puntuación de rendimiento ({lhr.get('runtimeError')})")
        per_url[lhr.get("requestedUrl") or lhr.get("finalUrl")].append(float(score))
    if not per_url:
        fail("Lighthouse CI no ha dejado resultados")
    medians = {u: statistics.median(s) for u, s in per_url.items()}
    for u, m in medians.items():
        print(f"qa_tools: Lighthouse rendimiento {u}: mediana {m:.2f} de {per_url[u]}", file=sys.stderr)
    emit("lighthouse_performance_score", min(medians.values()))


# ------------------------------------------------------------------------------------------------ F7
def cmd_playwright(a: argparse.Namespace) -> None:
    data = load_json(a.report)
    errors = data.get("errors", [])
    stats = data.get("stats", {})
    ran = sum(int(stats.get(k, 0)) for k in ("expected", "unexpected", "flaky"))
    if errors and not ran:
        fail(f"Playwright no ha podido ejecutar: {[e.get('message', '')[:300] for e in errors]}")
    if not ran:
        fail("Playwright no ha ejecutado ningún test")
    failures = int(stats.get("unexpected", 0)) + int(stats.get("flaky", 0)) + len(errors)
    print(f"qa_tools: Playwright: {ran} tests, {failures} fallos, {stats.get('skipped', 0)} omitidos",
          file=sys.stderr)  # fmt: skip
    emit(a.metric, failures)


def cmd_axe(a: argparse.Namespace) -> None:
    data = load_json(a.report)
    pages = data.get("pages", [])
    if not pages:
        fail("axe no ha analizado ninguna página")
    if pages[0].get("error"):
        fail(f"axe no ha podido analizar la raíz de la app {pages[0].get('url')}: {pages[0]['error']}")
    count = 0
    for page in pages:
        if page.get("error"):
            # Enlace interno roto o página que no carga: no es una medida de accesibilidad; se deja constancia.
            print(f"qa_tools: aviso: no se ha podido analizar {page.get('url')}: {page['error']}", file=sys.stderr)
            continue
        for v in page.get("violations", []):
            if v.get("impact") in ("serious", "critical"):
                count += len(v.get("nodes", [])) or 1
                print(f"qa_tools: axe {v.get('impact')} {v.get('id')} en {page.get('url')} "
                      f"({len(v.get('nodes', []))} elementos)", file=sys.stderr)  # fmt: skip
    print(f"qa_tools: axe: {sum(1 for p in pages if not p.get('error'))} páginas analizadas", file=sys.stderr)
    emit("accessibility_serious_violations", count)


# -------------------------------------------------------------------------------------------- main
def main() -> None:
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)

    def add(name: str, fn, *args: tuple[str, dict[str, Any]]) -> None:
        p = sub.add_parser(name)
        for flag, kw in args:
            p.add_argument(flag, **kw)
        p.set_defaults(fn=fn)

    req = {"required": True}
    add("write-metrics", cmd_write_metrics, ("--gates", req), ("--input", req), ("--output", req))
    add("gate-required", cmd_gate_required, ("--gates", req), ("--stage", req), ("metrics", {"nargs": "+"}))
    add("publish-field", cmd_publish_field, ("--file", req), ("--field", req))
    add("detect-base", cmd_detect_base, ("--dist", req))
    add("serve-config", cmd_serve_config, ("--dist", req), ("--base", req), ("--www", req))
    add("eslint-count", cmd_eslint_count, ("--report", req))
    add("eslint-max", cmd_eslint_max, ("--report", req), ("--rule", req), ("--regex", req), ("--metric", req))
    add("tsc-count", cmd_tsc_count, ("--log", req))
    add("npm-audit", cmd_npm_audit, ("--report", req))
    add("opengrep-count", cmd_opengrep_count, ("--report", req), ("--severity", {"default": "ERROR"}))
    add("betterleaks-count", cmd_betterleaks_count, ("--report", req))
    add("depcruise-count", cmd_depcruise_count, ("--report", req))
    add("jscpd-ratio", cmd_jscpd_ratio, ("--report", req))
    add("sbom-check", cmd_sbom_check, ("--sbom", req))
    add("licenses", cmd_licenses, ("--prod", req), ("--dev", req), ("--approvals", req), ("--report", req))
    add("vitest-results", cmd_vitest_results, ("--failures-metric", req), ("--flaky-metric", {"default": ""}),
        ("--require-all", {"action": "store_true"}), ("runs", {"nargs": "+"}))  # fmt: skip
    add("coverage", cmd_coverage, ("--summary", req), ("--lcov", req), ("--diff-cover", {"default": ""}),
        ("--merge-base", req), ("--per-file", {"type": float, "default": 0.9}))  # fmt: skip
    add("mutation", cmd_mutation, ("--report", req), ("--merge-base", req))
    add("junit-failures", cmd_junit_failures, ("--metric", req), ("reports", {"nargs": "+"}))
    add("spectral-count", cmd_spectral_count, ("--report", req), ("--metric", req))
    add("zap-count", cmd_zap_count, ("--report", req), ("--rules", {"default": ""}), ("--metric", req))
    add("idor", cmd_idor, ("--spec", req), ("--fixture", req), ("--base-url", req), ("--metric", req),
        ("--full", {"action": "store_true"}))  # fmt: skip
    add("k6", cmd_k6, ("--summary", req), ("--emit", {"action": "append", "default": []}))
    add("k6-ratio", cmd_k6_ratio, ("--current", req), ("--metric", req), ("--stat", req), ("--name", req),
        ("--baseline-summary", {"default": ""}), ("--baseline-metric", {"default": ""}),
        ("--baseline-value", {"default": ""}))  # fmt: skip
    add("baseline-value", cmd_baseline_value, ("--file", req), ("--metric", req))
    add("lighthouse", cmd_lighthouse, ("--dir", req))
    add("playwright", cmd_playwright, ("--report", req), ("--metric", req))
    add("axe", cmd_axe, ("--report", req))
    a = ap.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
