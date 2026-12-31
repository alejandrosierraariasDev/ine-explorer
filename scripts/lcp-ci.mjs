// Último paso de `npm run build`: en el workflow de entrega (pages) mide el LCP de la portada con Lighthouse
// en perfil móvil, lo muestra en segundos y sale con 1 si supera el presupuesto de 2,5 s (no se despliega).
import { spawnSync } from 'node:child_process';
import { runLcpCheck } from '../src/lcp-budget.ts';
import { runLcpCi } from '../src/lcp-ci.ts';

const run = (cmd, args, cwd) => spawnSync(cmd, args, { cwd, stdio: 'inherit' }).status ?? 1;

process.exitCode = runLcpCi({ env: process.env, distDir: 'dist', run, out: console, check: runLcpCheck });
