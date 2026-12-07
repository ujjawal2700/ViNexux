import { expect, test } from '@jest/globals';
import { addPosProduct } from '../../frontend/src/utils/posProductAddition.js';

const product = { _id: 'camera', name: 'Camera', sku: 'CAM-001', stockQuantity: 2, standardPrice: 120, dealerPrice: 100, hsnCode: '85258900', specifications: [{ key: 'GST rate', value: '12%' }] };
test('manual and scanned additions share stock checks and retain the current sale price', () => {
  let draft = addPosProduct({ items: [] }, product, 95).draft;
  expect(draft.items[0]).toMatchObject({ quantity: 1, unitPrice: 95, gstRate: 12, hsn: '85258900', serialNumbers: [] });
  draft = addPosProduct(draft, product, 120).draft;
  expect(draft.items).toHaveLength(1); expect(draft.items[0]).toMatchObject({ quantity: 2, unitPrice: 95 });
  expect(addPosProduct(draft, product, 120).error).toContain('only 2 in stock');
  expect(addPosProduct({ items: [] }, { ...product, stockQuantity: 0 }, 120).error).toContain('only 0 in stock');
});
test('different variants remain separate bill lines', () => {
  let draft = { items: [] };
  for (const variantId of ['red', 'blue', 'red']) draft = addPosProduct(draft, { ...product, variantId }, 100).draft;
  expect(draft.items.map(item => [item.variantId, item.quantity])).toEqual([['red', 2], ['blue', 1]]);
});
