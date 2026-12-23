import { after, before, test, mock } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from '../../node_modules/supertest/index.js';
import sharp from 'sharp';
import app from '../src/app.js';
import { WebsiteSettings } from '../src/models/WebsiteSettings.js';
import { CmsPage } from '../src/models/CmsPage.js';
import { uploadWebsiteAsset } from '../src/services/cms.service.js';
import { websiteLogo } from '../src/services/websiteLogo.service.js';

before(() => mongoose.connect(process.env.MONGODB_URI));
after(async () => { mock.restoreAll(); await mongoose.disconnect(); });
const picture = color => sharp({ create: { width: 900, height: 300, channels: 4, background: color } }).png().toBuffer();
const upload = async color => uploadWebsiteAsset('logo', { buffer: await picture(color), originalname: 'logo.png', mimetype: 'image/png' }, new mongoose.Types.ObjectId());
const publicSettings = async () => (await request(app).get('/api/content/website-settings').expect(200)).body.data.settings;

test('an uploaded logo is public at once and is printed on PDFs', async () => {
  const bundled = await websiteLogo();
  const first = (await upload('#ff0000')).logo.url;
  assert.equal((await publicSettings()).logo.url, first);
  const calls = mock.method(globalThis, 'fetch', async () => new Response(await sharp(await picture('#ff0000')).webp().toBuffer()));
  const printed = await websiteLogo();
  const { format, width } = await sharp(printed).metadata();
  assert.deepEqual([format, width], ['png', 600]);
  assert.equal(await websiteLogo(), printed); // Reused, not downloaded again.
  assert.equal(calls.mock.callCount(), 1);
  const second = (await upload('#0000ff')).logo.url;
  assert.notEqual(second, first);
  assert.equal((await publicSettings()).logo.url, second);
  calls.mock.mockImplementation(async () => { throw new Error('offline'); });
  assert.deepEqual(await websiteLogo(), bundled); // Documents still work if storage is unavailable.
});

test('names saved before the format was fixed are corrected without changing links', async () => {
  await WebsiteSettings.collection.updateOne({ singletonKey: 'primary' }, { $set: { websiteName: 'Vinexus' } });
  await CmsPage.collection.insertOne({ slug: 'about-us', title: 'About ViNexus', content: '<p>Vi Nexus: <a href="https://vinexus.in">visit</a> or sales@vinexus.in</p>', isPublished: true });
  assert.equal((await publicSettings()).websiteName, 'VI Nexus');
  const { page } = (await request(app).get('/api/content/pages/about-us').expect('Content-Type', /json/).expect(200)).body.data;
  assert.equal(page.title, 'About VI Nexus');
  assert.equal(page.content, '<p>VI Nexus: <a href="https://vinexus.in">visit</a> or sales@vinexus.in</p>');
});
