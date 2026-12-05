import { expect, test } from '@jest/globals';
import { User } from '../../backend/src/models/User.js';
import { signupSchema, customerEmailSchema, verifyCustomerEmailSchema } from '../../backend/src/validators/auth.validator.js';

test('only admin and POS customer records may omit email at creation', () => {
  for (const role of ['customer', 'dealer', 'admin']) {
    for (const createdVia of ['signup', 'admin', 'pos']) {
      const user = new User({ fullName: 'Phone Customer', phone: '9876543210', role, createdVia });
      expect(Boolean(user.validateSync()?.errors.email)).toBe(role !== 'customer' || createdVia === 'signup');
    }
  }
});
test('customer self-registration continues to require a valid email', () => {
  const body = { fullName: 'Phone Customer', phone: '9876543210', password: 'Password123!', role: 'customer', acceptPrivacyPolicy: true, acceptTerms: true };
  for (const email of [undefined, '', 'not-email']) expect(signupSchema.body.safeParse({ ...body, email }).success).toBe(false);
  expect(signupSchema.body.safeParse({ ...body, email: 'customer@example.test' }).success).toBe(true);
});
test('email completion normalizes addresses and accepts only an email and six-digit code', () => {
  expect(customerEmailSchema.body.parse({ identifier: ' Buyer@Example.test ' })).toEqual({ identifier: 'buyer@example.test' });
  for (const identifier of ['9876543210', '', 'bad']) expect(customerEmailSchema.body.safeParse({ identifier }).success).toBe(false);
  for (const otp of ['12345', '1234567', 'abcdef']) expect(verifyCustomerEmailSchema.body.safeParse({ identifier: 'buyer@example.test', otp }).success).toBe(false);
  expect(verifyCustomerEmailSchema.body.safeParse({ identifier: 'buyer@example.test', otp: '123456', userId: 'another-user' }).success).toBe(false);
});
