import { describe, expect, test } from '@jest/globals';
import { cutOutIcon } from '../../frontend/src/utils/iconCutout.js';

const SIZE = 40, inside = (x, y, from, to) => x >= from && x < to && y >= from && y < to;
const paint = colourAt => { const data = new Uint8ClampedArray(SIZE * SIZE * 4); for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) data.set(colourAt(x, y), (y * SIZE + x) * 4); return data; };
const alpha = (result, x, y) => result.data[(y * SIZE + x) * 4 + 3];
const cut = colourAt => cutOutIcon(paint(colourAt), SIZE, SIZE);
const white = [255, 255, 255, 255], black = [0, 0, 0, 255], clear = [0, 0, 0, 0];

describe('uploaded category icons', () => {
  test('a black icon on a white JPG background loses the background, inside and out', () => {
    const result = cut((x, y) => inside(x, y, 10, 30) && !inside(x, y, 15, 25) ? black : [252, 253, 250, 255]);
    expect(result.mono).toBe(true); expect(result.box).toEqual({ x: 10, y: 10, width: 20, height: 20 });
    expect([alpha(result, 2, 2), alpha(result, 20, 20), alpha(result, 12, 12)]).toEqual([0, 0, 255]);
  });
  test('a white icon on a black background works the same way', () => {
    const result = cut((x, y) => inside(x, y, 10, 30) ? white : black);
    expect(result.mono).toBe(true); expect([alpha(result, 2, 2), alpha(result, 20, 20)]).toEqual([0, 255]);
  });
  test('a transparent one-colour icon keeps its shape, whatever its colour', () => {
    for (const colour of [black, white, [20, 90, 220, 255]]) { const result = cut((x, y) => inside(x, y, 10, 30) ? colour : clear); expect(result.mono).toBe(true); expect([alpha(result, 2, 2), alpha(result, 20, 20)]).toEqual([0, 255]); }
  });
  test('a white tile with rounded transparent corners is removed', () => {
    const result = cut((x, y) => inside(x, y, 15, 25) ? black : inside(x, y, 2, 38) ? white : clear);
    expect(result.mono).toBe(true); expect([alpha(result, 5, 5), alpha(result, 20, 20)]).toEqual([0, 255]);
  });
  test('a multi-colour logo keeps its colours and inner white, without the outer background', () => {
    const result = cut((x, y) => inside(x, y, 18, 22) ? white : inside(x, y, 10, 30) ? (x < 20 ? [220, 20, 30, 255] : [20, 60, 220, 255]) : white);
    expect(result.mono).toBe(false); expect([alpha(result, 2, 2), alpha(result, 20, 20), alpha(result, 12, 12)]).toEqual([0, 255, 255]);
  });
  test('empty or single-colour pictures are left alone', () => { expect(cut(() => clear)).toBeNull(); expect(cut(() => white)).toBeNull(); });
});
