import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Obs } from '../../src/points.js';
import { buildPage, start } from '../../src/server.js';
import { fakeMcp, fixtures, type Fake, type Fixtures } from '../fake.js';

/** Años en que el IPC crece más que los salarios; el resto, los salarios crecen 0,3 puntos más. */
const TRAIL = new Set([2015, 2016]);
const IPC_RATE = 0.02;
const rates = (y: number): [number, number] => (TRAIL.has(y) ? [IPC_RATE, 0.01] : [IPC_RATE, IPC_RATE + 0.003]);

/** Nivel anual de cada serie: el mismo valor en todos los periodos de un año, así la media anual es exacta. */
function levels(from: number, to: number): Map<number, [number, number]> {
  const out = new Map<number, [number, number]>();
  let ipc = 100;
  let sal = 2000;
  for (let y = from; y <= to; y++) {
    if (y > from) {
      const [a, b] = rates(y);
      ipc *= 1 + a;
      sal *= 1 + b;
    }
    out.set(y, [ipc, sal]);
  }
  return out;
}

const pad = (n: number): string => String(n).padStart(2, '0');

/** Observaciones de la más reciente a la más antigua, como las devuelve el INE. */
function series(from: number, to: number, lastMonth: number, k: 0 | 1): Obs[] {
  const lv = levels(from, to);
  const per = k === 0 ? 12 : 4;
  const step = 12 / per;
  const out: Obs[] = [];
  for (let y = from; y <= to; y++) {
    for (let p = 1; p <= per; p++) {
      const month = (p - 1) * step + 1;
      if (y === to && month > lastMonth) continue;
      const Valor = Number(lv.get(y)?.[k]);
      out.push({ Fecha: `${y}-${pad(month)}-01T00:00:00.000+01:00`, Anyo: y, Periodo: { Codigo: pad(p), Nombre: (k === 0 ? 'M' : 'T') + String(p) }, Valor });
    }
  }
  return out.reverse();
}

interface Req {
  nult?: number;
}

/** Paso 5 sintético recortado a las `nult` observaciones más recientes de cada tabla, como hace el INE real. */
function synthetic(from: number, to: number, lastMonth: number, fake: () => Fake): Fixtures {
  const fx = fixtures();
  const reqs = (fake().args.at(-1)?.requests ?? []) as Req[];
  fx[4].results.forEach((entry, k) => {
    const nult = reqs[k]?.nult ?? 100;
    entry.results = [{ Data: series(from, to, lastMonth, k as 0 | 1).slice(0, nult) }];
  });
  return fx;
}

async function chartFor(from: number, to: number, lastMonth: number): Promise<string> {
  const ref: { fake?: Fake } = {};
  const fake = fakeMcp(() => synthetic(from, to, lastMonth, () => ref.fake as Fake));
  ref.fake = fake;
  const page = await buildPage({ url: 'u', fetcher: fake.fetcher }, new Date(`${to}-12-15T00:00:00Z`));
  return page.chart;
}

const axisYears = (html: string): number[] => [...html.matchAll(/class="axis-x[^"]*"[^>]*>(\d{4})</g)].map((m) => Number(m[1]));
const xOf = (html: string, yr: number): string | undefined => new RegExp(`<text x="([\\d.]+)" y="[\\d.]+" class="axis-x[^"]*"[^>]*>${yr}<`).exec(html)?.[1];

describe('annotation over the years shown by the chart (yearMap → chartData → renderChart)', () => {
  it('A: with nult=100 on the monthly CPI the chart starts in 2018, so 2015–2016 are not shown', async () => {
    const html = await chartFor(2010, 2026, 10);
    const years = axisYears(html);
    expect(years[0]).toBe(2018);
    expect(years.at(-1)).toBe(2026);
    expect(html).not.toContain('class="ann"');
    expect(html).not.toContain('2015');
    expect(html).not.toContain('2016');
  });

  it('B: when 2015–2016 are among the years shown, the annotation names them and spans them', async () => {
    const html = await chartFor(2012, 2019, 12);
    expect(axisYears(html)).toEqual([2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019]);
    const text = annotation(html);
    expect(text).toContain('2015');
    expect(text).toContain('2016');
    expect(text).not.toContain('2021');
    expect(text).not.toContain('2023');
    const line = /<line class="ann" data-testid="anotacion-conector" x1="([\d.]+)" y1="[\d.]+" x2="([\d.]+)"/.exec(html);
    expect(line?.[1]).toBe(xOf(html, 2016));
    expect(line?.[2]).toBe(xOf(html, 2016));
  });
});

/** Años que el eje rotula también en pantallas estrechas, y los que oculta allí la hoja del gráfico (clase `m`). */
const shownYears = (html: string): number[] => [...html.matchAll(/class="axis-x" data-testid="etiqueta-anio">(\d{4})</g)].map((m) => Number(m[1]));
const hiddenYears = (html: string): number[] => [...html.matchAll(/class="axis-x m" data-testid="etiqueta-anio">(\d{4})</g)].map((m) => Number(m[1]));
const tableYears = (html: string): number[] => [...html.matchAll(/<th scope="row"[^>]*>(\d{4})<\/th>/g)].map((m) => Number(m[1]));

describe('years on the horizontal axis for the series the server builds (FACT-27)', () => {
  it('a nine-year series labels every other year on narrow screens, with its first and last year', async () => {
    const html = await chartFor(2010, 2026, 10);
    expect(tableYears(html)).toEqual([2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]);
    expect(axisYears(html)).toEqual(tableYears(html));
    expect(shownYears(html)).toEqual([2018, 2020, 2022, 2024, 2026]);
    expect(hiddenYears(html)).toEqual([2019, 2021, 2023, 2025]);
    expect(html).toContain('@media (max-width:640px){.m{display:none}}');
  });

  it('every label is one whole year in its own element, at a different place on the axis', async () => {
    const html = await chartFor(2010, 2026, 10);
    const labels = [...html.matchAll(/<text x="([\d.]+)" y="282" class="axis-x[^>]*>([^<]*)<\/text>/g)];
    expect(labels).toHaveLength(9);
    for (const label of labels) expect(label[2]).toMatch(/^\d{4}$/);
    const xs = labels.map((label) => Number(label[1]));
    expect(xs[0]).toBe(50);
    expect(xs.at(-1)).toBe(620);
    xs.slice(1).forEach((x, i) => expect(x - Number(xs[i])).toBeGreaterThan(71));
    expect(html).not.toMatch(/\d{8}/);
  });

  it('a short series keeps every year on narrow screens: nothing is hidden', async () => {
    const html = await chartFor(2024, 2026, 10);
    expect(shownYears(html)).toEqual([2024, 2025, 2026]);
    expect(hiddenYears(html)).toEqual([]);
    expect(shownYears(html)).toEqual(tableYears(html));
  });
});

const servers: http.Server[] = [];
afterEach(() => {
  servers.splice(0).forEach((s) => s.close());
  vi.restoreAllMocks();
});

const portOf = (s: http.Server): number => (s.address() as AddressInfo).port;

interface End {
  to: number;
  lastMonth: number;
}

/** MCP por HTTP con la serie sintética 2010…`end`, recortada a `nult` en cada petición de datos como el INE real. */
async function mcpServer(end: End): Promise<{ fake: Fake; url: string }> {
  const ref: { fake?: Fake } = {};
  const fake = fakeMcp(() => synthetic(2010, end.to, end.lastMonth, () => ref.fake as Fake));
  ref.fake = fake;
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk: Buffer) => (body += chunk.toString('utf8')));
    req.on('end', () => {
      void fake.fetcher('mcp', { method: 'POST', headers: req.headers as Record<string, string>, body }).then(async (answer) => {
        res.writeHead(answer.status, Object.fromEntries(answer.headers));
        res.end(await answer.text());
      });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  servers.push(server);
  return { fake, url: `http://127.0.0.1:${portOf(server)}/mcp` };
}

async function waitForHealth(base: string): Promise<void> {
  for (let polls = 0; polls < 500; polls++) {
    if ((await fetch(`${base}/health`)).status === 200) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('la app no llegó a estar sana');
}

/** Texto de la nota, uniendo sus líneas; `undefined` si la página no tiene nota. */
const annotation = (html: string): string | undefined => {
  const lines = [...html.matchAll(/<tspan [^>]*>([^<]*)<\/tspan>/g)].map((t) => t[1] ?? '');
  return lines.length === 0 ? undefined : lines.join('');
};

describe('served page, refreshed over HTTP from an MCP that trims to nult (cache off)', () => {
  it('C: the same series is annotated 2015–2016 only when those years are among the last 100 monthly observations', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const end: End = { to: 2026, lastMonth: 10 };
    const mcp = await mcpServer(end);
    const app = start({ INE_MCP_URL: mcp.url, PORT: '0', INE_CACHE_TTL_SECONDS: '0' }, 20);
    servers.push(app);
    const base = `http://127.0.0.1:${portOf(app)}`;
    await waitForHealth(base);

    // Serie hasta octubre de 2026: las 100 últimas observaciones mensuales empiezan en julio de 2018.
    const recent = await (await fetch(`${base}/`)).text();
    expect(mcp.fake.args.at(-1)?.requests).toMatchObject([{ nult: 100 }, { nult: 100 }]);
    expect(axisYears(recent)).toEqual([2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]);
    expect(annotation(recent)).toBeUndefined();
    expect(recent).not.toContain('class="ann"');

    // La misma serie, publicada solo hasta diciembre de 2019: ahora 2015 y 2016 están entre los años mostrados.
    end.to = 2019;
    end.lastMonth = 12;
    const older = await (await fetch(`${base}/`)).text();
    expect(axisYears(older)).toEqual([2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019]);
    expect(annotation(older)).toBe('IPC sube más que salarios: 2015–2016');
    expect(annotation(older)).not.toContain('2021');
    expect(annotation(older)).not.toContain('2023');
    const line = /<line class="ann" data-testid="anotacion-conector" x1="([\d.]+)" y1="[\d.]+" x2="([\d.]+)"/.exec(older);
    expect(line?.[1]).toBe(xOf(older, 2016));
    expect(line?.[2]).toBe(xOf(older, 2016));
    // El título sigue a la cifra clave de esa misma carga (aquí −0,2 %).
    expect(/class="key-figure key-figure--(\w+)"/.exec(older)?.[1]).toBe('loss');
    expect(/<figcaption>([^<]*)</.exec(older)?.[1]).toBe('Los salarios han perdido poder adquisitivo frente al IPC');
  });
});
