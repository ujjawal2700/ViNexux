import { createHash } from 'node:crypto';
import { sanitizeLottie } from '../../../shared/topLineAnimation.js';
import { TopLineAnimation } from '../models/TopLineAnimation.js';
import { WebsiteSettings } from '../models/WebsiteSettings.js';
import SeasonalTheme from '../models/SeasonalTheme.js';
import { auditContext } from '../audit/audit.js';
import { AppError } from '../utils/AppError.js';

const DAY = 24 * 60 * 60 * 1000;
const invalid = message => new AppError(message, 400, 'VALIDATION_ERROR');

export async function storeTopLineAnimation(body) {
  let source, data;
  try { source = JSON.parse(typeof body === 'string' ? body : ''); }
  catch { throw invalid('This is not a valid Lottie animation. Export it as Lottie JSON or .lottie and try again.'); }
  try { data = JSON.stringify(sanitizeLottie(source)); } catch (error) { throw invalid(error.message); }
  const id = createHash('sha256').update(data).digest('hex');
  // Like other uploaded files, the bytes stay out of the audit journal. Choosing
  // the animation for the website is a Top Line change and is journaled.
  await auditContext.run(undefined, async () => {
    await TopLineAnimation.updateOne({ _id: id }, { $set: { data } }, { upsert: true });
    // Uploads that were never saved, or were removed, expire after a day.
    const settings = await WebsiteSettings.findOne({ singletonKey: 'primary' }).select('topLine').lean();
    const used = (settings?.topLine?.lottie?.animations || []).map(animation => animation.id);
    // Seasonal themes share this store, including their drafts and earlier versions.
    const themed = await Promise.all(['draft', 'published', 'history.config'].flatMap(version => [`${version}.items.value`, `${version}.moment.source.value`]).map(path => SeasonalTheme.distinct(path)));
    used.push(...themed.flat().filter(value => /^[a-f0-9]{64}$/.test(value)));
    await TopLineAnimation.deleteMany({ _id: { $nin: [...used, id] }, updatedAt: { $lt: new Date(Date.now() - DAY) } });
  });
  return { id };
}

export async function getTopLineAnimation(id) {
  if (!/^[a-f0-9]{64}$/.test(id)) return null;
  return (await TopLineAnimation.findById(id).select('data').lean())?.data || null;
}

export async function assertTopLineAnimations(animations = []) {
  const ids = [...new Set(animations.map(animation => animation.id))];
  if (ids.length && await TopLineAnimation.countDocuments({ _id: { $in: ids } }) !== ids.length) throw invalid('An animation is no longer available. Remove it and upload it again.');
}
