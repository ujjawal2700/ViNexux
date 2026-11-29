import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import supertest from '../../node_modules/supertest/index.js';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { Session } from '../src/models/Session.js';
import { Product } from '../src/models/Product.js';
import { generateAccessToken } from '../src/utils/token.util.js';
import { categoryTypeOf } from '../../shared/categoryHierarchy.js';

try {
  await mongoose.connect(process.env.MONGODB_URI);
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  const request = supertest(app);
  const user = await User.create({ fullName: 'Catalog Owner', email: 'catalog-owner@example.test', phone: '9999999991', role: 'admin', status: 'active', accountStatus: 'active' });
  const session = await Session.create({ userId: user._id, userType: 'admin', sessionId: randomUUID(), expiresAt: new Date(Date.now() + 3600000) });
  const token = generateAccessToken({ userId: user._id, role: 'admin', sessionId: session.sessionId });
  const api = (method, path) => request[method](`/api/admin${path}`).auth(token, { type: 'bearer' });
  const data = (response, status = 200) => { assert.equal(response.status, status, JSON.stringify(response.body)); return response.body.data; };
  const header = data(await api('post', '/categories').send({ name: 'Networking', categoryType: 'header', parentId: null }), 201);
  const main = data(await api('post', '/categories').send({ name: 'Cables', categoryType: 'main', parentId: header._id }), 201);
  const direct = data(await api('post', '/categories').send({ name: 'Network adapters', categoryType: 'sub', parentId: header._id }), 201);
  const nested = data(await api('post', '/categories').send({ name: 'Patch cables', categoryType: 'sub', parentId: main._id }), 201);
  const categories = data(await api('get', '/categories?limit=500')).categories;
  assert.equal(categoryTypeOf(direct, categories), 'sub');
  assert.equal(categoryTypeOf(main, categories), 'main');
  assert.equal(categoryTypeOf(nested, categories), 'sub');
  assert.equal(String(direct.parentId), header._id);
  data(await api('post', '/categories').send({ name: 'Invalid main', categoryType: 'main', parentId: main._id }), 400);

  const source = await Product.create({ name: 'Network adapter', sku: 'S'.repeat(50), modelNumber: 'M'.repeat(100), model: 'Adapter',
    categoryId: direct._id, categoryIds: [header._id, direct._id], hsnCode: '8517', description: 'Keep every catalog detail',
    images: [{ url: 'https://example.test/adapter.png', publicId: 'shared-adapter', altText: 'Adapter front' }],
    specifications: [{ key: 'Speed', value: '1 Gbps' }], additionalDetails: [{ key: 'Ports', value: '2' }],
    isTrending: true, isNewArrival: true, isLowStock: true, warranty: 'One year', informationPhone: '9876543210',
    variants: [{ name: 'USB C', sku: 'USB-C', standardPrice: 1000, dealerPrice: 800, stockQuantity: 8,
      images: [{ url: 'https://example.test/usb-c.png', publicId: 'shared-variant' }] }],
    priceHistory: [{ priceType: 'standard', previousPrice: 900, newPrice: 1000, changedAt: new Date() }],
    pendingImageDeletions: ['old-unused-image'], variantImageAssets: [{ url: 'https://example.test/staged.png', publicId: 'staged-only' }], isActive: true });
  const copy = data(await api('post', `/products/${source._id}/duplicate`).send({}), 201);
  const storedCopy = await Product.findById(copy._id).select('+priceHistory').lean();
  assert.equal(copy.isActive, false);
  assert.notEqual(copy._id, String(source._id));
  assert.notEqual(copy.sku, source.sku); assert.ok(copy.sku.length <= 50);
  assert.notEqual(copy.modelNumber, source.modelNumber); assert.ok(copy.modelNumber.length <= 100);
  assert.notEqual(copy.variants[0]._id, String(source.variants[0]._id));
  for (const field of ['name', 'model', 'hsnCode', 'description', 'isTrending', 'isNewArrival', 'isLowStock', 'warranty', 'informationPhone', 'standardPrice', 'dealerPrice', 'stockQuantity']) assert.equal(copy[field], source[field]);
  for (const field of ['images', 'specifications', 'additionalDetails', 'categoryIds']) assert.deepEqual(copy[field], JSON.parse(JSON.stringify(source[field])));
  assert.deepEqual(copy.variants[0].images, JSON.parse(JSON.stringify(source.variants[0].images)));
  assert.deepEqual(storedCopy.priceHistory, []); assert.deepEqual(storedCopy.pendingImageDeletions, []); assert.deepEqual(storedCopy.variantImageAssets, []);
  const another = data(await api('post', `/products/${source._id}/duplicate`).send({}), 201);
  assert.notEqual(copy.sku, another.sku); assert.notEqual(copy.modelNumber, another.modelNumber);
  assert.equal((await Product.findById(source._id)).isActive, true);
  const publicResponse = await request.get('/api/products?limit=100');
  assert.ok(!data(publicResponse).products.some(product => product._id === copy._id));
  data(await api('post', '/products/invalid/duplicate').send({}), 400);
  data(await api('post', `/products/${new mongoose.Types.ObjectId()}/duplicate`).send({}), 404);
  assert.equal((await request.post(`/api/admin/products/${source._id}/duplicate`).send({})).status, 401);
  console.log('Catalog convenience checks passed: contextual category parents, direct subcategories, inactive product copies, unique identities, catalog data, fresh variant IDs and no copied history/cleanup.');
} finally { await mongoose.disconnect(); }
