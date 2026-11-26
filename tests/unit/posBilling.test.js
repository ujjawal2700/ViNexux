import { calculatePosReturn } from '../../shared/posReturns.js';
import { returnSchema } from '../../backend/src/validators/pos.validator.js';
import { requireReturnSuperAdmin } from '../../backend/src/routes/pos.routes.js';
import { adminArrivalService } from '../../backend/src/services/adminArrival.service.js';
import { beforeEach, afterEach, describe, expect, jest, test } from '@jest/globals';
import mongoose from '../../backend/node_modules/mongoose/index.js';
import ExcelJS from '../../backend/node_modules/exceljs/excel.js';
import { PosSale, PosCounter, PosSettings } from '../../backend/src/models/PosSale.js';
import { Product } from '../../backend/src/models/Product.js';
import { posService } from '../../backend/src/services/pos.service.js';
import { posCustomerService } from '../../backend/src/services/posCustomer.service.js';
import { generatePosInvoice } from '../../backend/src/services/posInvoice.service.js';
import { generatePosExport } from '../../backend/src/services/posExport.service.js';
import { posSaleSchema, posSellerSchema } from '../../backend/src/validators/pos.validator.js';
import { calculatePosBill, financialYear, amountInWords, buildPosWhatsAppLink, POS_SELLER_DEFAULTS } from '../../shared/posBilling.js';
import { posInput, posInvoiceFixture, posAdminId, posProductId } from '../helpers/posFixture.js';
import { randomUUID } from 'node:crypto';

beforeEach(() => jest.spyOn(adminArrivalService, 'publish').mockResolvedValue());
afterEach(() => jest.restoreAllMocks());

describe('POS calculation and input validation', () => {
  test('reproduces the reference invoice totals and rounding', () => {
    const input = posInput();
    expect(calculatePosBill(input.items, input)).toMatchObject({ subtotal: 6016.94, cgst: 541.52, sgst: 541.52, taxTotal: 1083.04, roundOffAmount: 0.02, total: 7100 });
  });
  test('inclusive prices and discounts reconcile without losing paise', () => {
    const input = posInput({ taxMode: 'inclusive', roundOff: false });
    input.items[0].unitPrice = 3550; input.items[0].discountPercent = 10;
    const result = calculatePosBill(input.items, input);
    expect(result.total).toBe(6390);
    expect(result.itemsTotal).toBe(7100); expect(result.discountTotal).toBe(710);
    expect(Math.round((result.subtotal + result.cgst + result.sgst) * 100)).toBe(639000);
  });
  test('interstate bills use IGST and reconcile HSN groups', () => {
    const input = posInput();
    const result = calculatePosBill(input.items, { ...input, interstate: true });
    expect(result).toMatchObject({ cgst: 0, sgst: 0, igst: 1083.05, total: 7100 });
    expect(result.taxGroups[0].igst).toBe(result.igst);
  });
  test('Indian financial year changes at midnight IST on April 1', () => {
    expect(financialYear('2026-03-31T18:29:59Z')).toBe('25-26');
    expect(financialYear('2026-03-31T18:30:00Z')).toBe('26-27');
  });
  test('amount words support Indian grouping and paise', () => {
    expect(amountInWords(7100)).toBe('INR Seven Thousand One Hundred Only');
    expect(amountInWords(1083.04)).toBe('INR One Thousand Eighty Three and Four paise Only');
    expect(amountInWords(100000)).toBe('INR One Lakh Only');
  });
  test('WhatsApp uses wa.me with a reviewed message and invoice link', () => {
    const invoice = posInvoiceFixture();
    const url = new URL(buildPosWhatsAppLink(invoice, 'https://example.com/api/pos/invoices/secret'));
    expect(url.hostname).toBe('wa.me'); expect(url.pathname).toBe('/919876543210');
    expect(url.searchParams.get('text')).toContain('https://example.com/api/pos/invoices/secret');
  });
  test('validates B2C details and rejects malformed quantities / money / serials', () => {
    expect(posSaleSchema.safeParse(posInput()).success).toBe(true);
    for (const change of [{ quantity: 0 }, { quantity: 1.5 }, { unitPrice: 0.001 }, { hsn: '' }, { serialNumbers: ['same', 'same'] }]) {
      const input = posInput(); Object.assign(input.items[0], change);
      expect(posSaleSchema.safeParse(input).success).toBe(false);
    }
    const duplicate = posInput(); duplicate.items.push({ ...duplicate.items[0] });
    expect(posSaleSchema.safeParse(duplicate).success).toBe(false);
    const badCustomer = posInput(); badCustomer.customer.pincode = '1';
    expect(posSaleSchema.safeParse(badCustomer).success).toBe(false);
    expect(posSellerSchema.safeParse(POS_SELLER_DEFAULTS).success).toBe(true);
  });
  test('date filters use IST inclusive days and escape regular expressions', () => {
    const filter = posService.buildFilter({ from: '2026-10-13', to: '2026-10-13', search: 'a.*b' });
    expect(filter.createdAt.$gte.toISOString()).toBe('2026-10-12T18:30:00.000Z');
    expect(filter.createdAt.$lt.toISOString()).toBe('2026-10-13T18:30:00.000Z');
    expect(filter.$or[0].invoiceNumber.test('axxxb')).toBe(false);
  });
});

// Transaction test double snapshots committed data. Every stock and sale write
// must use the same session; failures restore all data, including the counter.
const setup = ({ stock = 10, retry = false, variants = [], extraProducts = [] } = {}) => {
  let records = new Map(), stocks = new Map([[posProductId, stock], ...extraProducts]), sequence = 0;
  let optionStock = new Map(variants.map(option => [option._id, option.stockQuantity]));
  const session = { endSession: jest.fn().mockResolvedValue(undefined) };
  session.withTransaction = jest.fn(async operation => {
    const previous = { records: structuredClone(records), stocks: structuredClone(stocks), optionStock: structuredClone(optionStock), sequence };
    const restore = () => { records = structuredClone(previous.records); stocks = structuredClone(previous.stocks); optionStock = structuredClone(previous.optionStock); sequence = previous.sequence; };
    try { await operation(); if (retry) { restore(); await operation(); } }
    catch (error) { restore(); throw error; }
  });
  jest.spyOn(mongoose, 'startSession').mockResolvedValue(session);
  jest.spyOn(posCustomerService, 'persist').mockImplementation(async (customer, _adminId, used) => {
    expect(used).toBe(session); return { user: { _id: '507f1f77bcf86cd799439025' }, customer };
  });
  const query = lookup => ({ select() { return this; }, session(used) { if (used !== null) expect(used).toBe(session); return Promise.resolve(lookup()); },
    then(resolve, reject) { return Promise.resolve(lookup()).then(resolve, reject); } });
  jest.spyOn(PosSale, 'exists').mockImplementation(filter => query(() => [...records.values()].find(r => r.invoiceNumber === filter.invoiceNumber) || null));
  const doc = record => record ? new PosSale(record) : null;
  jest.spyOn(PosSale, 'findOne').mockImplementation(filter => query(() => doc([...records.values()].find(r => r.requestId === filter.requestId))));
  jest.spyOn(PosSale, 'findById').mockImplementation(id => query(() => doc(records.get(String(id)))));
  jest.spyOn(PosSale.prototype, 'save').mockImplementation(async function (options) {
    expect(options.session).toBe(session);
    records.set(String(this._id), JSON.parse(JSON.stringify(this.toObject()))); return this;
  });
  jest.spyOn(PosSettings, 'findById').mockReturnValue({ lean: async () => null });
  jest.spyOn(PosCounter, 'findOneAndUpdate').mockImplementation(async (_filter, _update, options) => {
    expect(options.session).toBe(session); return { sequence: ++sequence };
  });
  jest.spyOn(Product, 'findOneAndUpdate').mockImplementation(async (filter, update, options) => {
    expect(options.session).toBe(session);
    const id = String(filter._id), current = stocks.get(id);
    if (current === undefined || filter.stockQuantity && current < filter.stockQuantity.$gte) return null;
    const selected = filter.variants?.$elemMatch;
    if (selected) {
      const available = optionStock.get(String(selected._id));
      if (available === undefined || selected.stockQuantity?.$gte > available) return null;
      optionStock.set(String(selected._id), available + update.$inc['variants.$.stockQuantity']);
    } else if (variants.length && filter['variants.0']) return null;
    stocks.set(id, current + update.$inc.stockQuantity);
    return { _id: id, name: 'Camera', sku: 'CAM-1', modelNumber: 'CAM-MODEL', variants: variants.map(option => ({ ...option, stockQuantity: optionStock.get(option._id) })) };
  });
  return { stock: () => stocks.get(posProductId), productStock: id => stocks.get(id), optionStock: variantId => optionStock.get(variantId), records: () => records, session };
};

describe('POS transactional stock and payment lifecycle', () => {
  test('stock deduction and invoice save commit together; retry never duplicates', async () => {
    const state = setup({ retry: true }); const input = posInput();
    const sale = await posService.createSale(input, posAdminId);
    const repeat = await posService.createSale(input, posAdminId);
    expect(String(repeat._id)).toBe(String(sale._id)); expect(state.stock()).toBe(8); expect(state.records().size).toBe(1);
    expect(sale).toMatchObject({ total: 7100, paidAmount: 7100, balanceDue: 0, paymentStatus: 'paid' });
    expect(sale.shareToken).toMatch(/^[a-f\d]{64}$/);
    expect(adminArrivalService.publish).toHaveBeenCalledTimes(1);
    expect(adminArrivalService.publish).toHaveBeenCalledWith(sale, 'sale');
  });
  test('dealer numbers are unique and retail sequence skips custom numbers without duplicating stock', async () => {
    const state = setup();
    const number = `VI/${financialYear()}/000001`;
    const dealer = posInput({ billType: 'b2b', invoiceNumber: number });
    const saved = await posService.createSale(dealer, posAdminId);
    expect(saved.invoiceNumber).toBe(number);
    await expect(posService.createSale({ ...dealer, requestId: randomUUID() }, posAdminId)).rejects.toMatchObject({ statusCode: 409 });
    expect(state.stock()).toBe(8);
    const retail = await posService.createSale(posInput({ invoiceNumber: 'IGNORED-RETAIL-NUMBER' }), posAdminId);
    expect(retail.invoiceNumber).toBe(`VI/${financialYear()}/000002`);
    expect(state.records().size).toBe(2); expect(state.stock()).toBe(6);
    await expect(posService.createSale(posInput({ billType: 'b2b' }), posAdminId)).rejects.toMatchObject({ statusCode: 400 });
    expect(state.stock()).toBe(6);
  });
  test('insufficient stock rolls back the entire bill', async () => {
    const state = setup({ stock: 1 });
    await expect(posService.createSale(posInput(), posAdminId)).rejects.toMatchObject({ statusCode: 409 });
    expect(state.stock()).toBe(1); expect(state.records().size).toBe(0);
  });
  test('overpayment rolls back previously deducted stock', async () => {
    const state = setup();
    const input = posInput({ payments: [{ method: 'cash', amount: 8000, requestId: randomUUID() }] });
    await expect(posService.createSale(input, posAdminId)).rejects.toThrow('between zero and the document total');
    expect(state.stock()).toBe(10); expect(state.records().size).toBe(0);
  });
  test('historical unpaid invoices retain idempotent receipts', async () => {
    const state = setup(); const sale = await posService.createSale(posInput(), posAdminId);
    const stored = state.records().get(String(sale._id));
    stored.payments = []; stored.paidAmount = 0; stored.balanceDue = 7100; stored.paymentStatus = 'unpaid';
    const payment = { method: 'upi', amount: 1000, reference: 'UTR', requestId: randomUUID() };
    await posService.addPayment(sale._id, payment, posAdminId);
    const updated = await posService.addPayment(sale._id, payment, posAdminId);
    expect(updated).toMatchObject({ paidAmount: 1000, balanceDue: 6100, paymentStatus: 'partial' });
    expect(updated.payments).toHaveLength(1);
    await expect(posService.addPayment(sale._id, { ...payment, requestId: randomUUID(), amount: 7000 }, posAdminId)).rejects.toThrow('exceeds');
  });
  test('returns, voids and refunds restore stock and settle money once', async () => {
    const state = setup();
    const input = posInput({ payments: [{ method: 'cash', amount: 7100, requestId: randomUUID(), reference: '' }] });
    const sale = await posService.createSale(input, posAdminId);
    const request = { requestId: randomUUID(), reason: 'Faulty unit', items: [{ productId: posProductId, quantity: 1 }] };
    await posService.returnItems(sale._id, request, posAdminId);
    const returned = await posService.returnItems(sale._id, request, posAdminId);
    expect(state.stock()).toBe(9); expect(returned.returns).toHaveLength(1); expect(returned.refundDue).toBe(3550);
    await expect(posService.returnItems(sale._id, { ...request, requestId: randomUUID(), items: [{ productId: posProductId, quantity: 2 }] }, posAdminId)).rejects.toThrow('exceeds');
    await posService.voidSale(sale._id, 'Sale correction', posAdminId);
    const voided = await posService.voidSale(sale._id, 'Sale correction', posAdminId);
    expect(state.stock()).toBe(10); expect(voided.refundDue).toBe(7100);
    const refund = { requestId: randomUUID(), method: 'cash', amount: 7100, reference: '' };
    await posService.addPayment(sale._id, refund, posAdminId, true);
    const refunded = await posService.addPayment(sale._id, refund, posAdminId, true);
    expect(refunded).toMatchObject({ paidAmount: 0, refundDue: 0, balanceDue: 0 });
    expect(refunded.refunds).toHaveLength(1);
  });
  test('full returns reconcile the invoice round-off', async () => {
    const state = setup(); const sale = await posService.createSale(posInput(), posAdminId);
    const updated = await posService.returnItems(sale._id, { requestId: randomUUID(), reason: 'Customer return', items: [{ productId: posProductId, quantity: 2 }] }, posAdminId);
    expect(updated.returnedAmount).toBe(sale.total); expect(updated.balanceDue).toBe(0); expect(state.stock()).toBe(10);
  });
  test.each([[], [{ method: 'card', amount: 7100, requestId: randomUUID() }]].map(payments => [payments]))('new invoices reject invalid payment methods and missing payment instructions', async payments => {
    const state = setup();
    await expect(posService.createSale(posInput({ payments }), posAdminId)).rejects.toThrow('between zero and the document total');
    expect(state.stock()).toBe(10); expect(state.records().size).toBe(0);
  });
});

describe('POS document outputs', () => {
  test('generates an A4 PDF with the embedded invoice assets', async () => {
    const buffer = await generatePosInvoice(posInvoiceFixture());
    expect(buffer.subarray(0, 5).toString()).toBe('%PDF-'); expect(buffer.length).toBeGreaterThan(10000);
  });
  test('Excel exports typed amounts, original phones and item detail', async () => {
    const invoice = posInvoiceFixture(); invoice.customer.name = '=HYPERLINK("malicious")';
    const buffer = await generatePosExport([invoice]);
    const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(buffer);
    expect(workbook.worksheets.map(s => s.name)).toEqual(['Offline sales', 'Line items', 'Payments and refunds', 'Returns']);
    const sales = workbook.getWorksheet('Offline sales');
    expect(sales.getCell('D2').value).toBe(invoice.customer.name);
    expect(sales.getCell('E2').value).toBe('9876543210'); expect(sales.getCell('R2').value).toBe(7100);
    expect(sales.getCell('B2').value).toBeInstanceOf(Date);
    expect(sales.getCell('B2').value.toISOString()).toBe('2026-10-13T10:00:00.000Z');
    expect(workbook.getWorksheet('Line items').getCell('F2').value).toBe(2);
  });
});


describe('POS option stock lifecycle', () => {
  const first = '507f1f77bcf86cd799439071', second = '507f1f77bcf86cd799439072';
  const variants = () => [{ _id: first, name: '5m', sku: 'CABLE-5M', standardPrice: 150, dealerPrice: 120, stockQuantity: 4 },
    { _id: second, name: '10m', sku: 'CABLE-10M', standardPrice: 250, dealerPrice: 210, stockQuantity: 7 }];
  const input = () => {
    const bill = posInput(); bill.items[0] = { ...bill.items[0], variantId: first, quantity: 2, unitPrice: 150, serialNumbers: [] };
    bill.items.push({ ...bill.items[0], variantId: second, quantity: 3, unitPrice: 250 });
    bill.payments[0].amount = calculatePosBill(bill.items, bill).total; return bill;
  };
  test('sells two lengths separately and returns only the chosen length; void restores remaining quantities once', async () => {
    const state = setup({ stock: 11, variants: variants(), retry: true });
    const sale = await posService.createSale(input(), posAdminId);
    expect(sale.items.map(item => item.sku)).toEqual(['CABLE-5M', 'CABLE-10M']);
    expect(state.optionStock(first)).toBe(2); expect(state.optionStock(second)).toBe(4); expect(state.stock()).toBe(6);
    const request = { requestId: randomUUID(), reason: 'One 5m cable returned', items: [{ productId: posProductId, variantId: first, quantity: 1 }] };
    await posService.returnItems(sale._id, request, posAdminId);
    await posService.returnItems(sale._id, request, posAdminId);
    expect(state.optionStock(first)).toBe(3); expect(state.optionStock(second)).toBe(4);
    await posService.voidSale(sale._id, 'Void remaining sale', posAdminId);
    await posService.voidSale(sale._id, 'Repeated request', posAdminId);
    expect(state.optionStock(first)).toBe(4); expect(state.optionStock(second)).toBe(7); expect(state.stock()).toBe(11);
  });
  test('one insufficient option rolls back all earlier option deductions and the invoice', async () => {
    const state = setup({ stock: 11, variants: variants() }); const bill = input();
    bill.items[1].quantity = 8; bill.payments[0].amount = calculatePosBill(bill.items, bill).total;
    await expect(posService.createSale(bill, posAdminId)).rejects.toMatchObject({ statusCode: 409 });
    expect(state.optionStock(first)).toBe(4); expect(state.optionStock(second)).toBe(7); expect(state.records().size).toBe(0);
  });
  test('a parent-level request cannot bypass option selection to deduct pooled stock', async () => {
    const state = setup({ stock: 11, variants: variants() });
    await expect(posService.createSale(posInput(), posAdminId)).rejects.toMatchObject({ statusCode: 409 });
    expect(state.stock()).toBe(11);
  });
});


describe('sale returns and refund tracking', () => {
  test.each(['cash', 'upi', 'bank'])('return and immediate %s refund commit once with stock and credit-note linkage', async method => {
    const state = setup({ retry: true });
    const sale = await posService.createSale(posInput(), posAdminId);
    const input = { requestId: randomUUID(), reason: 'Customer returned one camera', items: [{ productId: posProductId, quantity: 1 }], refund: { method, reference: 'TXN-123' } };
    const updated = await posService.returnItems(sale._id, input, posAdminId);
    expect(updated.items[0].returnedQuantity).toBe(1);
    expect(updated.refunds).toHaveLength(1);
    expect(updated.refunds[0]).toMatchObject({ amount: 3550, method, reference: 'TXN-123', creditNoteNumber: updated.returns[0].creditNoteNumber });
    expect(updated).toMatchObject({ returnedAmount: 3550, paidAmount: 3550, refundDue: 0 });
    await posService.returnItems(sale._id, input, posAdminId);
    expect(state.stock()).toBe(9);
    expect((await posService.getSale(sale._id)).refunds).toHaveLength(1);
  });
  test('a pending partial return and a refunded remaining return preserve the older refund due', async () => {
    const state = setup(); const sale = await posService.createSale(posInput(), posAdminId);
    const input = { requestId: randomUUID(), reason: 'Customer return', items: [{ productId: posProductId, quantity: 1 }] };
    const first = await posService.returnItems(sale._id, input, posAdminId);
    expect(first.refundDue).toBe(3550); expect(first.refunds).toHaveLength(0);
    const second = await posService.returnItems(sale._id, { ...input, requestId: randomUUID(), refund: { method: 'upi', reference: 'UPI-SECOND' } }, posAdminId);
    expect(second.returnedAmount).toBe(7100); expect(second.refundDue).toBe(3550);
    expect(second.refunds[0].amount).toBe(3550); expect(state.stock()).toBe(10);
    await posService.addPayment(sale._id, { requestId: randomUUID(), method: 'bank', amount: 3550, reference: 'BANK-SETTLED' }, posAdminId, true);
    expect((await posService.getSale(sale._id)).refundDue).toBe(0);
  });
  test('rejects invalid quantities without restoring stock or altering the invoice', async () => {
    const state = setup(); const sale = await posService.createSale(posInput(), posAdminId);
    for (const quantity of [-1, 0, 0.5, 3]) await expect(posService.returnItems(sale._id, { requestId: randomUUID(), reason: 'Return', items: [{ productId: posProductId, quantity }] }, posAdminId)).rejects.toThrow('quantity');
    expect(state.stock()).toBe(8);
    expect((await posService.getSale(sale._id)).returns).toHaveLength(0);
  });
  test('preview uses the same invoice round-off allocation as saved returns', () => {
    const sale = posInvoiceFixture();
    expect(calculatePosReturn(sale, [{ productId: posProductId, quantity: 1 }])).toMatchObject({ creditAmount: 3550, allReturned: false });
    expect(calculatePosReturn(sale, [{ productId: posProductId, quantity: 2 }])).toMatchObject({ creditAmount: 7100, allReturned: true });
  });
  test('refund status accepts only supported methods and never accepts a client refund total', () => {
    const input = { requestId: randomUUID(), reason: 'Customer return', items: [{ productId: posProductId, quantity: 1 }] };
    expect(returnSchema.safeParse(input).success).toBe(true);
    for (const refund of [{ method: 'card' }, { method: 'cash', amount: 99999 }, { reference: 'missing method' }]) expect(returnSchema.safeParse({ ...input, refund }).success).toBe(false);
  });
  test('only super admins can record returns and refunds', () => {
    for (const user of [undefined, { role: 'dealer' }, { role: 'customer' }, { role: 'admin', isEmployee: true }]) {
      const next = jest.fn(); requireReturnSuperAdmin({ user }, {}, next);
      expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
    }
    const next = jest.fn(); requireReturnSuperAdmin({ user: { role: 'admin' } }, {}, next); expect(next).toHaveBeenCalledWith();
  });
  test('invoice search includes all product and model snapshots and legacy catalogue models', async () => {
    const product = new mongoose.Types.ObjectId();
    jest.spyOn(Product, 'find').mockReturnValue({ select: () => ({ lean: async () => [{ _id: product }] }) });
    const filter = await posService.salesFilter({ search: 'Model.*name' });
    for (const key of ['invoiceNumber', 'customer.name', 'customer.phone', 'items.productName', 'items.model', 'items.modelName', 'items.modelNumber', 'items.variantName', 'items.sku']) {
      expect(filter.$or.some(clause => clause[key]?.test?.('model.*NAME'))).toBe(true);
    }
    expect(filter.$or).toContainEqual({ 'items.productId': { $in: [product] } });
    expect(filter.$or[0].invoiceNumber.test('Model x name')).toBe(false);
  });
});


describe('invoice contact corrections', () => {
  test('updates invoice contact/delivery notes while retaining stock, amounts, ownership and return history', async () => {
    const state = setup(); const created = await posService.createSale(posInput(), posAdminId);
    const saved = state.records().get(String(created._id));
    saved.createdAt = saved.updatedAt = '2026-11-24T10:00:00.000Z';
    const original = structuredClone(saved);
    const updated = await posService.editSale(created._id, { expectedUpdatedAt: saved.updatedAt, customer: { ...saved.customer, name: 'Corrected invoice name', address: 'Updated street address', pincode: '' }, notes: 'Delivery after 5pm' });
    const result = JSON.parse(JSON.stringify(updated));
    expect(result.customer.name).toBe('Corrected invoice name');
    expect(result.shipping.address).toBe('Updated street address');
    expect(result.notes).toBe('Delivery after 5pm');
    for (const field of ['total', 'subtotal', 'taxTotal', 'customerId', 'invoiceNumber', 'items', 'payments', 'refunds', 'returns', 'returnedAmount', 'paidAmount']) expect(result[field]).toEqual(original[field]);
    expect(state.stock()).toBe(8);
  });
  test('rejects ownership changes, changed tax states, stale forms and voided invoices', async () => {
    const state = setup(); const created = await posService.createSale(posInput(), posAdminId);
    const saved = state.records().get(String(created._id)); saved.createdAt = saved.updatedAt = '2026-11-24T10:00:00.000Z';
    const request = { expectedUpdatedAt: saved.updatedAt, customer: { ...saved.customer }, notes: '' };
    await expect(posService.editSale(created._id, { ...request, customer: { ...request.customer, phone: '9888888888' } })).rejects.toThrow('owner phone');
    await expect(posService.editSale(created._id, { ...request, customer: { ...request.customer, state: 'Maharashtra', stateCode: '27' } })).rejects.toThrow('tax state');
    await expect(posService.editSale(created._id, { ...request, expectedUpdatedAt: '2026-11-23T10:00:00.000Z' })).rejects.toMatchObject({ statusCode: 409 });
    state.records().get(String(created._id)).status = 'voided';
    await expect(posService.editSale(created._id, request)).rejects.toThrow('Voided');
    expect(state.stock()).toBe(8);
  });
});


describe('full invoice corrections', () => {
  const prepare = async options => {
    const state = setup(options); const created = await posService.createSale(posInput(), posAdminId);
    const saved = state.records().get(String(created._id)); saved.createdAt = saved.updatedAt = '2026-11-24T10:00:00.000Z';
    const request = { expectedUpdatedAt: saved.updatedAt, editRequestId: randomUUID(), customer: { ...saved.customer }, notes: 'Corrected bill', taxMode: 'inclusive', roundOff: true, items: [{ ...posInput().items[0], unitPrice: 3550 }] };
    return { state, created, request };
  };
  test('increases quantity, collects only the difference, and retries once without duplicating stock or payment', async () => {
    const { state, created, request } = await prepare({ retry: true }); request.items[0].quantity = 3; request.settlement = { method: 'upi', reference: 'UPI-EXTRA' };
    const updated = await posService.editSale(created._id, request, posAdminId);
    expect(updated.total).toBe(10650); expect(updated.paidAmount).toBe(10650); expect(updated.balanceDue).toBe(0); expect(state.stock()).toBe(7);
    expect(updated.payments).toHaveLength(2); expect(updated.payments[1]).toMatchObject({ method: 'upi', amount: 3550, kind: 'invoice-adjustment' });
    expect(updated.revisions[0].before.total).toBe(7100); expect(updated.revisions[0].before.items[0].quantity).toBe(2);
    const retry = await posService.editSale(created._id, request, posAdminId);
    expect(retry.payments).toHaveLength(2); expect(retry.revisions).toHaveLength(1); expect(state.stock()).toBe(7);
  });
  test('price reductions refund the difference while preserving prior payments and allow later corrections', async () => {
    const { state, created, request } = await prepare(); request.items[0].unitPrice = 3000; request.settlement = { method: 'bank', reference: 'BANK-REFUND' };
    const updated = await posService.editSale(created._id, request, posAdminId);
    expect(updated.total).toBe(6000); expect(updated.refundDue).toBe(0); expect(updated.paidAmount).toBe(6000); expect(state.stock()).toBe(8);
    expect(updated.refunds[0]).toMatchObject({ amount: 1100, method: 'bank', kind: 'invoice-adjustment' }); expect(updated.payments).toHaveLength(1);
    request.editRequestId = randomUUID(); request.items[0].unitPrice = 3550;
    const restored = await posService.editSale(created._id, request, posAdminId);
    expect(restored.total).toBe(7100); expect(restored.paidAmount).toBe(7100); expect(restored.payments).toHaveLength(2); expect(restored.refunds).toHaveLength(1);
  });
  test('keeps additional payment pending if it was not collected', async () => {
    const { state, created, request } = await prepare(); request.items[0].quantity = 3;
    const updated = await posService.editSale(created._id, request, posAdminId);
    expect(updated).toMatchObject({ total: 10650, paidAmount: 7100, balanceDue: 3550, paymentStatus: 'partial' }); expect(updated.payments).toHaveLength(1); expect(state.stock()).toBe(7);
  });
  test('product replacement restores the old stock and deducts the new stock atomically', async () => {
    const replacement = '507f1f77bcf86cd799439088'; const { state, created, request } = await prepare({ extraProducts: [[replacement, 5]] });
    request.items = [{ ...request.items[0], productId: replacement, quantity: 1, serialNumbers: [], unitPrice: 5000 }];
    const updated = await posService.editSale(created._id, request, posAdminId);
    expect(state.stock()).toBe(10); expect(state.productStock(replacement)).toBe(4); expect(String(updated.items[0].productId)).toBe(replacement); expect(updated.refundDue).toBe(2100);
  });
  test('insufficient stock rolls back reductions, restores the original invoice, and retains payment history', async () => {
    const { state, created, request } = await prepare(); request.items = [{ ...request.items[0], productId: '507f1f77bcf86cd799439088' }];
    await expect(posService.editSale(created._id, request, posAdminId)).rejects.toMatchObject({ statusCode: 409 });
    expect(state.stock()).toBe(8); const saved = state.records().get(String(created._id)); expect(saved.total).toBe(7100); expect(saved.payments).toHaveLength(1); expect(saved.revisions).toHaveLength(0);
  });
  test('financial edits after a return are rejected while contact corrections remain available', async () => {
    const { state, created, request } = await prepare();
    await posService.returnItems(created._id, { requestId: randomUUID(), reason: 'Customer return', items: [{ productId: posProductId, quantity: 1 }] }, posAdminId);
    await expect(posService.editSale(created._id, request, posAdminId)).rejects.toMatchObject({ statusCode: 409 });
    const { items, taxMode, roundOff, ...contact } = request; contact.customer.name = 'Corrected name';
    const updated = await posService.editSale(created._id, contact, posAdminId);
    expect(updated.customer.name).toBe('Corrected name'); expect(updated.returnedAmount).toBe(3550); expect(state.stock()).toBe(9);
  });
});

test.each([0, 1000])('new invoices accept %s received and retain the unpaid balance', async amount => {
  setup();
  const sale = await posService.createSale(posInput({ payments: [{ method: 'cash', amount, requestId: randomUUID() }] }), posAdminId);
  expect(sale.paidAmount).toBe(amount); expect(sale.balanceDue).toBe(7100 - amount);
  expect(sale.paymentStatus).toBe(amount ? 'partial' : 'unpaid');
});
