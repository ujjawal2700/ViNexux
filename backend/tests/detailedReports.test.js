import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { config } from '../src/config/env.js';
import { Product } from '../src/models/Product.js';
import { PosSale } from '../src/models/PosSale.js';
import { Enquiry } from '../src/models/Enquiry.js';
import { Category } from '../src/models/Category.js';
import { Brand } from '../src/models/Brand.js';
import { DealerProfile } from '../src/models/DealerProfile.js';
import { User } from '../src/models/User.js';
import { CctvQuote } from '../src/models/CctvQuote.js';
import { detailedReportQuery, getDetailedReport } from '../src/services/detailedReport.service.js';
import { detailedReportExcel, detailedReportPdf } from '../src/services/detailedReportExport.service.js';
import { generateUniqueEnquiryNumber } from '../src/services/enquiry.service.js';
import { posService } from '../src/services/pos.service.js';
import { posListSchema } from '../src/validators/pos.validator.js';
import { REPORT_DEFINITIONS } from '../../shared/reportDefinitions.js';
import ExcelJS from 'exceljs';
import { writeFile } from 'node:fs/promises';
const id = () => new mongoose.Types.ObjectId();
const category = id(), brand = id(), product = id(), admin = id(), user = id();
const createdAt = new Date('2026-11-28T18:45:00Z'); // 29 November, 00:15 IST
const parse = query => detailedReportQuery.parse(query);
before(async () => {
  await mongoose.connect(config.mongodbUri, { autoIndex: false });
  await Category.collection.insertOne({ _id: category, name: 'Cameras', isActive: true, createdAt });
  await Brand.collection.insertOne({ _id: brand, name: 'Test brand', isActive: true, createdAt });
  await Product.collection.insertMany([{ _id: product, name: 'Camera [A]', sku: 'CAM-1', categoryId: category, brandId: brand, stockQuantity: 3, standardPrice: 200, dealerPrice: 150, isActive: true, isOnDemand: true, createdAt }, { name: 'Empty', stockQuantity: 0, standardPrice: 50, isActive: false, createdAt }]);
  await User.collection.insertMany([{ _id: admin, role: 'admin', fullName: 'Report Admin' }, { _id: user, role: 'customer', fullName: 'Report Customer', email: 'report@example.test', accountStatus: 'active', createdAt }]);
  await DealerProfile.collection.insertOne({ userId: user, companyName: 'Test business', status: 'approved', gstin: '08ABCDE1234F1Z5', city: 'Kota', state: 'Rajasthan', createdAt });
  const items = [{ productId: product, productName: 'Camera [A]', sku: 'CAM-1', quantity: 2, priceShown: 100, lineTotal: 200, unitPrice: 100, cgst: 9, sgst: 9, returnedQuantity: 1 }];
  await Enquiry.collection.insertMany([{ enquiryNumber: 'VNX-000001', userType: 'customer', source: 'storefront', status: 'new', enquiryType: 'on-demand', contactName: 'Report Customer', items, assignedTo: admin, deliveryAddress: { city: 'Kota', state: 'Rajasthan' }, message: 'Need delivery', createdAt }, { enquiryNumber: 'B2B-000001', userType: 'dealer', source: 'whatsapp', status: 'completed', items, contactName: 'Dealer', createdAt }]);
  await PosSale.collection.insertMany([
    { invoiceNumber: 'B2C-INV-1', documentType: 'invoice', billType: 'b2c', status: 'completed', paymentStatus: 'partial', customer: { name: 'Buyer', city: 'Kota', state: 'Rajasthan' }, items, total: 200, returnedAmount: 100, totalQuantity: 2, paidAmount: 80, balanceDue: 20, refundDue: 0, payments: [{ method: 'cash', amount: 80 }], returns: [{ reason: 'Damaged', items: [{ productId: product, quantity: 1 }], amount: 100, createdAt }], createdAt },
    { invoiceNumber: 'B2B-INV-1', documentType: 'invoice', billType: 'b2b', status: 'completed', paymentStatus: 'paid', customer: { name: 'Dealer' }, items, total: 300, returnedAmount: 0, totalQuantity: 2, paidAmount: 300, balanceDue: 0, createdAt },
    { invoiceNumber: 'VOID', documentType: 'invoice', billType: 'b2b', status: 'voided', paymentStatus: 'unpaid', customer: { name: 'Voided' }, items, total: 500, returnedAmount: 0, createdAt },
    { invoiceNumber: 'DN-1', documentType: 'delivery-note', billType: 'b2b', status: 'completed', paymentStatus: 'unpaid', customer: { name: 'Delivery' }, items, total: 400, totalQuantity: 2, createdAt },
  ]);
  await CctvQuote.collection.insertOne({ quoteNumber: 'QUOTE-1', customer: { name: 'Quotation buyer' }, pricing: { total: 250 }, selection: { state: 'Rajasthan', systemType: 'HD' }, status: 'new', createdAt });
});
after(async () => { await mongoose.disconnect(); });
test('every report executes against MongoDB with readable projected records', async () => {
  for (const type of Object.keys(REPORT_DEFINITIONS)) {
    const report = await getDetailedReport(parse({ type }));
    assert.ok(report.total > 0, `${type} should contain fixture data`);
    assert.ok(!JSON.stringify(report).includes('passwordHash'));
  }
});
test('IST whole-day and overnight time filters include midnight and exclude adjacent days', async () => {
  assert.equal((await getDetailedReport(parse({ type: 'sales', from: '2026-11-29', to: '2026-11-29', startTime: '23:00', endTime: '01:00' }))).total, 3);
  assert.equal((await getDetailedReport(parse({ type: 'sales', to: '2026-11-28' }))).total, 0);
  assert.equal((await getDetailedReport(parse({ type: 'sales', startTime: '01:00' }))).total, 0);
});
test('business/customer, status, payments, products, stock, references and literal search filter correctly', async () => {
  assert.equal((await getDetailedReport(parse({ type: 'sales', billType: 'b2b', saleStatus: 'completed' }))).total, 1);
  assert.equal((await getDetailedReport(parse({ type: 'sales', billType: 'b2c', paymentMethod: 'cash', minAmount: 200, maxAmount: 200 }))).total, 1);
  assert.equal((await getDetailedReport(parse({ type: 'sales' }))).summary.netSales, 400);
  assert.equal((await getDetailedReport(parse({ type: 'products', search: '[A]', stock: 'low-stock', categoryId: String(category), brandId: String(brand), onDemand: 'true' }))).summary.stockValue, 600);
  assert.equal((await getDetailedReport(parse({ type: 'products', stock: 'out-of-stock' }))).total, 1);
  const enquiry = await getDetailedReport(parse({ type: 'enquiries', billType: 'b2c', enquiryType: 'on-demand', assignedTo: String(admin), productId: String(product), city: 'kota' }));
  assert.equal(enquiry.total, 1); assert.equal(enquiry.rows[0].assigned, 'Report Admin'); assert.equal(enquiry.summary.amount, 200);
  assert.equal((await getDetailedReport(parse({ type: 'quotations', state: 'Rajasthan' }))).total, 1);
  const whatsapp = await getDetailedReport(parse({ type: 'whatsapp' })); assert.equal(whatsapp.total, 1); assert.equal(whatsapp.rows[0].channel, 'B2B');
  const returns = await getDetailedReport(parse({ type: 'returns', productId: String(product) })); assert.equal(returns.summary.amount, 100); assert.match(returns.rows[0].items, /Camera/);
});
test('pagination summary and full exports use the same filters, Excel preserves numeric cells and PDF is generated', async () => {
  const query = parse({ type: 'sales', limit: 1, sortBy: 'amount', sortOrder: 'asc' });
  const page = await getDetailedReport(query), full = await getDetailedReport(query, true);
  assert.equal(page.rows.length, 1); assert.equal(full.rows.length, 3); assert.deepEqual(page.summary, full.summary); assert.equal(page.rows[0].amount, 200);
  const buffer = await detailedReportExcel(full), workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(buffer);
  const sheet = workbook.getWorksheet('Details'); assert.equal(sheet.rowCount, 4);
  const amountColumn = full.columns.findIndex(c => c.key === 'amount') + 1; assert.equal(typeof sheet.getRow(2).getCell(amountColumn).value, 'number');
  const pdf = await detailedReportPdf(full); assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
  await writeFile('/tmp/vinexus-detailed-report.pdf', pdf); await writeFile('/tmp/vinexus-detailed-report.xlsx', buffer);
});
test('new lead sequences are independent and atomic under simultaneous requests', async () => {
  const results = await Promise.all(Array.from({ length: 20 }, (_, index) => generateUniqueEnquiryNumber(index % 2 ? 'dealer' : 'customer')));
  assert.equal(new Set(results).size, 20);
  for (const prefix of ['B2B', 'B2C']) { const numbers = results.filter(v => v.startsWith(prefix)).map(v => Number(v.split('-')[1])).sort((a, b) => a - b); assert.deepEqual(numbers, Array.from({ length: 10 }, (_, i) => i + 1)); }
});
test('sale register validates and applies bill type to listing and export filters', async () => {
  const query = posListSchema.parse({ billType: 'b2b' }); assert.equal(posService.buildFilter(query).billType, 'b2b');
  const result = await posService.listSales(query); assert.equal(result.total, 2); assert.ok(result.sales.every(row => row.billType === 'b2b'));
  assert.ok(!('billType' in posService.buildFilter(posListSchema.parse({}))));
});
test('invalid dates, amounts, sort keys and incompatible filters are rejected', () => {
  for (const q of [{ from: '2026-02-30' }, { from: '2026-12-01', to: '2026-11-01' }, { startTime: '25:00' }, { minAmount: 10, maxAmount: 1 }, { sortBy: 'passwordHash' }, { type: 'customers', billType: 'b2b' }, { productId: 'bad' }]) assert.equal(detailedReportQuery.safeParse(q).success, false);
});
