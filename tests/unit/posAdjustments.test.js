import { describe, test, expect } from '@jest/globals';
import { calculatePosBill, validatePosAdjustments, toPaise } from '../../shared/posBilling.js';
import { posSaleSchema, invoiceEditSchema } from '../../backend/src/validators/pos.validator.js';
import { PosSale } from '../../backend/src/models/PosSale.js';
import { posInput } from '../helpers/posFixture.js';
const items = [{ quantity: 1, unitPrice: 1180, discountPercent: 0, gstRate: 18, hsn: '8525' }];
const options = { taxMode: 'inclusive', additionalCharges: [{ label: 'Installation', amount: 300 }, { label: 'Delivery', amount: 50 }], roundOff: false };
const reconcile = bill => {
  expect(toPaise(bill.subtotal) + toPaise(bill.taxTotal) + toPaise(bill.additionalChargesTotal) + toPaise(bill.roundOffAmount)).toBe(toPaise(bill.total));
  expect(bill.items.reduce((sum, item) => sum + toPaise(item.lineTotal), 0) + toPaise(bill.additionalChargesTotal) + toPaise(bill.roundOffAmount)).toBe(toPaise(bill.total));
};
describe('POS additional charges and whole-bill discounts', () => {
  test('adds multiple untaxed charges after GST', () => {
    const bill = calculatePosBill(items, options);
    expect(bill).toMatchObject({ subtotal: 1000, taxTotal: 180, additionalChargesTotal: 350, total: 1530 });
    expect(bill.additionalCharges.map(charge => charge.label)).toEqual(['Installation', 'Delivery']); reconcile(bill);
  });
  test.each([['amount', 153], ['percent', 10]])('%s discount reduces the complete bill before rounding', (type, value) => {
    const bill = calculatePosBill(items, { ...options, billDiscount: { type, value } });
    expect(bill).toMatchObject({ total: 1377, billDiscountAmount: 153, subtotal: 900, taxTotal: 162, additionalChargesTotal: 315 });
    reconcile(bill);
  });
  test.each([false, true])('mixed GST rates, tiny amounts and rounding preserve paise (interstate %s)', interstate => {
    const mixed = [...items, { quantity: 3, unitPrice: 10.01, discountPercent: 7, gstRate: 5, hsn: '1234' }];
    const bill = calculatePosBill(mixed, { ...options, interstate, roundOff: true, billDiscount: { type: 'amount', value: 57.13 } });
    expect(bill.billDiscountAmount).toBe(57.13); expect(Number.isInteger(bill.total)).toBe(true); reconcile(bill);
    for (const field of ['taxable', 'cgst', 'sgst', 'igst']) expect(toPaise(bill.taxGroups.reduce((sum, group) => sum + group[field], 0))).toBe(toPaise(field === 'taxable' ? bill.subtotal : bill[field]));
  });
  test('100 percent discount never produces negative tax, charges or totals', () => {
    const bill = calculatePosBill(items, { ...options, billDiscount: { type: 'percent', value: 100 } });
    expect(bill.total).toBe(0); expect(bill.taxTotal).toBe(0); expect(bill.additionalChargesTotal).toBe(0); reconcile(bill);
  });
  test('server input strips computed charges, validates money and defaults discount visibility to hidden', () => {
    const input = posSaleSchema.parse(posInput({ additionalCharges: [{ label: 'Installation', amount: 300, netAmount: 1 }] }));
    expect(input.additionalCharges).toEqual([{ label: 'Installation', amount: 300 }]);
    expect(input.showBillDiscountOnInvoice).toBe(false); expect(input.items[0].showDiscountOnInvoice).toBeUndefined();
    for (const charge of [{ label: '', amount: 1 }, { label: 'Test', amount: -1 }, { label: 'Test', amount: 0.001 }]) expect(posSaleSchema.safeParse(posInput({ additionalCharges: [charge] })).success).toBe(false);
    expect(validatePosAdjustments({ items, ...options, billDiscount: { type: 'amount', value: 1531 } })).toHaveLength(1);
    expect(posSaleSchema.safeParse(posInput({ billDiscount: { type: 'percent', value: 101 } })).success).toBe(false);
  });
  test('sale snapshots preserve fees, allocated discount amounts and visibility choices', () => {
    const bill = calculatePosBill(items.map(item => ({ ...item, showDiscountOnInvoice: true })), { ...options, billDiscount: { type: 'percent', value: 10 }, showBillDiscountOnInvoice: true });
    const sale = new PosSale(bill);
    expect(sale.additionalCharges[0].netAmount).toBe(270);
    expect(sale.billDiscountAmount).toBe(153); expect(sale.billDiscount.type).toBe('percent');
    expect(sale.showBillDiscountOnInvoice).toBe(true); expect(sale.items[0].showDiscountOnInvoice).toBeUndefined();
    expect(invoiceEditSchema.safeParse({ customer: posInput().customer, notes: '', expectedUpdatedAt: new Date().toISOString(), billDiscount: { type: 'amount', value: 1 } }).success).toBe(false);
  });
});
