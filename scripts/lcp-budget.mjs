// Uso: node scripts/lcp-budget.mjs <carpeta-con-lhr-*.json>  (Lighthouse en perfil móvil, portada)
// Muestra el LCP en segundos en el registro y sale con 1 si supera el presupuesto de 2,5 s.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { evaluateLcp, lcpMsOf, medianLcpMs, msToSeconds } from '../dist/lcp-budget.js';

const dir = process.argv[2] ?? '.lighthouseci';
const files = readdirSync(dir).filter((f) => /^lhr-.*\.json$/.test(f));
try {
  const ms = medianLcpMs(files.map((f) => lcpMsOf(JSON.parse(readFileSync(join(dir, f), 'utf8')))));
  const v = evaluateLcp(msToSeconds(ms));
  console.log(v.log);
  if (!v.ok) {
    console.error(`::error::${v.message}`);
    process.exit(1);
  }
} catch (e) {
  console.error(`::error::${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
}
