import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import supertest from 'supertest';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { DealerProfile } from '../src/models/DealerProfile.js';
import { Product } from '../src/models/Product.js';
import { PosSale } from '../src/models/PosSale.js';
import { authService } from '../src/services/auth.service.js';
import { posInput, posProductId, posInvoiceFixture } from '../../tests/helpers/posFixture.js';

const request = supertest(app);
let token;
before(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  const admin = await User.create({ fullName: 'Search Admin', email: 'search-admin@example.test', role: 'admin', accountStatus: 'active' });
  token = (await authService.createSessionAndIssueTokens(admin, {})).accessToken;
});
after(async () => { await mongoose.disconnect(); });
const search = (text, billType = 'b2c') => request.get('/api/admin/pos/customers').auth(token, { type: 'bearer' }).query({ search: text, billType });
test('name search finds saved customers without invoices and distinguishes duplicate names; B2B includes firm names', async () => {
  for (const [index, address] of ['First Street', 'Second Street'].entries()) {
    await User.create({ fullName: 'Alex Kumar', email: `alex${index}@example.test`, phone: `987654321${index}`, role: 'customer', accountStatus: 'active', posBillingProfile: { address, city: 'Kota', state: 'Rajasthan' } });
  }
  await User.create({ fullName: 'Alex Blocked', email: 'blocked@example.test', phone: '9876543212', role: 'customer', accountStatus: 'blocked' });
  const dealer = await User.create({ fullName: 'Alex Dealer', email: 'dealer@example.test', phone: '9876543213', role: 'dealer', accountStatus: 'active' });
  await DealerProfile.create({ userId: dealer._id, companyName: 'Alex Security Firm', address: 'Dealer Street', city: 'Kota', state: 'Rajasthan' });
  const response = await search('Alex');
  assert.equal(response.status, 200); assert.equal(response.body.data.length, 2);
  assert.deepEqual(response.body.data.map(row => row.address).sort(), ['First Street', 'Second Street']);
  assert.deepEqual(response.body.data.map(row => row.phone).sort(), ['9876543210', '9876543211']);
  assert.equal((await search('Security', 'b2b')).body.data[0].name, 'Alex Security Firm');
  assert.deepEqual((await search('Alex.*')).body.data, [], 'Search treats punctuation literally');
  assert.deepEqual((await search('A')).body.data, []);
  await PosSale.create({ ...posInvoiceFixture(), customerId: null, invoiceNumber: 'LEGACY-SEARCH', shareToken: 'b'.repeat(64), customer: { ...posInput().customer, name: 'Legacy Buyer', phone: '9876543219' } });
  assert.equal((await search('Legacy Buyer')).body.data[0].phone, '9876543219');
});
test('past and future invoice dates persist, drive fiscal numbering and register filters while creation time remains current', async () => {
  await Product.create({ _id: posProductId, name: 'Dated Camera', sku: 'DATE-CAM', standardPrice: 3550, stockQuantity: 20 });
  for (const invoiceDate of ['2020-02-29', '2099-12-31']) {
    const input = { ...posInput(), invoiceDate };
    const created = await request.post('/api/admin/pos/sales').auth(token, { type: 'bearer' }).send(input);
    assert.equal(created.status, 200, JSON.stringify(created.body));
    const saved = await PosSale.findById(created.body.data._id);
    assert.equal(saved.invoiceDate, invoiceDate);
    assert.ok(Math.abs(Date.now() - saved.createdAt.getTime()) < 60000);
    assert.ok(saved.invoiceNumber.includes(invoiceDate.startsWith('2020') ? '19-20' : '99-00'));
    const list = await request.get('/api/admin/pos/sales').auth(token, { type: 'bearer' }).query({ from: invoiceDate, to: invoiceDate });
    assert.equal(list.status, 200, JSON.stringify(list.body));
    assert.equal(list.body.data.sales.length, 1);
    assert.equal(list.body.data.sales[0].invoiceDate, invoiceDate);
  }
  assert.equal((await request.post('/api/admin/pos/sales').auth(token, { type: 'bearer' }).send({ ...posInput(), invoiceDate: '2026-02-30' })).status, 400);
});
