import { expect, test } from '@jest/globals';
import { customerPricing, posProductPrice } from '../../shared/customerPricing.js';
const product = { standardPrice: 120, dealerPrice: 100 };
test('customer dealer-price access changes rates independently of B2C billing', () => {
  const customer = { role: 'customer', showDealerPrices: true };
  expect(posProductPrice(product, 'b2c', customerPricing(customer))).toBe(100);
  expect(customer.role).toBe('customer');
  expect(posProductPrice(product, 'b2c', customerPricing({ ...customer, showDealerPrices: false }))).toBe(120);
  expect(posProductPrice(product, 'b2c', customerPricing({ role: 'customer' }))).toBe(120);
});
test('zero or missing dealer rates fall back to retail, and configured customer discounts apply', () => {
  const pricing = customerPricing({ role: 'customer', showDealerPrices: true, customerDiscountPercent: 5 });
  expect(posProductPrice(product, 'b2c', pricing)).toBe(95);
  expect(posProductPrice({ standardPrice: 120, dealerPrice: 0 }, 'b2c', pricing)).toBe(114);
  expect(posProductPrice({ standardPrice: 120 }, 'b2c', pricing)).toBe(114);
});
test('customer access never grants dealers or other accounts extra customer privileges', () => {
  for (const role of ['dealer', 'admin', undefined]) expect(customerPricing({ role, showDealerPrices: true, customerDiscountPercent: 50 })).toEqual({ showDealerPrices: false, customerDiscountPercent: 0 });
  expect(posProductPrice(product, 'b2b')).toBe(100);
});
