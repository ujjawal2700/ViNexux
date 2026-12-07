import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { Product } from '../src/models/Product.js';
import { User } from '../src/models/User.js';
import { PosSale, PosCounter } from '../src/models/PosSale.js';
import { LedgerEntry } from '../src/models/LedgerEntry.js';
import { posService } from '../src/services/pos.service.js';
import { generatePosInvoice } from '../src/services/posInvoice.service.js';
import { posInput, posProductId } from '../../tests/helpers/posFixture.js';

before(async () => { await mongoose.connect(process.env.MONGODB_URI); });
after(async () => { await mongoose.disconnect(); });
test('preview renders the real bill without saving, allocating numbers or moving stock; confirmation creates it once', async () => {
  const admin = await User.create({ fullName: 'Preview Admin', email: 'preview-admin@example.test', role: 'admin', accountStatus: 'active' });
  const input = posInput();
  const buyer = await User.create({ fullName: input.customer.name, email: 'buyer@example.test', phone: input.customer.phone, role: 'customer', accountStatus: 'active', isPhoneVerified: true });
  await Product.create({ _id: posProductId, name: 'Actual Catalogue Camera', sku: 'PREVIEW-CAM', modelNumber: 'PREVIEW-MODEL', standardPrice: 3550, stockQuantity: 5 });
  const original = (await User.findById(buyer._id).lean());
  for (const amount of [0, 100]) {
    input.payments[0].amount = amount;
    const preview = await posService.previewSale(input, admin._id);
    assert.equal(preview.invoiceNumber, 'Assigned on creation');
    assert.equal(preview.items[0].productName, 'Actual Catalogue Camera');
    assert.equal(preview.items[0].sku, 'PREVIEW-CAM');
    assert.equal(preview.balanceDue, preview.total - amount);
    assert.equal((await generatePosInvoice(preview)).subarray(0, 5).toString(), '%PDF-');
  }
  assert.equal(await PosSale.countDocuments(), 0);
  assert.equal(await PosCounter.countDocuments(), 0);
  assert.equal(await LedgerEntry.countDocuments(), 0);
  assert.equal((await Product.findById(posProductId)).stockQuantity, 5);
  assert.deepEqual(await User.findById(buyer._id).lean(), original);
  await assert.rejects(posService.previewSale({ ...input, items: input.items.map(item => ({ ...item, quantity: 6 })) }, admin._id), /quantities/);
  const sale = await posService.createSale(input, admin._id);
  assert.equal(await PosSale.countDocuments(), 1);
  assert.equal((await Product.findById(posProductId)).stockQuantity, 3);
  assert.equal((await posService.createSale(input, admin._id)).invoiceNumber, sale.invoiceNumber);
  assert.equal((await Product.findById(posProductId)).stockQuantity, 3);
});
