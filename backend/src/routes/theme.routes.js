import { retireRemovedMedia } from '../services/storage/retireMedia.js';
import express, { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import SeasonalTheme from '../models/SeasonalTheme.js';
import WebsiteSettings from '../models/WebsiteSettings.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { AppError } from '../utils/AppError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { uploadSingle } from '../middlewares/upload.middleware.js';
import storageService from '../services/storage/storage.service.js';
import { themeConfigSchema as config, themeInputSchema as input } from '../validators/theme.validator.js';
import { normalizeThemeConfig, themeAnimations } from '../../../shared/seasonalThemes.js';
import { LOTTIE_CONTENT_TYPE, LOTTIE_MAX_BYTES } from '../../../shared/topLineAnimation.js';
import { assertTopLineAnimations, storeTopLineAnimation } from '../services/topLineAnimation.service.js';
import { getActiveTheme } from '../services/theme.service.js';
import { config as environment } from '../config/env.js';
import { storeLocalThemeImage } from '../services/themeAssets.service.js';

const parse = (schema, body) => { const result = schema.safeParse(body); if (!result.success) throw new AppError(result.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; '), 400); return result.data; };
const find = async id => { if (!mongoose.isValidObjectId(id)) throw new AppError('Invalid theme ID', 400); const theme = await SeasonalTheme.findById(id); if (!theme) throw new AppError('Theme not found', 404); return theme; };
const checkRevision = (theme, body) => { if (body?.revision !== theme.revision) throw new AppError('Theme changed in another session. Reload before saving.', 409, ERROR_CODES.CONFLICT); };
export const publicTheme = asyncHandler(async (req, res) => {
  const theme = await getActiveTheme();
  res.set('Cache-Control', 'no-store');
  ApiResponse.success(res, 'Store theme', { theme });
});
const assertAnimations = draft => assertTopLineAnimations(themeAnimations(draft).map(id => ({ id })));
const router = Router(); // Mounted beneath the authenticated admin CMS router.
router.get('/', asyncHandler(async (req, res) => ApiResponse.success(res, 'Themes', { themes: await SeasonalTheme.find().sort({ updatedAt: -1 }).lean(), active: await getActiveTheme() })));
router.get('/:id', asyncHandler(async (req, res) => ApiResponse.success(res, 'Theme', { theme: await find(req.params.id) })));
router.post('/', asyncHandler(async (req, res) => { const data = parse(input, req.body); await assertAnimations(data.draft); ApiResponse.success(res, 'Theme created', { theme: await SeasonalTheme.create({ ...data, preset: data.draft.preset, updatedBy: req.user._id }) }, 201); }));
router.put('/:id', asyncHandler(async (req, res) => {
  const data = parse(input, req.body); const theme = await find(req.params.id); checkRevision(theme, data); await assertAnimations(data.draft);
  // Atomic compare-and-swap protects against simultaneous editors.
  const saved = await SeasonalTheme.findOneAndUpdate({ _id: theme._id, revision: data.revision }, { $set: { name: data.name, preset: data.draft.preset, draft: data.draft, schedule: data.schedule, updatedBy: req.user._id }, $inc: { revision: 1 } }, { new: true });
  if (!saved) throw new AppError('Theme changed in another session. Reload before saving.', 409);
  await retireRemovedMedia(theme, saved);
  ApiResponse.success(res, 'Draft saved', { theme: saved });
}));
const readAnimation = express.text({ type: LOTTIE_CONTENT_TYPE, limit: LOTTIE_MAX_BYTES });
router.post('/animations', (req, res, next) => readAnimation(req, res, error => next(error?.type === 'entity.too.large' ? new AppError('Choose an animation under 2 MB.', 400) : error)), asyncHandler(async (req, res) => {
  ApiResponse.success(res, 'Animation uploaded', { animation: await storeTopLineAnimation(req.body) }, 201);
}));
const choose = activeThemeId => WebsiteSettings.findOneAndUpdate({ singletonKey: 'primary' }, { $set: { activeThemeId, activeThemeSince: new Date() } }, { upsert: true });
router.delete('/:id', asyncHandler(async (req, res) => {
  const { revision } = parse(z.object({ revision: z.number().int().min(0) }).strict(), req.body);
  const theme = await find(req.params.id);
  checkRevision(theme, { revision });
  if ((await getActiveTheme()).id === String(theme._id)) throw new AppError('This theme is live on your store. Turn it off before deleting it.', 409, ERROR_CODES.CONFLICT);
  const removed = await SeasonalTheme.findOneAndDelete({ _id: theme._id, revision });
  if (!removed) throw new AppError('Theme changed in another session. Reload before deleting.', 409, ERROR_CODES.CONFLICT);
  await retireRemovedMedia(removed, null);
  ApiResponse.success(res, 'Theme deleted', { deleted: true });
}));
router.post('/:id/:action', asyncHandler(async (req, res) => {
  const theme = await find(req.params.id); const action = req.params.action;
  if (!['publish', 'apply', 'duplicate'].includes(action)) throw new AppError('Unknown theme action', 400);
  checkRevision(theme, req.body);
  if (action === 'duplicate') { ApiResponse.success(res, 'Theme duplicated', { theme: await SeasonalTheme.create({ name: `${theme.name.slice(0, 90)} (copy)`, preset: theme.preset, draft: normalizeThemeConfig(theme.draft, theme.preset), updatedBy: req.user._id }) }, 201); return; }
  // "publish" saves the design with its schedule; "apply" also shows it now.
  const draft = parse(config, normalizeThemeConfig(theme.draft, theme.preset)); await assertAnimations(draft);
  const { enabled, startAt, endAt, priority } = theme.schedule;
  if (action === 'apply' && enabled && +new Date(endAt) <= Date.now()) throw new AppError('This theme’s schedule has already ended. Change or switch off the schedule before applying it.', 400);
  const saved = await SeasonalTheme.findOneAndUpdate({ _id: theme._id, revision: theme.revision }, { $set: { draft, published: draft, publishedSchedule: { enabled, startAt, endAt, priority }, publishedAt: new Date(), archived: false, history: [...theme.history, ...(theme.published ? [{ config: theme.published, publishedAt: theme.publishedAt || null }] : [])].slice(-10), updatedBy: req.user._id }, $inc: { revision: 1 } }, { new: true });
  if (!saved) throw new AppError('Theme changed in another session. Reload before publishing.', 409);
  await retireRemovedMedia(theme, saved);
  if (action === 'apply') await choose(String(theme._id));
  ApiResponse.success(res, action === 'apply' ? 'Theme applied' : 'Theme published', { theme: await find(theme._id), active: await getActiveTheme() });
}));
router.post('/:id/assets/:slot', uploadSingle('file', 'cms'), asyncHandler(async (req, res) => {
  await find(req.params.id);
  if (!['background', 'footer', 'item'].includes(req.params.slot)) throw new AppError('Choose the background, the bottom line or a decoration for this picture', 400);
  let file;
  if (['development', 'dev'].includes(environment.storageProvider) && environment.nodeEnv !== 'test') {
    const local = await storeLocalThemeImage(req.file);
    file = { url: `${req.protocol}://${req.get('host')}${environment.apiBaseUrl}/content/theme-assets/${local.filename}`, publicId: local.publicId };
  } else file = await storageService.uploadFile({ ...req.file, folder: 'cms/themes', category: 'cms' });
  // Kept until explicitly referenced by a saved draft; never delete assets still used by published history.
  ApiResponse.success(res, 'Decoration uploaded', { asset: { url: file.url, publicId: file.publicId } });
}));
// Switches the festival look off until another theme is applied or scheduled.
export const turnOffTheme = asyncHandler(async (req, res) => {
  await choose('default');
  ApiResponse.success(res, 'Store default restored', { active: await getActiveTheme() });
});
export default router;
