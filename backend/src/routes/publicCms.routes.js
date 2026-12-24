import { Router } from 'express';
import { getTopLineAnimation } from '../services/topLineAnimation.service.js';
import { getFooterImage } from '../services/footerImage.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { publicTheme } from './theme.routes.js';
import { publicBannerGrid } from './bannerGrid.routes.js';
import { THEME_ASSET_DIRECTORY } from '../services/themeAssets.service.js';
import {
  fetchPublicBanners,
  fetchPublicPromoBanners,
  fetchPublicCmsPageBySlug,
  fetchPublicTrustBadges,
  fetchPublicFooterContent,
  fetchPublicWebsiteSettings,
} from '../controllers/publicCms.controller.js';
import { validate } from '../middlewares/validate.js';
import { getPageBySlugSchema } from '../validators/cms.validator.js';
import { publicCache } from '../middlewares/cacheControl.js';

const router = Router();

// Public Content Endpoints (No authentication required)
router.use(publicCache());
router.get('/theme', publicTheme);
router.get('/banner-grid', publicBannerGrid);
router.get('/theme-assets/:filename', (req, res, next) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|mp4)$/.test(req.params.filename)) return res.status(404).end();
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  res.set('Cross-Origin-Resource-Policy', 'cross-origin');
  res.sendFile(req.params.filename, { root: THEME_ASSET_DIRECTORY, dotfiles: 'deny' }, err => { if (err) next(err); });
});

// Named by content hash, so browsers may keep each animation forever.
router.get('/top-line-animations/:id', asyncHandler(async (req, res) => {
  const data = await getTopLineAnimation(req.params.id);
  if (!data) { res.set('Cache-Control', 'no-store'); return res.status(404).json({ success: false, message: 'Animation not found.' }); }
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  return res.type('application/json').send(data);
}));

// Named by a hash of the stored address, so a replaced image gets a new name.
router.get('/footer-image/:id', asyncHandler(async (req, res) => {
  const image = await getFooterImage(req.params.id);
  if (!image) { res.set('Cache-Control', 'no-store'); return res.status(404).json({ success: false, message: 'Image not found.' }); }
  res.set({ 'Cache-Control': 'public, max-age=2592000, immutable', 'Cross-Origin-Resource-Policy': 'cross-origin', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox", 'X-Content-Type-Options': 'nosniff' });
  return res.type(image.type).send(image.data);
}));

router.get('/banners', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); }, fetchPublicBanners);
router.get('/promotional-banners', fetchPublicPromoBanners);
router.get('/pages/:slug', validate(getPageBySlugSchema), fetchPublicCmsPageBySlug);
router.get('/trust-badges', fetchPublicTrustBadges);
router.get('/footer-content', fetchPublicFooterContent);
router.get('/website-settings', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); }, fetchPublicWebsiteSettings);

export default router;
