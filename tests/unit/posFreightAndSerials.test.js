import { expect, test } from '@jest/globals';
import { calculatePosBill, toPaise, validatePosAdjustments } from '../../shared/posBilling.js';
import { freightSchema } from '../../backend/src/validators/pos.validator.js';
import { appendScannedSerial, parsePosSerialNumbers } from '../../shared/posSerialNumbers.js';

const items = [{ quantity: 1, unitPrice: 118, gstRate: 18, discountPercent: 0, hsn: '85258900' }];
test.each([false, true])('freight adds GST to the entered base under HSN 996511 (interstate %s)', interstate => {
  const bill = calculatePosBill(items, { freight: { amount: 118, gstRate: 18 }, interstate, roundOff: false });
  expect(bill.total).toBe(257.24); expect(bill.subtotal).toBe(218); expect(bill.taxTotal).toBe(39.24);
  expect(bill.freight).toMatchObject({ amount: 118, taxable: 118, hsn: '996511', netAmount: 139.24 });
  expect(bill.taxGroups.find(group => group.hsn === '996511')).toMatchObject(interstate ? { igst: 21.24, cgst: 0, sgst: 0 } : { igst: 0, cgst: 10.62, sgst: 10.62 });
});
test('freight defaults to zero and adds GST independently of product price mode', () => {
  expect(calculatePosBill(items).freight.amount).toBe(0);
  const bill = calculatePosBill(items, { taxMode: 'exclusive', freight: { amount: 118, gstRate: 18 }, roundOff: false });
  expect(bill.total).toBe(278.48); expect(bill.freight.netAmount).toBe(139.24);
});
test('whole-bill discount reconciles items, freight, charges and GST in paise', () => {
  const bill = calculatePosBill(items, { freight: { amount: 118, gstRate: 18 }, additionalCharges: [{ label: 'Other', amount: 10 }], billDiscount: { type: 'percent', value: 10 }, roundOff: false });
  expect(bill.total).toBe(240.52); expect(bill.freight.netAmount).toBe(125.32);
  expect(toPaise(bill.subtotal + bill.taxTotal + bill.additionalChargesTotal)).toBe(toPaise(bill.total));
  expect(toPaise(bill.taxGroups.reduce((sum, group) => sum + group.taxable, 0))).toBe(toPaise(bill.subtotal));
});
test('positive freight requires a GST rate and rejects invalid amounts', () => {
  expect(freightSchema.parse({ amount: 107.5, gstRate: 7.5 }).gstRate).toBe(7.5);
  expect(calculatePosBill([], { freight: { amount: 107.5, gstRate: 7.5 }, roundOff: false }).freight.taxable).toBe(107.5);
  expect(freightSchema.safeParse({ amount: 118 }).success).toBe(false);
  expect(freightSchema.safeParse({ amount: -1, gstRate: 18 }).success).toBe(false);
  expect(validatePosAdjustments({ items, freight: { amount: 118, gstRate: null } })[0].path).toBe('freight.gstRate');
});
test('typed serials accept commas and lines; scans append lines and reject duplicates or excess units', () => {
  expect(parsePosSerialNumbers('A, B\n C\r\nD')).toEqual(['A', 'B', 'C', 'D']);
  const first = appendScannedSerial('A, B', 'C', 4); expect(first.text).toBe('A, B\nC\n');
  expect(appendScannedSerial(first.text, 'D', 4).text).toBe('A, B\nC\nD\n');
  expect(appendScannedSerial(first.text, 'C', 4).error).toMatch(/already/);
  expect(appendScannedSerial(first.text, 'D', 3).error).toMatch(/quantity/);
});

test('legacy stored inclusive freight remains unchanged when recalculated', () => {
 const bill = calculatePosBill([], {freight:{amount:118,gstRate:18,netAmount:118},roundOff:false});
 expect(bill.total).toBe(118); expect(bill.freight.taxable).toBe(100);
});
