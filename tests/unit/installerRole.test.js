import { afterEach, expect, jest, test } from '@jest/globals';
import { User } from '../../backend/src/models/User.js';
import { Session } from '../../backend/src/models/Session.js';
import { Product } from '../../backend/src/models/Product.js';
import { calculateApplicablePrices } from '../../backend/src/services/cart.service.js';
import { signupSchema } from '../../backend/src/validators/auth.validator.js';
import { selectedVariantProduct } from '../../shared/productVariants.js';
import { canViewStorefrontPrices, withoutStorefrontPrices } from '../../shared/storefrontPricing.js';
afterEach(() => jest.restoreAllMocks());
test('installer role is supported by users and login sessions but excluded from public signup', () => {
  expect(new User({ role: 'installer', createdVia: 'admin', fullName: 'Installer', phone: '9876543210' }).validateSync()).toBeUndefined();
  expect(new Session({ userType: 'installer', userId: '507f1f77bcf86cd799439011', sessionId: 'test' }).validateSync()?.errors.userType).toBeUndefined();
  expect(signupSchema.body.safeParse({ role: 'installer' }).success).toBe(false);
  expect(canViewStorefrontPrices({ role: 'installer' })).toBe(true);
  expect(withoutStorefrontPrices({ installerPrice: 80, variants: [{ installerPrice: 50 }] })).toEqual({ variants: [{}] });
});
test('installer cart and enquiry rates use installer price and fall back to standard, never dealer prices or customer discounts', async () => {
  jest.spyOn(User, 'findById').mockReturnValue({ select() { return this; }, lean: async () => ({ role: 'installer', showDealerPrices: true, customerDiscountPercent: 90 }) });
  const products = [{ _id: 'one', standardPrice: 100, dealerPrice: 50, installerPrice: 80 }, { _id: 'two', standardPrice: 120, dealerPrice: 60 }, { _id: 'three', standardPrice: 150, dealerPrice: 70, installerPrice: 0 }];
  const prices = await calculateApplicablePrices('installer', products);
  expect([...prices.values()]).toEqual([80, 120, 150]);
});
test('variant selection preserves its own installer rate and schema rejects negative prices', () => {
  const product = { standardPrice: 300, installerPrice: 250, variants: [{ _id: 'small', name: 'Small', standardPrice: 100, installerPrice: 85 }] };
  expect(selectedVariantProduct(product, 'small').installerPrice).toBe(85);
  expect(new Product({ installerPrice: -1 }).validateSync().errors.installerPrice).toBeDefined();
});
