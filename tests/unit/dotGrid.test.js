import { expect, test } from '@jest/globals';
import { dotRadius, restRadius, gridGeometry, idleSwell, FULL_RADIUS, MEDIUM_RADIUS, REST_RADIUS } from '../../frontend/src/components/ui/dotGrid.js';
import { encodeBillboardPixels } from '../../shared/billboardPixels.js';

test('dots stay small to medium at rest and grow only under the message', () => {
  expect(restRadius(0)).toBeCloseTo(REST_RADIUS); expect(restRadius(1)).toBeCloseTo(MEDIUM_RADIUS);
  expect(dotRadius(0)).toBe(0); expect(dotRadius(1)).toBeCloseTo(FULL_RADIUS); expect(dotRadius(.4)).toBeGreaterThan(dotRadius(.1));
});
test('the idle animation drifts between small and medium dots', () => {
  const values = [];
  for (let x = 0; x < 200; x++) for (let y = 0; y < 25; y++) values.push(idleSwell(x, y, 3));
  expect(Math.min(...values)).toBeGreaterThanOrEqual(0); expect(Math.max(...values)).toBeLessThanOrEqual(1);
  expect(Math.min(...values)).toBeLessThan(.02); expect(Math.max(...values)).toBeGreaterThan(.8);
  expect(idleSwell(10, 5, 1)).not.toBeCloseTo(idleSwell(10, 5, 3), 3);
});
test('the slimmer line keeps at least 16 rows of dots', () => {
  for (const ratio of [1, 1.25, 1.5, 2, 3]) {
    const grid = gridGeometry(1440, 40, ratio);
    // Fewer pixels than this and circles are drawn as squares.
    expect(grid.cell).toBeGreaterThanOrEqual(5); expect(grid.restCell / grid.scale * ratio).toBeGreaterThanOrEqual(7.9);
    expect(Number.isInteger(grid.cell)).toBe(true); expect(grid.rows).toBeGreaterThanOrEqual(16); expect(grid.cols).toBeGreaterThanOrEqual(480);
  }
});
test('image colors stay close to the original within the palette limit', () => {
  const rgba = []; for (let i = 0; i < 1920; i++) rgba.push(i % 256, 120, 255 - i % 256, 255);
  const { palette, pixels } = encodeBillboardPixels(rgba, 60, 32);
  expect(palette.length).toBeLessThanOrEqual(64);
  for (let i = 0; i < 1920; i++) expect(Math.abs(parseInt(palette[parseInt(pixels.slice(i * 2, i * 2 + 2), 16)].slice(1, 3), 16) - i % 256)).toBeLessThanOrEqual(6);
});
