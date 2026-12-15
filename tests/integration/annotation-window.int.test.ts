import { describe, expect, it } from 'vitest';
import type { Obs } from '../../src/points.js';
import { buildPage } from '../../src/server.js';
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
  const reqs = (fake().args[4]?.requests ?? []) as Req[];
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

const axisYears = (html: string): number[] => [...html.matchAll(/class="axis-x">(\d{4})</g)].map((m) => Number(m[1]));
const xOf = (html: string, yr: number): string | undefined => new RegExp(`<text x="([\\d.]+)" y="[\\d.]+" class="axis-x">${yr}<`).exec(html)?.[1];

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
    const text = /<text class="ann-t"[^>]*>([^<]*)<\/text>/.exec(html)?.[1];
    expect(text).toContain('2015');
    expect(text).toContain('2016');
    expect(text).not.toContain('2021');
    expect(text).not.toContain('2023');
    const line = /<line class="ann" x1="([\d.]+)" y1="[\d.]+" x2="([\d.]+)"/.exec(html);
    expect(line?.[1]).toBe(xOf(html, 2015));
    expect(line?.[2]).toBe(xOf(html, 2016));
  });
});
