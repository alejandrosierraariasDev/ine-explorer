import { describe, expect, it } from 'vitest';
import { edgeAbove, edgeBelow, middleSlot, placeNote, sideSlots, yAt, ysIn, type Slot, type XY } from './chart.render.js';

// Área del gráfico: x en [50, 620], y en [20, 270] (eje X). La nota mide 340 de ancho con la letra de móvil, 120
// con la de escritorio, y 2 × 38 de alto; se separa 14 de la guía y su extremo queda 8 más allá del punto.

describe('yAt: heights of a line at x', () => {
  const peak: XY[] = [[0, 0], [10, 10], [20, 0]];
  it('interpolates inside a segment', () => {
    expect(yAt(peak, 5)).toEqual([5]);
    expect(yAt(peak, 15)).toEqual([5]);
    expect(yAt([[0, 0], [10, 20]], 2.5)).toEqual([5]);
  });
  it('leaves vertices and points outside the line to the vertex list', () => {
    expect(yAt(peak, 10)).toEqual([]);
    expect(yAt(peak, 0)).toEqual([]);
    expect(yAt(peak, 20)).toEqual([]);
    expect(yAt(peak, -1)).toEqual([]);
    expect(yAt(peak, 21)).toEqual([]);
    expect(yAt([[0, 3]], 0)).toEqual([]);
  });
});

describe('ysIn: heights of every line over [a, b]', () => {
  const line: XY[] = [[0, 5], [10, 7], [20, 9]];
  it('includes vertices exactly at both ends', () => {
    expect(ysIn([line], 10, 20)).toEqual([7, 9]);
    expect(ysIn([line], 0, 10)).toEqual([5, 7]);
  });
  it('adds the interpolated heights at both ends', () => {
    expect(ysIn([line], 5, 15)).toEqual([7, 6, 8]);
  });
  it('joins every line and skips what lies outside', () => {
    expect(ysIn([line, [[12, 1], [30, 1]]], 11, 13)).toEqual([7.2, 7.6, 1, 1]);
    expect(ysIn([line], 30, 40)).toEqual([]);
  });
});

describe('sideSlots: the note just left or just right of the point', () => {
  it('offers both sides, ending past the point first', () => {
    expect(sideSlots(335)).toEqual([
      { anchor: 'end', tx: 390, a: 50, b: 390 },
      { anchor: 'start', tx: 280, a: 280, b: 620 },
    ]);
  });
  it('ends past the point only while the point stays under the narrow desktop text', () => {
    expect(sideSlots(278)[0]).toEqual({ anchor: 'end', tx: 390, a: 50, b: 390 });
    expect(sideSlots(277.9).map((s) => s.anchor)).toEqual(['start']);
  });
  it('ends 8 past the point up to the right edge of the chart', () => {
    expect(sideSlots(612)[0]).toEqual({ anchor: 'end', tx: 620, a: 280, b: 620 });
    expect(sideSlots(612.1).map((s) => s.anchor)).not.toContain('end');
  });
  it('starts 8 before the point down to the left edge of the chart', () => {
    expect(sideSlots(58)).toEqual([{ anchor: 'start', tx: 50, a: 50, b: 390 }]);
    expect(sideSlots(57.9)).toEqual([]);
  });
  it('starts before the point only while the point stays under the narrow desktop text', () => {
    expect(sideSlots(392)).toContainEqual({ anchor: 'start', tx: 280, a: 280, b: 620 });
    expect(sideSlots(392.1).map((s) => s.anchor)).toEqual(['end']);
  });
});

describe('middleSlot', () => {
  it('centres on the point, clear of both edges', () => {
    expect(middleSlot(335)).toEqual({ anchor: 'middle', tx: 335, a: 165, b: 505 });
    expect(middleSlot(100)).toEqual({ anchor: 'middle', tx: 220, a: 50, b: 390 });
    expect(middleSlot(600)).toEqual({ anchor: 'middle', tx: 450, a: 280, b: 620 });
  });
});

const slot: Slot = { anchor: 'end', tx: 390, a: 50, b: 390 };

describe('edgeAbove / edgeBelow', () => {
  it('sits 14 above the point when it fits exactly under the top', () => {
    expect(edgeAbove(slot, [], 110)).toBe(96);
    expect(edgeAbove(slot, [], 109.9)).toBeUndefined();
  });
  it('rises over the highest line in its range only', () => {
    expect(edgeAbove(slot, [[[100, 150], [200, 140]]], 200)).toBe(126);
    expect(edgeAbove(slot, [[[400, 30]]], 200)).toBe(186);
  });
  it('sits 14 below the point when it fits exactly over the x axis', () => {
    expect(edgeBelow(slot, [], 180)).toBe(194);
    expect(edgeBelow(slot, [], 180.1)).toBeUndefined();
  });
  it('drops under the lowest line in its range only', () => {
    expect(edgeBelow(slot, [[[100, 150], [200, 160]]], 100)).toBe(174);
    expect(edgeBelow(slot, [[[400, 260]]], 100)).toBe(114);
  });
});

describe('placeNote: first free place, in order', () => {
  const high = (a: number, b: number): XY[] => [[a, 30], [b, 30]];
  const low = (a: number, b: number): XY[] => [[a, 260], [b, 260]];
  it('ends past the point, above it, when nothing is in the way', () => {
    expect(placeNote(335, 150, [])).toEqual({ slot: { anchor: 'end', tx: 390, a: 50, b: 390 }, edge: 136, above: true });
  });
  it('starts before the point when a line blocks the other side above', () => {
    expect(placeNote(335, 150, [high(100, 200)])).toEqual({ slot: { anchor: 'start', tx: 280, a: 280, b: 620 }, edge: 136, above: true });
  });
  it('goes below the lines, ending past the point, when nothing fits above', () => {
    expect(placeNote(335, 150, [high(50, 620)])).toEqual({ slot: { anchor: 'end', tx: 390, a: 50, b: 390 }, edge: 164, above: false });
  });
  it('goes below, starting before the point, when the other side is blocked below too', () => {
    expect(placeNote(335, 150, [high(50, 620), low(100, 101)])).toEqual({ slot: { anchor: 'start', tx: 280, a: 280, b: 620 }, edge: 164, above: false });
  });
  it('is centred above when both sides are blocked', () => {
    expect(placeNote(100, 150, [high(400, 420), low(400, 420)])).toEqual({ slot: { anchor: 'middle', tx: 220, a: 50, b: 390 }, edge: 136, above: true });
  });
  it('is centred below when both sides and the centre above are blocked', () => {
    expect(placeNote(100, 150, [high(400, 420), low(400, 420), high(60, 70)])).toEqual({ slot: { anchor: 'middle', tx: 220, a: 50, b: 390 }, edge: 164, above: false });
  });
  it('falls back to the old place when every place is blocked: above if it fits, else below', () => {
    const all = [high(50, 620), low(50, 620)];
    const mid = { anchor: 'middle', tx: 335, a: 165, b: 505 };
    expect(placeNote(335, 110, all)).toEqual({ slot: mid, edge: 96, above: true });
    expect(placeNote(335, 109.9, all)).toEqual({ slot: mid, edge: 123.9, above: false });
  });
});
