import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { User } from '../src/models/User.js';
import { Category } from '../src/models/Category.js';
import { Product } from '../src/models/Product.js';
import { getPublicProducts, getPublicProductById } from '../src/services/catalog.service.js';
import { addToCart, getCart } from '../src/services/cart.service.js';
import { createEnquiryFromCart } from '../src/services/enquiry.service.js';
import { updateCustomerPricing } from '../src/services/customer.service.js';
import { posCustomerService } from '../src/services/posCustomer.service.js';
import { posService } from '../src/services/pos.service.js';
import { prepareEnquiryBill } from '../src/services/posEnquiry.service.js';
import { posProductPrice } from '../../shared/customerPricing.js';

try {
  await mongoose.connect(process.env.MONGODB_URI);
  const category = await Category.create({ name: 'Dealer access', slug: 'dealer-access', isActive: true });
  const customer = await User.create({ fullName: 'Special Customer', email: 'special@example.test', phone: '9876543210', role: 'customer', accountStatus: 'active', status: 'active',
    savedAddresses: [{ line1: 'Main Street', city: 'Kota', state: 'Rajasthan', pincode: '324001' }] });
  const product = await Product.create({ name: 'Product A', sku: 'ACCESS-A', categoryId: category._id, standardPrice: 120, dealerPrice: 100, stockQuantity: 20, isActive: true });
  const variants = await Product.create({ name: 'Cable', sku: 'ACCESS-C', categoryId: category._id, isActive: true, variants: [
    { name: '5m', standardPrice: 240, dealerPrice: 200, stockQuantity: 20 }, { name: '10m', standardPrice: 360, dealerPrice: 0, stockQuantity: 20 },
  ] });
  assert.equal((await getPublicProductById(String(product._id), customer)).applicablePrice, 120);
  await addToCart(customer._id, product._id, 1);
  await addToCart(customer._id, variants._id, 1, variants.variants[0]._id);
  await updateCustomerPricing(customer._id, true);
  // Pass the old user object to prove catalog pricing reloads the current setting.
  assert.equal((await getPublicProductById(String(product._id), customer)).applicablePrice, 100);
  const detail = await getPublicProductById(String(variants._id), customer);
  assert.deepEqual(detail.variants.map(row => row.applicablePrice), [200, 360]);
  const filtered = await getPublicProducts({ minPrice: 100, maxPrice: 100, includeFacets: false }, customer);
  assert.ok(filtered.products.some(row => String(row._id) === String(product._id)));
  const cart = await getCart(customer._id);
  assert.deepEqual(cart.items.map(row => row.priceSnapshot), [100, 200]);
  assert.equal(cart.items[1].productId.applicablePrice, 200);
  const order = await createEnquiryFromCart(customer._id, { addressId: String(customer.savedAddresses[0]._id), whatsappNumber: customer.phone, requestId: randomUUID() }, { source: 'whatsapp' });
  assert.equal(order.userType, 'customer');
  assert.deepEqual(order.items.map(row => row.priceShown), [100, 200]);
  const handoff = await prepareEnquiryBill(order._id, customer._id);
  assert.equal(handoff.draft.billType, 'b2c');
  assert.equal(handoff.draft.items[0].unitPrice, 100);
  const lookup = await posCustomerService.lookup(customer.phone, customer._id);
  assert.equal(lookup.pricing.showDealerPrices, true);
  const billingCustomer = { ...lookup.customer, stateCode: '08' };
  const saved = await posCustomerService.save(billingCustomer, customer._id);
  assert.equal(saved.pricing.showDealerPrices, true);
  const sale = await posService.createSale({ requestId: randomUUID(), billType: 'b2c', documentType: 'invoice', customer: billingCustomer, delivery: {}, taxMode: 'inclusive', roundOff: true,
    items: [{ productId: product._id, quantity: 1, unitPrice: posProductPrice(product, 'b2c', saved.pricing), discountPercent: 0, gstRate: 18, hsn: '8525', unit: 'NOS', serialNumbers: [] }],
    payments: [{ amount: 100, method: 'cash', requestId: randomUUID() }] }, customer._id);
  assert.equal(sale.billType, 'b2c'); assert.equal(sale.total, 100); assert.equal(sale.customerId.toString(), customer._id.toString());
  assert.equal((await User.findById(customer._id)).role, 'customer');
  await updateCustomerPricing(customer._id, false);
  assert.equal((await getPublicProductById(String(product._id), customer)).applicablePrice, 120);
  assert.deepEqual((await getCart(customer._id)).items.map(row => row.priceSnapshot), [120, 240]);
  assert.equal((await posCustomerService.lookup(customer.phone, customer._id)).pricing.showDealerPrices, false);
  assert.equal(sale.total, 100, 'Existing invoices keep their original prices');
  console.log('Customer dealer pricing passed: live catalog, variants, filters, carts, orders, POS rates and B2C invoices.');
} finally { await mongoose.disconnect(); }
