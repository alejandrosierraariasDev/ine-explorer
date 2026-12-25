import { grabadasPob } from '../src/grabado.js';
import type { Fixtures } from './fixtures-type.js';

// FACT-76: respuestas grabadas del MCP real del INE para la población residente por sexo y edad simple (Estadística
// Continua de Población, tabla 56934, 25-12-2026): el último periodo (1 de enero de 2026) y el primer año (1971, dos
// fechas). Los tests las modifican para simular otras respuestas.

/** Grupos que salen de las respuestas grabadas: de 5 en 5 años hasta el grupo abierto «85 y más años» del INE. */
export const ETIQUETAS_GRABADAS = [...Array.from({ length: 17 }, (_, i) => `${String(i * 5)}-${String(i * 5 + 4)}`), '85+'];

/** Primer y último año de las respuestas grabadas. */
export const ANIOS_GRABADOS = [1971, 2026];

export function poblacionFixtures(): Fixtures {
  return grabadasPob() as Fixtures;
}
