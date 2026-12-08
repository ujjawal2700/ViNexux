import { expect, test } from '@jest/globals';
import ExcelJS from '../../backend/node_modules/exceljs/excel.js';
import { posInvoiceFixture } from '../helpers/posFixture.js';
import { returnReportRows } from '../../backend/src/services/posReturnReport.service.js';
import { generatePosExport } from '../../backend/src/services/posExport.service.js';

test('returns identify customer, GSTIN, model, quantity and linked versus unallocated refunds', async () => {
  const sale = posInvoiceFixture();
  sale.customer.gstin = '08ABCDE1234F1Z5';
  sale.returns = [{ requestId: 'return-1', creditNoteNumber: 'CN-001', createdAt: new Date(), amount: 3550, reason: 'Damaged camera', items: [{ productId: sale.items[0].productId, quantity: 1 }] }];
  sale.refunds = [{ requestId: 'return-1', creditNoteNumber: 'CN-001', method: 'upi', amount: 1000, reference: 'UPI-123', createdAt: new Date() }, { requestId: 'later-refund', method: 'bank', amount: 500, reference: 'BANK-456', createdAt: new Date() }];
  sale.refundDue = 2050;
  const [row] = returnReportRows(sale);
  expect(row).toMatchObject({ customerName: sale.customer.name, phone: sale.customer.phone, gstin: sale.customer.gstin, invoiceRefunded: 1500, refundDue: 2050, refundStatus: 'Refund pending on invoice' });
  expect(row.items).toContain('Qty: 1'); expect(row.items).toContain(sale.items[0].modelNumber);
  expect(row.linkedRefunds).toContain('UPI-123'); expect(row.linkedRefunds).not.toContain('BANK-456');
  expect(row.otherRefunds).toContain('Bank transfer'); expect(row.otherRefunds).toContain('BANK-456');
  const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(await generatePosExport([sale]));
  const returns = workbook.getWorksheet('Returns');
  const values = Object.fromEntries(returns.getRow(1).values.slice(1).map((header, index) => [header, returns.getRow(2).getCell(index + 1).value]));
  expect(values['Customer GSTIN']).toBe(sale.customer.gstin);
  expect(values['Refunds linked to this return']).toContain('UPI-123');
  expect(values['Invoice refund still due']).toBe(2050);
  const headers = workbook.getWorksheet('Offline sales').getRow(1).values;
  for (const header of ['Taxable value', 'CGST', 'SGST', 'IGST']) expect(headers).toContain(header);
});

test('freight and returns export separate taxable value, CGST, SGST and IGST with reconciling totals', async () => {
  const { calculatePosBill } = await import('../../shared/posBilling.js');
  const sale = posInvoiceFixture();
  Object.assign(sale, calculatePosBill(sale.items, { ...sale, freight: { amount: 100, gstRate: 18 }, roundOff: false }));
  sale.returns = [1, 2].map((number) => ({ requestId: `return-${number}`, creditNoteNumber: `CN-${number}`, createdAt: new Date(), amount: sale.items[0].lineTotal / 2, reason: 'Returned', items: [{ productId: sale.items[0].productId, quantity: 1 }] }));
  const rows = returnReportRows(sale);
  for (const field of ['taxable', 'cgst', 'sgst', 'igst']) expect(Math.round(rows.reduce((sum, row) => sum + row[field], 0) * 100)).toBe(Math.round(sale.items[0][field] * 100));
  const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(await generatePosExport([sale]));
  const values = name => Object.fromEntries(workbook.getWorksheet(name).getRow(1).values.slice(1).map((header, i) => [header, workbook.getWorksheet(name).getRow(2).getCell(i + 1).value]));
  expect(values('Offline sales')).toMatchObject({ 'Freight before GST': 100, 'Freight taxable after discount': 100, 'Freight CGST': 9, 'Freight SGST': 9, 'Freight IGST': 0, 'Freight total after discount': 118 });
  expect(values('Returns')).toMatchObject({ 'Returned quantity': 1, 'Taxable value': rows[0].taxable, 'CGST': rows[0].cgst, 'SGST': rows[0].sgst, 'IGST': 0 });
  expect(values('Return line items')).toMatchObject({ 'HSN/SAC': sale.items[0].hsn, 'SKU': sale.items[0].sku, 'Returned quantity': 1, 'GST %': 18, 'Taxable value': rows[0].taxable });
});
