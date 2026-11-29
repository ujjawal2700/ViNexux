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
import { Enquiry } from '../src/models/Enquiry.js';
import { generateAccessToken } from '../src/utils/token.util.js';

try {
  await mongoose.connect(process.env.MONGODB_URI);
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  const request = supertest(app);
  const login = async role => {
    const user = await User.create({ fullName: `${role} Test`, email: `${role}@demand.example.test`, phone: role === 'admin' ? '9999999991' : '9999999992', role, status: 'active', accountStatus: 'active' });
    const session = await Session.create({ userId: user._id, userType: role, sessionId: randomUUID(), expiresAt: new Date(Date.now() + 3600000) });
    return generateAccessToken({ userId: user._id, role, sessionId: session.sessionId });
  };
  const admin = await login('admin'), customer = await login('customer');
  const api = (method, path, token = admin) => request[method](`/api${path}`).auth(token, { type: 'bearer' });
  const data = (response, status = 200) => { assert.equal(response.status, status, JSON.stringify(response.body)); return response.body.data; };
  const category = await Category.create({ name: 'On demand hardware', slug: 'on-demand-hardware' });
  const brand = await Brand.create({ name: 'Demand brand', slug: 'demand-brand', isActive: true });
  for (const stockQuantity of [0, 10]) {
    const product = data(await api('post', '/admin/products').send({ sku: `DEMAND-${stockQuantity}`, modelNumber: `DEMAND-${stockQuantity}`, name: 'Special order camera', categoryId: String(category._id), brandId: String(brand._id), standardPrice: 100, images: [{ url: 'https://example.test/on-demand-camera.png' }], stockQuantity, isOnDemand: true }), 201);
    assert.equal((await Product.findById(product._id)).isOnDemand, true);
    const listing = data(await request.get('/api/products?limit=100'));
    assert.equal(listing.products.find(row => row._id === product._id).isOnDemand, true);
    const detail = data(await request.get(`/api/products/${product._id}`));
    assert.equal(detail.isOnDemand, true); assert.equal(detail.stockQuantity, stockQuantity);
    const enquiry = data(await api('post', '/enquiries/availability', customer).send({ productId: product._id, message: 'Please arrange 20 units for next Friday.' }), 201).enquiry;
    assert.equal(enquiry.enquiryType, 'on-demand'); assert.equal(enquiry.userType, 'customer');
    assert.equal((await Enquiry.findById(enquiry._id)).message, 'Please arrange 20 units for next Friday.');
    const inbox = data(await api('get', '/admin/enquiries?limit=100&userType=customer')).enquiries;
    assert.ok(inbox.some(row => row._id === enquiry._id));
    data(await api('put', `/admin/enquiries/${enquiry._id}/status`).send({ status: 'in-progress', customerReply: 'Our team will confirm delivery.' }));
    const mine = data(await api('get', `/enquiries/${enquiry._id}`, customer)).enquiry;
    assert.equal(mine.customerReplies[0].message, 'Our team will confirm delivery.');
    data(await api('put', `/admin/enquiries/${enquiry._id}/status`).send({ status: 'completed' }));
    assert.equal((await Product.findById(product._id)).stockQuantity, stockQuantity);
    assert.ok(!(await Enquiry.findById(enquiry._id)).stockDeductedAt);
    data(await api('put', `/admin/products/${product._id}`).send({ isOnDemand: false }));
    assert.equal((await Product.findById(product._id)).isOnDemand, false);
  }
  console.log('On-demand product flags persist and enquiries use the normal admin inbox, replies and completion without deducting stock.');
} finally { await mongoose.disconnect(); }
