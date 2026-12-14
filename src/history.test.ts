import { describe, expect, it } from 'vitest';
import { fakeMcp, fixtures } from '../tests/fake.js';
import { chartData } from './chart.js';
import { compute, sentence } from './compute.js';
import { fetchSeries } from './flow.js';
import type { Obs } from './points.js';
import { connect } from './session.js';

const YEARS = [2018, 2019, 2020, 2021, 2022, 2023];

function series(from: number, perYear: number, value: (y: number) => number): Obs[] {
  const out: Obs[] = [];
  for (let y = 2023; y >= from; y--) {
    for (let p = perYear; p >= 1; p--) out.push({ Anyo: y, Valor: value(y), Periodo: { Codigo: String(p), Nombre: `M${p}` } });
  }
  return out;
}

async function load(ipcLast: number, wageLast: number) {
  const fx = fixtures();
  const [ipc, wage] = fx[4].results;
  const lerp = (last: number) => (y: number) => (y <= 2018 ? 100 : 100 + ((last - 100) * (y - 2018)) / 5);
  if (ipc?.results[0]) ipc.results[0].Data = series(2016, 12, lerp(ipcLast));
  if (wage?.results[0]) wage.results[0].Data = series(2018, 4, lerp(wageLast));
  const opts = await connect({ url: 'u', fetcher: fakeMcp(() => fx).fetcher });
  return fetchSeries(opts);
}

describe('full history 2016–2023 IPC and 2018–2023 salaries', () => {
  it('keeps every common year in base 100 from 2018 and reports a loss of 1,8 %', async () => {
    const { ipc, salarios } = await load(113, 111);
    const data = chartData(ipc.years, salarios.years);
    expect(data?.years).toEqual(YEARS);
    expect(data?.series.map((s) => s.values[0])).toEqual([100, 100]);
    expect(data?.series[0]?.values[5]).toBeCloseTo(113, 9);
    expect(data?.series[1]?.values[5]).toBeCloseTo(111, 9);
    const r = compute(salarios.years, ipc.years);
    expect(r && sentence(r)).toBe('Entre 2018 y 2023, los salarios han perdido un 1,8 % de poder adquisitivo frente al IPC.');
  });
  it('reports a gain of 5,0 % with IPC 110 and salaries 115,5', async () => {
    const { ipc, salarios } = await load(110, 115.5);
    const r = compute(salarios.years, ipc.years);
    expect(r && sentence(r)).toBe('Entre 2018 y 2023, los salarios han ganado un 5,0 % de poder adquisitivo frente al IPC.');
  });
});
