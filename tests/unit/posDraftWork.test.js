import { expect, test } from '@jest/globals';
import { hasPosDraftWork } from '../../shared/posDraftWork.js';

const empty = { customer: { name: '', phone: '', state: 'Rajasthan', stateCode: '08' }, items: [], freight: { amount: 0 }, additionalCharges: [], billDiscount: { value: 0 } };
test('default location and an empty bill do not require a switch warning', () => {
  expect(hasPosDraftWork(empty)).toBe(false);
});
test.each([
  { customer: { ...empty.customer, name: 'Retail Customer' } },
  { customer: { ...empty.customer, phone: '9876543210' } },
  { items: [{ productId: 'camera' }] }, { notes: 'Keep this booking' }, { invoiceNumber: 'FIRM/001' },
  { freight: { amount: 118 } }, { additionalCharges: [{ label: 'Installation', amount: 10 }] },
  { billDiscount: { value: 10 } }, { sourceEnquiryId: 'order' },
])('unsaved billing data requires an explicit switch choice: %p', patch => {
  expect(hasPosDraftWork({ ...empty, ...patch })).toBe(true);
});
