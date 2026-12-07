import { expect, test } from '@jest/globals';
import { createScannerInput } from '../../frontend/src/utils/scannerInput.js';

const type = (scanner, text, delay, start = 0) => [...text].map((key, index) => scanner.feed(key, start + index * delay));
test.each(['Enter', 'Tab'])('fast scanner input completes once on %s and accepts the next scan', terminator => {
  const scanner = createScannerInput();
  expect(type(scanner, 'CAM-001', 5).at(-1).scanning).toBe(true);
  expect(scanner.feed(terminator, 40).code).toBe('CAM-001');
  expect(scanner.finish()).toBe('');
  type(scanner, 'CAM-002', 8, 100);
  expect(scanner.finish()).toBe('CAM-002');
});
test('ordinary manual typing, interrupted bursts and short input do not become scans', () => {
  const scanner = createScannerInput();
  type(scanner, 'CAM-001', 90);
  expect(scanner.feed('Enter', 700).code).toBe('');
  type(scanner, 'AB', 5, 800); type(scanner, 'CD', 5, 1100);
  expect(scanner.finish()).toBe('');
});
test('navigation, reset and overly long data cancel pending scanner input', () => {
  const scanner = createScannerInput();
  for (const key of ['Escape', 'Backspace', 'ArrowLeft']) {
    type(scanner, 'CAM-001', 5); scanner.feed(key, 40); expect(scanner.finish()).toBe('');
  }
  type(scanner, 'CAM-001', 5); scanner.reset(); expect(scanner.finish()).toBe('');
  type(scanner, 'A'.repeat(151), 1); expect(scanner.finish()).toBe('');
});
test('scanner Shift events preserve uppercase codes and idle completion trims whitespace', () => {
  const scanner = createScannerInput();
  type(scanner, ' CAM', 4); expect(scanner.feed('Shift', 15).ignored).toBe(true);
  scanner.feed('A', 16); scanner.feed(' ', 20);
  expect(scanner.finish()).toBe('CAMA');
});
