import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { auditContext, AuditLog } from '../src/audit/audit.js';
import { TopLineAnimation } from '../src/models/TopLineAnimation.js';
import { WebsiteSettings } from '../src/models/WebsiteSettings.js';
import { getPublicWebsiteSettings, getTopLine, updateTopLine } from '../src/services/cms.service.js';
import { getTopLineAnimation, storeTopLineAnimation } from '../src/services/topLineAnimation.service.js';
import SeasonalTheme from '../src/models/SeasonalTheme.js';
import { isAssetReferenced } from '../src/services/storage/assetCleanup.js';
import { presetConfig } from '../../shared/seasonalThemes.js';
import { DEFAULT_TOP_LINE } from '../../shared/topLine.js';
import { christmasLottie } from '../../tests/fixtures/lottie.js';

before(() => mongoose.connect(process.env.MONGODB_URI));
after(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });

test('uploads persist, publish through Top Line and expire only when unused', async () => {
  // Settings saved before this feature have no animation line.
  await WebsiteSettings.collection.insertOne({ singletonKey: 'primary', websiteName: 'Shop', topLine: { enabled: true, text: 'Hello', fontFamily: 'serif' } });
  assert.equal((await getTopLine()).lottie.enabled, false); assert.equal((await getPublicWebsiteSettings()).topLine.lottie.enabled, false);

  const actor = { actor: { id: 'admin' }, requestId: 'r1' };
  const used = await auditContext.run(actor, () => storeTopLineAnimation(JSON.stringify(christmasLottie())));
  const unused = await storeTopLineAnimation(JSON.stringify(christmasLottie({ color: [1, 0, 0] })));
  assert.equal(await AuditLog.countDocuments(), 0, 'animation bytes stay out of the journal');
  assert.equal(JSON.parse(await getTopLineAnimation(used.id)).layers.length, 1);

  const lottie = { enabled: true, animations: [{ id: used.id, name: 'Tree' }], height: 32, layout: 'center', speed: 'fast' };
  await updateTopLine({ ...DEFAULT_TOP_LINE, fontFamily: 'festive', lottie }, new mongoose.Types.ObjectId());
  const saved = JSON.parse(JSON.stringify((await getPublicWebsiteSettings()).topLine));
  assert.deepEqual(saved.lottie, lottie); assert.equal(saved.fontFamily, 'festive');

  await TopLineAnimation.collection.updateMany({}, { $set: { updatedAt: new Date(Date.now() - 3 * 86400000) } });
  const fresh = await storeTopLineAnimation(JSON.stringify(christmasLottie({ color: [0, 0, 1] })));
  assert.ok(await getTopLineAnimation(used.id)); assert.ok(await getTopLineAnimation(fresh.id)); assert.equal(await getTopLineAnimation(unused.id), null);
  await assert.rejects(updateTopLine({ ...DEFAULT_TOP_LINE, lottie: { ...lottie, animations: [{ id: unused.id, name: '' }] } }), /no longer available/);
});

test('files placed by a seasonal theme are kept in its draft, live version and history', async () => {
  const store = shade => storeTopLineAnimation(JSON.stringify(christmasLottie({ color: [shade, .3, .3] })));
  const [draft, live, earlier, spare] = [await store(.11), await store(.22), await store(.33), await store(.44)];
  const place = { spot: 'hero', x: 50, y: 50, size: 100, rotate: 0 };
  const item = extra => ({ id: 'a', name: '', area: 'page', pages: 'home', motion: 'still', desktop: place, phone: null, showOnPhone: true, ...extra });
  await SeasonalTheme.create({ name: 'Theme', preset: 'diwali', draft: { ...presetConfig('diwali'), items: [item({ kind: 'lottie', value: draft.id }), item({ id: 'b', kind: 'image', asset: { url: 'https://x.test/a.png', publicId: 'themes/a' } })] },
    published: { ...presetConfig('diwali'), moment: { ...presetConfig('diwali').moment, scene: 'custom', source: { kind: 'lottie', value: live.id } } },
    history: [{ config: { ...presetConfig('diwali'), items: [item({ kind: 'lottie', value: earlier.id })], moment: { source: { kind: 'image', asset: { url: 'https://x.test/b.png', publicId: 'themes/b' } } } } }] });
  await TopLineAnimation.collection.updateMany({}, { $set: { updatedAt: new Date(Date.now() - 3 * 86400000) } });
  await store(.55);
  for (const { id } of [draft, live, earlier]) assert.ok(await getTopLineAnimation(id));
  assert.equal(await getTopLineAnimation(spare.id), null);
  assert.equal(await isAssetReferenced({ publicId: 'themes/a' }), true); assert.equal(await isAssetReferenced({ publicId: 'themes/b' }), true); assert.equal(await isAssetReferenced({ publicId: 'themes/c' }), false);
});
