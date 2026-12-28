type Ns = { activeMutant?: string; currentTestId?: string; mutantCoverage?: { static: Record<string, number>; perTest: Record<string, Record<string, number>> } };

/**
 * Bajo mutación (Stryker) el texto de cada función lleva llamadas a sus ayudantes (`stryMutAct_…`, `stryCov_…`), que viven
 * en el módulo y no en la ventana de JSDOM: se las damos ahí, conectadas al mismo espacio de nombres del proceso, para que
 * el script servido funcione igual y cada mutante se active y se cubra como en el resto de pruebas. Sin mutación, no hace nada.
 */
function porPrueba(perTest: Record<string, Record<string, number>>, id: string): Record<string, number> {
  const actual = perTest[id] ?? {};
  perTest[id] = actual;
  return actual;
}

export function conAyudantesDeMutacion(w: Record<string, unknown>, script: string): void {
  const g = globalThis as unknown as Record<string, Ns | undefined>;
  const ns = (): Ns => (g.__stryker__ ??= {});
  const cubrir = (...ids: string[]): void => {
    const n = ns();
    const cov = (n.mutantCoverage ??= { static: {}, perTest: {} });
    const c = n.currentTestId === undefined ? cov.static : porPrueba(cov.perTest, n.currentTestId);
    for (const id of ids) c[id] = (c[id] ?? 0) + 1;
  };
  for (const nombre of new Set(script.match(/\bstry(?:MutAct|Cov|NS)_\w+/g) ?? [])) {
    if (nombre.startsWith('stryMutAct')) w[nombre] = (id: string): boolean => ns().activeMutant === id;
    else if (nombre.startsWith('stryCov')) w[nombre] = cubrir;
    else w[nombre] = ns;
  }
}
