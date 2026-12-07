import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import supertest from 'supertest';
import app from '../src/app.js';
import { Product } from '../src/models/Product.js';
import { User } from '../src/models/User.js';
import { authService } from '../src/services/auth.service.js';

const request = supertest(app);
let token;
before(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  await Product.init();
  const admin = await User.create({ fullName: 'Scanner Admin', email: 'scanner@example.test', role: 'admin', accountStatus: 'active' });
  token = (await authService.createSessionAndIssueTokens(admin, {})).accessToken;
});
after(async () => { await mongoose.disconnect(); });
const scan = code => request.get('/api/admin/pos/products/scan').auth(token, { type: 'bearer' }).query({ code });
test('real catalogue lookup resolves literal SKU and model codes beyond a search page without changing stock', async () => {
  await Product.insertMany(Array.from({ length: 45 }, (_, index) => ({ name: `Camera ${index}`, sku: `CAM-${index}`, modelNumber: `MODEL-${index}`, standardPrice: 120, stockQuantity: 3 })));
  const product = await Product.create({ name: 'Literal code', sku: 'CAM[1].+*', modelNumber: 'MODEL.SPECIAL', standardPrice: 150, dealerPrice: 130, stockQuantity: 4 });
  for (const code of ['cam[1].+*', 'model.special', 'CAM-44']) {
    const response = await scan(code);
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.equal(response.body.data.product.sku, code === 'CAM-44' ? 'CAM-44' : product.sku);
  }
  assert.equal((await Product.findById(product._id)).stockQuantity, 4);
  assert.equal((await scan('CAM[')).status, 404);
  await Product.updateOne({ _id: product._id }, { $set: { isActive: false } });
  assert.equal((await scan(product.sku)).status, 404);
});
test('real variant matches return the selected option and refuse ambiguous inherited codes', async () => {
  const product = await Product.create({ name: 'Variant camera', sku: 'PARENT-CAM', modelNumber: 'PARENT-MODEL', standardPrice: 100, variants: [
    { name: 'Red', sku: 'RED-CAM', modelNumber: 'RED-MODEL', standardPrice: 140, stockQuantity: 2 },
    { name: 'Blue', sku: 'BLUE-CAM', modelNumber: 'BLUE-MODEL', standardPrice: 160, stockQuantity: 3 },
  ] });
  const response = await scan('red-model');
  assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.equal(response.body.data.product.variantId, String(product.variants[0]._id));
  assert.equal(response.body.data.product.standardPrice, 140);
  await Product.updateOne({ _id: product._id }, { $unset: { 'variants.0.sku': '', 'variants.1.sku': '' } });
  assert.equal((await scan('PARENT-CAM')).status, 409);
});
