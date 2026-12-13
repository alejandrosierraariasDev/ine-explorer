import { expect, it } from 'vitest';
import { yearMap } from './points.js';

it('averages observations per year and skips invalid ones', () => {
  const m = yearMap([{ Anyo: 2025, Valor: 10 }, { Anyo: 2025, Valor: 20 }, { Anyo: 2026, Valor: 5 }, { Anyo: 2027 }, { Valor: 1 }]);
  expect([...m]).toEqual([[2025, 15], [2026, 5]]);
});
