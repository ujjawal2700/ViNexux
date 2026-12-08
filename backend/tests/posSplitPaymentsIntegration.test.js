import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import supertest from 'supertest';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { Product } from '../src/models/Product.js';
import { PosSale } from '../src/models/PosSale.js';
import { authService } from '../src/services/auth.service.js';
import { getLedgerAccount } from '../src/services/ledger.service.js';
import { ledgerStatementQuery } from '../src/validators/ledger.validator.js';
import { posInput, posProductId } from '../../tests/helpers/posFixture.js';

const request = supertest(app);
let token, customer;
before(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  const admin = await User.create({ fullName: 'Split Admin', email: 'split-admin@example.test', role: 'admin', accountStatus: 'active' });
  token = (await authService.createSessionAndIssueTokens(admin, {})).accessToken;
  customer = await User.create({ fullName: 'Split Buyer', email: 'split-buyer@example.test', phone: posInput().customer.phone, role: 'customer', accountStatus: 'active' });
  await Product.create({ _id: posProductId, name: 'Split Camera', sku: 'SPLIT-CAM', standardPrice: 100, stockQuantity: 20 });
});
after(async () => { await mongoose.disconnect(); });
const payment = (method, amount) => ({ method, amount, reference: '', requestId: randomUUID() });
const input = payments => ({ ...posInput(), taxMode: 'inclusive', items: [{ ...posInput().items[0], quantity: 1, unitPrice: 100, serialNumbers: [] }], payments });
const create = body => request.post('/api/admin/pos/sales').auth(token, { type: 'bearer' }).send(body);
test('pending creates zero receipts and full ledger dues; split receipts record each method and leave only the balance due', async () => {
  const pending = await create(input([payment('pending', 0)]));
  assert.equal(pending.status, 200, JSON.stringify(pending.body));
  assert.equal(pending.body.data.paidAmount, 0); assert.equal(pending.body.data.balanceDue, 100);
  assert.equal(pending.body.data.paymentStatus, 'unpaid'); assert.equal(pending.body.data.payments.length, 0);
  const split = await create(input([payment('cash', 40), payment('upi', 35)]));
  assert.equal(split.status, 200, JSON.stringify(split.body));
  assert.equal(split.body.data.payments.length, 2); assert.equal(split.body.data.paidAmount, 75);
  assert.equal(split.body.data.balanceDue, 25); assert.equal(split.body.data.paymentStatus, 'partial');
  const ledger = await getLedgerAccount(customer._id, ledgerStatementQuery.parse({}));
  assert.equal(ledger.balance, 125); assert.equal(ledger.documentDue, 125);
  const count = await PosSale.countDocuments(), stock = (await Product.findById(posProductId)).stockQuantity;
  for (const payments of [[payment('cash', 60), payment('upi', 50)], [payment('pending', 10)], [payment('pending', 0), payment('cash', 5)]]) {
    assert.equal((await create(input(payments))).status, 400);
  }
  assert.equal(await PosSale.countDocuments(), count); assert.equal((await Product.findById(posProductId)).stockQuantity, stock);
  const discounted = input([payment('pending', 0)]);
  discounted.items[0].discountPercent = 10; discounted.items[0].showDiscountOnInvoice = true;
  const result = await create(discounted);
  assert.equal(result.status, 200, JSON.stringify(result.body)); assert.equal(result.body.data.total, 90);
  assert.equal(result.body.data.items[0].showDiscountOnInvoice, undefined);
});
