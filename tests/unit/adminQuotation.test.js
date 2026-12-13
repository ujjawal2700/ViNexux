import { expect, test } from '@jest/globals';
import { calculateManualQuotation, quotationProductPath } from '../../shared/adminQuotation.js';
import { adminCreateQuotationSchema, adminQuotationStatusSchema } from '../../backend/src/validators/adminQuotation.validator.js';
import { generateAdminQuotationPdf } from '../../backend/src/services/adminQuotationPdf.service.js';
import { PDFDocument, PDFName } from '../../backend/node_modules/pdf-lib/es/index.js';
const lines = [{ name: 'Camera', quantity: 2, unitPrice: 100 }, { name: 'Installation', quantity: 1, unitPrice: 50 }];

test('manual quotation totals preserve paise and split GST correctly', () => {
  expect(calculateManualQuotation(lines, 18, 'Rajasthan', 'Rajasthan')).toMatchObject({ subtotal: 250, cgst: 22.5, sgst: 22.5, igst: 0, total: 295 });
  expect(calculateManualQuotation(lines, 18, 'Delhi', 'Rajasthan')).toMatchObject({ subtotal: 250, cgst: 0, sgst: 0, igst: 45, total: 295 });
  expect(calculateManualQuotation([{ name: 'Service', quantity: 3, unitPrice: .1 }], 0, 'Delhi', 'Delhi')).toMatchObject({ subtotal: .3, total: 0, roundOff: -.3 });
  expect(() => calculateManualQuotation([{ name: 'Too large', quantity: 1000, unitPrice: 10000000 }], 18, 'Delhi', 'Delhi')).toThrow('cannot exceed');
});

test('admin quotation validation rejects forged totals, unsupported recipients and invalid statuses', () => {
  const valid = { userId: '507f1f77bcf86cd799439011', requestId: 'a6d63dc4-24db-4160-9f9b-1b2ced849bba', title: 'Warehouse option A', lines, gstRate: 18, state: 'Rajasthan', terms: 'Valid for seven days.', validityDays: 7 };
  expect(adminCreateQuotationSchema.body.safeParse(valid).success).toBe(true);
  for (const changes of [{ title: '' }, { lines: [] }, { total: 1 }, { status: 'sent' }, { gstRate: -1 }, { lines: [{ ...lines[0], quantity: 1.5 }] }]) expect(adminCreateQuotationSchema.body.safeParse({ ...valid, ...changes }).success).toBe(false);
  expect(adminQuotationStatusSchema.body.safeParse({ status: 'sent', expectedVersion: 0 }).success).toBe(false);
});

test('admin PDF includes the shipped logo and watermark on every overflow page', async () => {
  const quote = { source: 'admin', title: 'Warehouse option A', quoteNumber: 'VNQ-TEST', createdAt: new Date(), expiresAt: new Date(Date.now() + 86400000), seller: { name: 'VI Nexus', address: 'Kota', email: 'seller@example.test', state: 'Rajasthan' }, customer: { name: 'Customer', email: 'customer@example.test', address: 'Warehouse, Kota', phone: '9876543210', message: 'Site requirements' }, selection: { state: 'Rajasthan' }, pricing: calculateManualQuotation(Array.from({ length: 45 }, (_, index) => ({ name: `Camera and installation service ${index + 1}`, quantity: 1, unitPrice: 100 })), 18, 'Rajasthan', 'Rajasthan'), terms: 'Prices valid for seven days.' };
  const buffer = await generateAdminQuotationPdf(quote);
  expect(buffer.subarray(0, 4).toString()).toBe('%PDF');
  const pdf = await PDFDocument.load(buffer);
  expect(pdf.getPageCount()).toBeGreaterThan(1);
  expect(pdf.getAuthor()).toBe('VI Nexus');
  expect(pdf.getTitle()).toContain('Warehouse option A');
  for (const page of pdf.getPages()) {
    const resources = page.node.Resources();
    expect(resources.get(PDFName.of('XObject'))).toBeDefined();
    const states = pdf.context.lookup(resources.get(PDFName.of('ExtGState')));
    expect(states.keys().some(key => pdf.context.lookup(states.get(key)).get(PDFName.of('ca'))?.asNumber() === .065)).toBe(true);
  }
});


test('product links are generated only from catalog identifiers and retain the selected variant', () => {
  const productId = '507f1f77bcf86cd799439021', variantId = '507f1f77bcf86cd799439022';
  expect(quotationProductPath({ productId })).toBe(`/products/${productId}`);
  expect(quotationProductPath({ productId, variantId })).toBe(`/products/${productId}?variant=${variantId}`);
  expect(quotationProductPath({ productId: 'javascript:alert(1)' })).toBe('');
  expect(quotationProductPath({ name: 'Custom installation service' })).toBe('');
});

test('PDF product links are clickable URI annotations and manual services have no injected links', async () => {
  const productId = '507f1f77bcf86cd799439021', variantId = '507f1f77bcf86cd799439022';
  const quote = { source: 'admin', title: 'Linked equipment', quoteNumber: 'VNQ-LINKS', createdAt: new Date(), expiresAt: new Date(Date.now() + 86400000), seller: { name: 'VI Nexus', address: 'Kota', email: 'seller@example.test', state: 'Rajasthan' }, customer: { name: 'Customer', email: 'customer@example.test', address: 'Kota', phone: '9876543210', message: '' }, selection: { state: 'Rajasthan' }, pricing: calculateManualQuotation([{ name: 'Camera 4MP', productId, variantId, modelNumber: 'CAM-4MP', quantity: 1, unitPrice: 100 }, { name: 'Installation', quantity: 1, unitPrice: 25 }], 18, 'Rajasthan', 'Rajasthan'), terms: 'Valid seven days.' };
  const pdf = await PDFDocument.load(await generateAdminQuotationPdf(quote));
  const destinations = [];
  for (const page of pdf.getPages()) for (const ref of page.node.Annots()?.asArray() || []) {
    const action = pdf.context.lookup(ref).lookup(PDFName.of('A'));
    if (action) destinations.push(action.get(PDFName.of('URI')).decodeText());
  }
  expect(destinations.length).toBeGreaterThan(0);
  expect(new Set(destinations)).toEqual(new Set([`https://vinexus.in/products/${productId}?variant=${variantId}`]));
});
