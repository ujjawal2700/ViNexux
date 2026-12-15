import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import supertest from '../../node_modules/supertest/index.js';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { Session } from '../src/models/Session.js';
import { Category } from '../src/models/Category.js';
import { Brand } from '../src/models/Brand.js';
import { Product } from '../src/models/Product.js';
import { Cart } from '../src/models/Cart.js';
import { Enquiry } from '../src/models/Enquiry.js';
import { generateAccessToken } from '../src/utils/token.util.js';
import { createProductEnquiry, ENQUIRY_COOLDOWN_MS } from '../src/services/enquirySubmission.service.js';

try {
  await mongoose.connect(process.env.MONGODB_URI);
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  const request = supertest(app);
  let sequence = 0;
  const account = async role => {
    const index = ++sequence;
    const user = await User.create({ fullName: `Cooldown ${role}`, email: `cooldown-${index}@example.test`, phone: `987650000${index}`, role, accountStatus: 'active', status: 'active', isEmailVerified: true, savedAddresses: [{ line1: 'Test street', city: 'Kota', state: 'Rajasthan', pincode: '324001' }] });
    const session = await Session.create({ userId: user._id, userType: role, sessionId: randomUUID(), expiresAt: new Date(Date.now() + 3600000) });
    return { user, token: generateAccessToken({ userId: user._id, role, sessionId: session.sessionId }) };
  };
  const customer = await account('customer'), other = await account('customer'), dealer = await account('dealer'), installer = await account('installer'), admin = await account('admin');
  const category = await Category.create({ name: 'Cooldown hardware', slug: 'cooldown-hardware' });
  const brand = await Brand.create({ name: 'Test brand', slug: 'cooldown-brand', isActive: true });
  const products = await Product.create(Array.from({ length: 5 }, (_, index) => ({ sku: `COOL-${index}`, modelNumber: `COOL-${index}`, name: `Security Camera ${index}`, categoryId: category._id, brandId: brand._id, standardPrice: 100, stockQuantity: 10, isActive: true, isOnDemand: true, images: [{ url: 'https://example.test/camera.png' }] })));
  const post = (who, path, body) => request.post(`/api/enquiries${path}`).auth(who.token, { type: 'bearer' }).send(body);
  const availability = (who, index) => post(who, '/availability', { productId: String(products[index]._id), message: 'Please confirm availability.' });
  const expectStatus = (res, status) => assert.equal(res.status, status, JSON.stringify(res.body));
  const first = await availability(customer, 0); expectStatus(first, 201);
  const duplicate = await availability(customer, 0); expectStatus(duplicate, 429);
  assert.equal(duplicate.body.error.code, 'DUPLICATE_ENQUIRY');
  assert.equal(duplicate.body.error.details[0].enquiryId, first.body.data.enquiry._id);
  assert.ok(Number(duplicate.headers['retry-after']) > 21500);
  assert.equal(await Enquiry.countDocuments({ userId: customer.user._id }), 1);
  expectStatus(await availability(other, 0), 201);
  expectStatus(await availability(customer, 1), 201);
  for (const who of [dealer, installer]) {
    expectStatus(await availability(who, 0), 201);
    expectStatus(await availability(who, 0), 429);
  }
  // A different source cannot bypass the cooldown and a blocked basket stays intact.
  await Cart.create({ userId: customer.user._id, items: [{ productId: products[0]._id, quantity: 1 }, { productId: products[2]._id, quantity: 1 }] });
  const basket = ids => ({ selectedProductIds: ids.map(index => String(products[index]._id)), addressId: String(customer.user.savedAddresses[0]._id), contactName: customer.user.fullName, contactEmail: customer.user.email, contactPhone: customer.user.phone, whatsappNumber: customer.user.phone, deliveryAddress: { line1: 'Test street', city: 'Kota', state: 'Rajasthan', pincode: '324001' } });
  expectStatus(await post(customer, '', basket([0, 2])), 429);
  assert.equal((await Cart.findOne({ userId: customer.user._id })).items.length, 2);
  expectStatus(await availability(customer, 2), 201); // no cooldown from a rejected mixed basket
  const requestId = randomUUID();
  await Cart.updateOne({ userId: customer.user._id }, { items: [{ productId: products[3]._id, quantity: 1 }] });
  const whatsapp = { ...basket([3]), requestId };
  const lead = await post(customer, '/whatsapp', whatsapp); expectStatus(lead, 201);
  const retried = await post(customer, '/whatsapp', whatsapp); expectStatus(retried, 201);
  assert.equal(retried.body.data.enquiry._id, lead.body.data.enquiry._id);
  expectStatus(await post(customer, '/whatsapp', { ...whatsapp, requestId: randomUUID() }), 429);
  expectStatus(await availability(customer, 3), 429);
  // Concurrent requests serialize; only one new record can commit.
  const simultaneous = await Promise.all([availability(customer, 4), availability(customer, 4)]);
  assert.deepEqual(simultaneous.map(res => res.status).sort(), [201, 429]);
  assert.equal(await Enquiry.countDocuments({ userId: customer.user._id, 'items.productId': products[4]._id }), 1);
  // Rolling cutoff: even a closed enquiry blocks until six hours have elapsed.
  await Enquiry.updateOne({ _id: first.body.data.enquiry._id }, { $set: { status: 'closed', createdAt: new Date(Date.now() - ENQUIRY_COOLDOWN_MS + 60000) } }, { timestamps: false, overwriteImmutable: true });
  expectStatus(await availability(customer, 0), 429);
  await Enquiry.updateOne({ _id: first.body.data.enquiry._id }, { $set: { createdAt: new Date(Date.now() - ENQUIRY_COOLDOWN_MS) } }, { timestamps: false, overwriteImmutable: true });
  expectStatus(await availability(customer, 0), 201);
  // Failed persistence does not consume a cooldown or serialize future valid attempts away.
  const base = { userId: other.user._id, contactName: 'Customer', contactEmail: other.user.email, contactPhone: other.user.phone, whatsappNumber: other.user.phone, userType: 'customer', items: [{ productId: products[4]._id, productName: 'Camera', quantity: 1, priceShown: 100 }], enquiryType: 'order' };
  await assert.rejects(createProductEnquiry({ ...base, enquiryNumber: undefined }));
  await createProductEnquiry({ ...base, enquiryNumber: 'B2C-ROLLBACK-TEST' });
  // Admin typo fallback respects status filters, includes drafts, and paginates results.
  const search = await request.get('/api/admin/products?search=camrea&isActive=true&limit=2&page=2').auth(admin.token, { type: 'bearer' });
  expectStatus(search, 200); assert.equal(search.body.data.searchMode, 'fuzzy');
  assert.equal(search.body.data.pagination.total, 5); assert.equal(search.body.data.products.length, 2);
  await Product.updateOne({ _id: products[0]._id }, { isActive: false });
  const inactive = await request.get('/api/admin/products?search=camrea&isActive=false').auth(admin.token, { type: 'bearer' });
  expectStatus(inactive, 200); assert.equal(inactive.body.data.pagination.total, 1);
  assert.equal(inactive.body.data.products[0]._id, String(products[0]._id));
  console.log('Six-hour rolling cooldown, concurrency, rollback, source switching, idempotency and filtered admin typo search passed.');
} finally { await mongoose.disconnect(); }
