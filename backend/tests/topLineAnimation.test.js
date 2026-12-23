import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { auditContext, AuditLog } from '../src/audit/audit.js';
import { TopLineAnimation } from '../src/models/TopLineAnimation.js';
import { WebsiteSettings } from '../src/models/WebsiteSettings.js';
import { getPublicWebsiteSettings, getTopLine, updateTopLine } from '../src/services/cms.service.js';
import { getTopLineAnimation, storeTopLineAnimation } from '../src/services/topLineAnimation.service.js';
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
