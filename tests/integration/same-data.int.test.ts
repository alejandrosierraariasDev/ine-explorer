import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/server.js';
import { beforeRedesign, dataOf, DATASET_NAMES, DATASETS, NOW, type PageData } from '../baseline.js';
import { fakeMcp, longFixtures, THIRD_QUARTER_2026, upToSecondQuarter, type Fixtures } from '../fake.js';

/**
 * REQ-DIS-9, de extremo a extremo: la aplicación arrancada contra el doble del MCP del INE sirve por HTTP una
 * portada con los mismos datos que la de `dev` de antes del rediseño (tests/fixtures/baseline/portada-dev*.html),
 * generada con las mismas respuestas del INE y la misma fecha.
 */
const closers: Array<() => void> = [];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  closers.splice(0).forEach((close) => close());
});

async function served(getFixtures: () => Fixtures): Promise<PageData> {
  const app = createApp({ url: 'http://mcp.test/mcp', fetcher: fakeMcp(getFixtures).fetcher });
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  closers.push(() => {
    app.close();
  });
  const response = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}/`);
  expect(response.status).toBe(200);
  return dataOf(await response.text());
}

describe.each(DATASET_NAMES)('la portada servida lleva los mismos datos que la de antes del rediseño (serie %s)', (dataset) => {
  it('cifra clave, frase, tabla, puntos, nombres accesibles, fichas y pie idénticos', async () => {
    const old = dataOf(beforeRedesign(dataset));
    const now = await served(DATASETS[dataset].fixtures);
    expect(old.rows.length).toBeGreaterThanOrEqual(3);
    expect(old.keyFigure).not.toBe('');
    expect(now).toEqual(old);
  });
});

/**
 * La portada publicada el 16-12-2026 daba «+1,7 %» y la de ahora «+0,2 %» con el mismo código de cálculo. La serie
 * larga real (grabada el 18-12-2026) trae como observación más reciente el coste salarial del tercer trimestre de
 * 2026 (2345,02 €), que baja la media de 2026: sin ella la cifra es exactamente «+1,7 %» y con ella «+0,2 %».
 */
describe('la cifra clave cambia con los datos del INE, no con el rediseño', () => {
  it('la serie larga empieza en el tercer trimestre de 2026, con 2345,02 €', () => {
    const wages = longFixtures()[4].results[1]?.results[0] as { Data: Array<{ Fecha: string; Valor: number }> };
    expect(wages.Data[0]).toMatchObject({ Fecha: THIRD_QUARTER_2026, Valor: 2345.02 });
    expect(upToSecondQuarter()[4].results[1]?.results[0]).toMatchObject({ Data: wages.Data.slice(1) });
  });

  it('sin el tercer trimestre de 2026 es «+1,7 %», como la portada publicada el 16-12-2026', async () => {
    const page = await served(upToSecondQuarter);
    expect(page.keyFigure).toBe('+1,7 %');
    expect(page.description).toBe('Entre 2018 y 2026, los salarios han ganado un 1,7 % de poder adquisitivo frente al IPC.');
    expect(page.rows.at(-1)).toBe('2026 125,9 128,1');
  });

  it('con el tercer trimestre de 2026 es «+0,2 %», antes y después del rediseño', async () => {
    const page = await served(longFixtures);
    expect(page.keyFigure).toBe('+0,2 %');
    expect(page.rows.at(-1)).toBe('2026 125,9 126,1');
    expect(dataOf(beforeRedesign('larga')).keyFigure).toBe('+0,2 %');
    // Solo cambia la fila de 2026: los demás años son los mismos con y sin la observación nueva.
    expect((await served(upToSecondQuarter)).rows.slice(0, -1)).toEqual(page.rows.slice(0, -1));
  });
});
