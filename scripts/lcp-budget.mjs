// Uso: npm run check:lcp -- <informe.json | carpeta con lhr-*.json>
//   (sin argumento usa LIGHTHOUSE_REPORT y, si no está, .lighthouseci). Lighthouse en perfil móvil, portada.
// Muestra el LCP en segundos en el registro y sale con 1 si supera el presupuesto de 2,5 s (estrictamente mayor).
import { lcpInputPath, runLcpCheck } from '../src/lcp-budget.ts';

process.exitCode = runLcpCheck(lcpInputPath(process.argv, process.env), console);
