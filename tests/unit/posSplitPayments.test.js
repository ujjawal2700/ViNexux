import { expect, test } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import { paymentReceived, validateSalePayments } from '../../shared/posPayments.js';
import { posSaleSchema } from '../../backend/src/validators/pos.validator.js';
import { posInput } from '../helpers/posFixture.js';

const payment = (method, amount) => ({ method, amount, reference: '', requestId: randomUUID() });
test('pending is zero received and valid for an unpaid bill', () => {
  const payments = [payment('pending', 0)];
  expect(paymentReceived(payments)).toBe(0);
  expect(validateSalePayments(payments, 1000)).toEqual([]);
  expect(posSaleSchema.safeParse(posInput({ payments })).success).toBe(true);
});
test('cash, UPI and bank split receipts add accurately and permit a remaining balance', () => {
  const payments = [payment('cash', 100.1), payment('upi', 200.2), payment('bank', 100)];
  expect(paymentReceived(payments)).toBe(400.3);
  expect(validateSalePayments(payments, 500)).toEqual([]);
  expect(posSaleSchema.safeParse(posInput({ payments })).success).toBe(true);
});
test('overpayment, negative amounts, pending mixtures and duplicate instruction IDs are rejected', () => {
  expect(validateSalePayments([payment('cash', 60), payment('upi', 50)], 100)[0].message).toMatch(/Combined/);
  expect(validateSalePayments([payment('cash', -1)], 100).length).toBeGreaterThan(0);
  expect(validateSalePayments([payment('pending', 1)], 100).length).toBeGreaterThan(0);
  const mixed = [payment('pending', 0), payment('cash', 1)];
  expect(validateSalePayments(mixed, 100).length).toBeGreaterThan(0);
  expect(posSaleSchema.safeParse(posInput({ payments: mixed })).success).toBe(false);
  const repeated = payment('cash', 10);
  expect(validateSalePayments([repeated, repeated], 100).length).toBeGreaterThan(0);
  expect(posSaleSchema.safeParse(posInput({ payments: [repeated, repeated] })).success).toBe(false);
});
