import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import supertest from 'supertest';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { Product } from '../src/models/Product.js';
import { authService } from '../src/services/auth.service.js';

const request = supertest(app);
let token;
before(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  const admin = await User.create({ fullName: 'Draft Admin', email: 'draft-admin@example.test', role: 'admin', accountStatus: 'active' });
  token = (await authService.createSessionAndIssueTokens(admin, {})).accessToken;
});
after(async () => { await mongoose.disconnect(); });
test('draft creation, follow-up save, edits and reload retain entered prices and stock with no variants', async () => {
  const initial = { isActive: false, name: 'Draft Camera', standardPrice: 2450.5, dealerPrice: 2100, stockQuantity: 17, variants: [] };
  const created = await request.post('/api/admin/products').auth(token, { type: 'bearer' }).send(initial);
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const id = created.body.data._id;
  // The editor follows creation with a PUT, including an empty variants list.
  for (const fields of [initial, { ...initial, standardPrice: 3150.75, dealerPrice: 2800.25, stockQuantity: 29 }, { ...initial, standardPrice: 0, dealerPrice: 0, stockQuantity: 0 }]) {
    const saved = await request.put(`/api/admin/products/${id}`).auth(token, { type: 'bearer' }).send(fields);
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    const response = await request.get(`/api/admin/products/${id}`).auth(token, { type: 'bearer' });
    assert.equal(response.status, 200);
    const stored = await Product.findById(id).lean();
    for (const key of ['standardPrice', 'dealerPrice', 'stockQuantity', 'isActive']) {
      assert.equal(stored[key], fields[key], key);
      assert.equal(response.body.data[key], fields[key], key);
    }
  }
});
