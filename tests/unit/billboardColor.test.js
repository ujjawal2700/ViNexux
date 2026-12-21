import { expect, test } from '@jest/globals';
import { billboardColor } from '../../frontend/src/components/ui/billboardColor.js';

test('dark legacy announcement colors become visible emitted light', () => {
  for (const value of ['#000000', '#123456', '#6b7280']) {
    expect(billboardColor(value)).not.toBe(value);
    expect(billboardColor(value)).toMatch(/^#[0-9a-f]{6}$/);
  }
});
test('white is preserved, amber is brightened, and missing colors use readable amber', () => {
  expect(billboardColor('#ffc36a')).toBe('#ffd597');
  expect(billboardColor('#ffffff')).toBe('#ffffff');
  for (const value of ['', null, undefined, 'invalid']) expect(billboardColor(value)).toBe('#ffd597');
});

test('light surfaces use dark contrasting dots and preserve readable colors', () => {
  expect(billboardColor('#000000', 'light')).toBe('#000000');
  expect(billboardColor('#ffffff', 'light')).not.toBe('#ffffff');
  expect(billboardColor('#ffc36a', 'light')).not.toBe('#ffc36a');
  expect(billboardColor('', 'light')).toBe('#800020');
});
