import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import supertest from '../../node_modules/supertest/index.js';
import app from '../src/app.js';
import { FooterContent } from '../src/models/FooterContent.js';
import { getFooterImage } from '../src/services/footerImage.service.js';

// The public footer must never reveal where its images are stored.
const dbName = `vinexus_footer_images_test_${Date.now()}`;
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const qr = 'https://res.cloudinary.com/demo/image/upload/v1/qr.png', icon = 'https://res.cloudinary.com/demo/image/upload/v1/icon.png', other = 'http://127.0.0.1:9/private.png';
const realFetch = globalThis.fetch;
let connected = false;
try {
  await mongoose.connect('mongodb://127.0.0.1:27019/?replicaSet=vinexusAccessTest', { dbName }); connected = true;
  await FooterContent.create({ companyName: 'VI Nexus', isActive: true, bankAccounts: [{ accountName: 'VI NEXUS', qrCodeUrl: qr }, { accountName: 'Second', qrCodeUrl: other }], socialLinks: [{ label: 'Instagram', url: 'https://example.test', iconUrl: icon }] });
  const request = supertest(app);
  const shown = await request.get('/api/content/footer-content'); assert.equal(shown.status, 200);
  assert.ok(!JSON.stringify(shown.body).includes('cloudinary'), 'public footer hides the storage address');
  const { bankAccounts, socialLinks } = shown.body.data.footer;
  assert.match(bankAccounts[0].qrCodeUrl, /^\/content\/footer-image\/[a-f0-9]{64}$/); assert.match(socialLinks[0].iconUrl, /^\/content\/footer-image\//);
  assert.equal(bankAccounts[1].qrCodeUrl, other, 'addresses outside our image host stay as entered');
  assert.equal((await FooterContent.findOne().lean()).bankAccounts[0].qrCodeUrl, qr, 'the saved record is unchanged');

  const id = bankAccounts[0].qrCodeUrl.split('/').at(-1), asked = [];
  const reply = (body, type, status = 200) => async url => { asked.push(url); return new Response(body, { status, headers: { 'content-type': type } }); };
  assert.equal(await getFooterImage(id, { fetcher: reply('<p>no</p>', 'text/html') }), null);
  assert.equal(await getFooterImage(id, { fetcher: reply('', 'image/png', 404) }), null);
  assert.equal(await getFooterImage(id, { fetcher: async () => { throw new Error('down'); } }), null);
  globalThis.fetch = reply(png, 'image/png');
  const image = await request.get(`/api${bankAccounts[0].qrCodeUrl}`);
  assert.equal(image.status, 200); assert.equal(image.headers['content-type'], 'image/png'); assert.deepEqual(image.body, png);
  assert.equal(image.headers['cross-origin-resource-policy'], 'cross-origin');
  assert.ok(!JSON.stringify(image.headers).includes('cloudinary'));
  const before = asked.length; await request.get(`/api${bankAccounts[0].qrCodeUrl}`); assert.equal(asked.length, before, 'kept in memory');
  for (const bad of ['a'.repeat(64), 'nope', encodeURIComponent(other)]) assert.equal((await request.get(`/api/content/footer-image/${bad}`)).status, 404);
  assert.ok(asked.every(url => url === qr), 'only the saved image is fetched');
  await FooterContent.updateOne({}, { bankAccounts: [] });
  assert.equal((await request.get(`/api/content/footer-image/${id}`)).status, 404, 'a removed image stops being served');
  console.log('Footer images: passed');
} finally {
  globalThis.fetch = realFetch;
  if (connected) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
