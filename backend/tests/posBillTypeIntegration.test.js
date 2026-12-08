import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import supertest from 'supertest';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { DealerProfile } from '../src/models/DealerProfile.js';
import { Product } from '../src/models/Product.js';
import { PosSale } from '../src/models/PosSale.js';
import { PosCustomerOtp } from '../src/models/PosCustomerOtp.js';
import { authService } from '../src/services/auth.service.js';
import { posInput, posProductId } from '../../tests/helpers/posFixture.js';

const request = supertest(app);
let token, customer, dealer;
before(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  const admin = await User.create({ fullName: 'Bill Type Admin', email: 'type-admin@example.test', role: 'admin', accountStatus: 'active' });
  token = (await authService.createSessionAndIssueTokens(admin, {})).accessToken;
  customer = await User.create({ fullName: 'Shared Retail', email: 'retail@example.test', phone: '9876543210', role: 'customer', accountStatus: 'active' });
  dealer = await User.create({ fullName: 'Shared Dealer Owner', email: 'dealer@example.test', phone: '9876543212', role: 'dealer', accountStatus: 'active' });
  await DealerProfile.create({ userId: dealer._id, companyName: 'Shared Dealer Firm', address: 'Dealer Road', city: 'Kota', state: 'Rajasthan' });
  await Product.create({ _id: posProductId, name: 'Type Camera', sku: 'TYPE-CAM', standardPrice: 100, stockQuantity: 10 });
});
after(async () => { await mongoose.disconnect(); });
const get = (path, query) => request.get(`/api/admin/pos${path}`).auth(token, { type: 'bearer' }).query(query);
const post = (path, body) => request.post(`/api/admin/pos${path}`).auth(token, { type: 'bearer' }).send(body);
const save = (phone, billType) => request.put('/api/admin/pos/customer').auth(token, { type: 'bearer' }).query({ billType }).send({ ...posInput().customer, phone });
const bill = (phone, billType) => ({ ...posInput(), billType, ...(billType === 'b2b' ? { invoiceNumber: `DEALER-${randomUUID().slice(0, 8)}` } : {}), customer: { ...posInput().customer, phone }, items: [{ ...posInput().items[0], quantity: 1, unitPrice: 100, serialNumbers: [] }], payments: [{ method: 'pending', amount: 0, requestId: randomUUID(), reference: '' }] });

test('customer search, phone lookup, saving, preflight, preview and creation enforce the account role', async () => {
  for (const [billType, expectedPhone] of [['b2c', customer.phone], ['b2b', dealer.phone]]) {
    const search = await get('/customers', { billType, search: 'Shared' });
    assert.equal(search.status, 200); assert.deepEqual(search.body.data.map(row => row.phone), [expectedPhone]);
    assert.equal((await get('/customer', { billType, phone: expectedPhone })).status, 200);
  }
  for (const [billType, phone] of [['b2b', customer.phone], ['b2c', dealer.phone]]) {
    assert.equal((await get('/customer', { billType, phone })).status, 409);
    assert.equal((await save(phone, billType)).status, 409);
    assert.equal((await post('/customer/otp', { phone, billType })).status, 409);
    for (const endpoint of ['/sales/validate', '/sales/preview', '/sales']) {
      const response = await post(endpoint, bill(phone, billType));
      assert.equal(response.status, 409, `${endpoint}: ${JSON.stringify(response.body)}`);
    }
  }
  assert.equal((await get('/customer', { phone: '9876543219', billType: 'b2b' })).status, 409);
  assert.equal((await post('/customer/otp', { phone: '9876543219', billType: 'b2b' })).status, 409);
  assert.equal((await save('9876543219', 'b2b')).status, 409);
  assert.equal(await PosCustomerOtp.countDocuments(), 0); assert.equal(await PosSale.countDocuments(), 0);
  assert.equal((await Product.findById(posProductId)).stockQuantity, 10);
  const retail = await post('/sales', bill(customer.phone, 'b2c'));
  const trade = await post('/sales', bill(dealer.phone, 'b2b'));
  assert.equal(retail.status, 200, JSON.stringify(retail.body)); assert.equal(trade.status, 200, JSON.stringify(trade.body));
  const edited = await request.put(`/api/admin/pos/sales/${retail.body.data._id}`).auth(token, { type: 'bearer' }).send({
    customer: retail.body.data.customer, expectedUpdatedAt: retail.body.data.updatedAt, editRequestId: randomUUID(),
    items: bill(customer.phone, 'b2c').items, billType: 'b2b',
  });
  assert.equal(edited.status, 409, JSON.stringify(edited.body));
  assert.equal((await PosSale.findById(retail.body.data._id)).billType, 'b2c');
  assert.equal((await Product.findById(posProductId)).stockQuantity, 8);
});
