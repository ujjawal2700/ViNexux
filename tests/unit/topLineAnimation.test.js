import { expect, test } from '@jest/globals';
import { christmasLottie } from '../fixtures/lottie.js';
import { sanitizeLottie } from '../../shared/topLineAnimation.js';

test('animated separate x and y positions survive while expression code is removed', () => {
  const source = christmasLottie(); source.layers[0].ks.p = { s: true, x: { a: 0, k: 5, x: 'code()' }, y: { a: 0, k: 6 } };
  expect(sanitizeLottie(source).layers[0].ks.p).toEqual({ s: true, x: { a: 0, k: 5 }, y: { a: 0, k: 6 } });
});
test('embedded images are accepted and deeply nested files are refused', () => {
  const source = christmasLottie(); source.assets = [{ id: 'i', w: 1, h: 1, u: 'x/', p: 'data:image/png;base64,AAAA' }];
  expect(sanitizeLottie(source).assets[0]).toMatchObject({ u: '', e: 1 });
  let deep = {}; for (let i = 0; i < 200; i++) deep = { deep }; source.layers.push(deep);
  expect(() => sanitizeLottie(source)).toThrow('nested');
});
