import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { WebsiteSettings } from '../src/models/WebsiteSettings.js';
import { getTopLine, updateTopLine, getPublicWebsiteSettings, updateWebsiteSettings } from '../src/services/cms.service.js';
import { DEFAULT_TOP_LINE, TOP_LINE_EFFECTS } from '../../shared/topLine.js';
try {
  await mongoose.connect(process.env.MONGODB_URI);
  assert.deepEqual(await getTopLine(), DEFAULT_TOP_LINE);
  assert.equal(await WebsiteSettings.countDocuments(), 0, 'Reading defaults must not create a document');
  const adminId = new mongoose.Types.ObjectId();
  await updateWebsiteSettings({ websiteName: 'Existing store', metaTitle: 'Existing search title' }, adminId);
  const message = { ...DEFAULT_TOP_LINE, textColor: '#224466', textIntensity: 65, fontSize: 18, fontWeight: 'bold', fontStyle: 'italic', fontFamily: 'serif', underline: true, enabled: true, effect: 'water-drops', effectSpeed: 'fast', effectDensity: 'dense', textSpeed: 'slow', text: 'Welcome — आज के ऑफर ₹100', animation: 'scroll' };
  assert.deepEqual(await updateTopLine(message, adminId), message);
  assert.deepEqual(await getTopLine(), message); assert.deepEqual((await getPublicWebsiteSettings()).topLine, message);
  const settings = await WebsiteSettings.findOne({ singletonKey: 'primary' });
  assert.equal(settings.websiteName, 'Existing store'); assert.equal(settings.metaTitle, 'Existing search title'); assert.equal(String(settings.updatedBy), String(adminId));
  const before = settings.updatedAt.getTime(); await getPublicWebsiteSettings();
  assert.equal((await WebsiteSettings.findById(settings._id)).updatedAt.getTime(), before, 'Public polling is read only');
  await updateTopLine({ ...message, animation: 'static' }, adminId);
  assert.equal((await getPublicWebsiteSettings()).topLine.animation, 'static');
  for (const preset of TOP_LINE_EFFECTS) {
    await updateTopLine({ ...message, effect: preset.value }, adminId);
    assert.equal((await getPublicWebsiteSettings()).topLine.effect, preset.value);
  }
  await updateTopLine({ ...DEFAULT_TOP_LINE }, adminId);
  assert.deepEqual((await getPublicWebsiteSettings()).topLine, DEFAULT_TOP_LINE);
  console.log('Top line passed: default fallback, persistent text/movement settings, public reads, SEO isolation and disabling.');
} finally { await mongoose.disconnect(); }
