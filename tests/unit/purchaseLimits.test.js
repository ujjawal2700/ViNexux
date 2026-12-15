import { afterEach, beforeEach, expect, test } from '@jest/globals';
import { getPurchaseLimit, otherVariantQuantity } from '../../shared/purchaseLimits.js';
import { getMaximumOrderQuantity, getMaximumCartLineQuantity } from '../../frontend/src/utils/inventory.js';
import { assertQuantityAvailable, assertProductPurchaseLimit } from '../../backend/src/services/cart.service.js';
import { updateProductSchema } from '../../backend/src/validators/product.validator.js';
import { guestCartService } from '../../frontend/src/services/guestCartService.js';
const product = { _id: '507f1f77bcf86cd799439021', name: 'Camera', stockQuantity: 100, purchaseLimit: 20 };
let oldStorage, oldWindow;
beforeEach(() => { oldStorage = globalThis.localStorage; oldWindow = globalThis.window; const rows = new Map(); globalThis.localStorage = { getItem: key => rows.get(key) || null, setItem: (key, value) => rows.set(key, value) }; globalThis.window = { dispatchEvent() {} }; });
afterEach(() => { globalThis.localStorage = oldStorage; globalThis.window = oldWindow; });
test('per-product configured limits override abundant stock and cannot exceed live stock', () => {
  expect(getPurchaseLimit({})).toBe(30);
  expect(getMaximumOrderQuantity(product)).toBe(20);
  expect(getMaximumOrderQuantity({ ...product, purchaseLimit: 7 })).toBe(7);
  expect(getMaximumOrderQuantity({ ...product, stockQuantity: 5 })).toBe(5);
  expect(getMaximumOrderQuantity({ ...product, isLowStock: true })).toBe(5);
  expect(() => assertQuantityAvailable(product, 20)).not.toThrow();
  expect(() => assertQuantityAvailable(product, 21)).toThrow('Maximum 20');
});
test('all variants of a product share the same purchase limit', () => {
  const items = [{ productId: product, variantId: 'a', quantity: 12 }, { productId: { _id: 'other' }, quantity: 100 }];
  expect(otherVariantQuantity(product, items, 'b')).toBe(12);
  expect(getMaximumCartLineQuantity(product, items, 'b')).toBe(8);
  expect(getMaximumCartLineQuantity(product, items, 'a')).toBe(20);
  expect(() => assertProductPurchaseLimit(product, 12 + 9)).toThrow('across all variants');
});
test('guest repeated additions and different variants cannot exceed a shared cap', () => {
  guestCartService.addItem({ ...product, _variantId: 'a' }, 12);
  const cart = guestCartService.addItem({ ...product, _variantId: 'b' }, 12);
  expect(cart.items.map(item => item.quantity)).toEqual([12, 8]);
  expect(() => guestCartService.addItem({ ...product, _variantId: 'c' }, 1)).toThrow('purchase limit');
  expect(guestCartService.updateItem(`${product._id}:a`, 19).items.map(item => item.quantity)).toEqual([12, 8]);
});
test.each([0, -1, 2.5, 1001, '20', null])('invalid purchase limits are rejected: %s', value => {
  expect(updateProductSchema.body.safeParse({ purchaseLimit: value }).success).toBe(false);
});
