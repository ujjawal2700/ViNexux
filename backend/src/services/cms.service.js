import { retireRemovedMedia } from './storage/retireMedia.js';
import { BRAND_NAME, brandName } from '../../../shared/brandName.js';
import { SITE_TITLE, SITE_DESCRIPTION } from '../../../shared/seo.js';
import { Banner } from '../models/Banner.js';
import { getActiveTheme } from './theme.service.js';
import { PromotionalBanner } from '../models/PromotionalBanner.js';
import { CmsPage } from '../models/CmsPage.js';
import { TrustBadge } from '../models/TrustBadge.js';
import { FooterContent } from '../models/FooterContent.js';
import { assertTopLineAnimations } from './topLineAnimation.service.js';
import { DEFAULT_TOP_LINE } from '../../../shared/topLine.js';
import { WebsiteSettings } from '../models/WebsiteSettings.js';
import { storageService } from './storage/storage.service.js';
import { AppError } from '../utils/AppError.js';
import { HTTP_STATUS } from '../constants/httpStatusCodes.js';
import { ERROR_CODES } from '../constants/errorCodes.js';

// ==========================================
// 1. HERO BANNERS SERVICE
// ==========================================

export const createBanner = async (payload) => {
  return await Banner.create(payload);
};

export const getBanners = async (query = {}) => {
  const { page = 1, limit = 20, isActive } = query;
  const filter = {};
  if (isActive !== undefined) {
    filter.isActive = isActive === 'true' || isActive === true;
  }
  const skip = (page - 1) * limit;
  const totalItems = await Banner.countDocuments(filter);
  const banners = await Banner.find(filter)
    .sort({ sortOrder: 1, createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  return {
    banners,
    pagination: {
      total: totalItems,
      totalItems,
      totalPages: Math.ceil(totalItems / limit) || 1,
      currentPage: page,
      page,
      limit,
    },
  };
};

export const getBannerById = async (id) => {
  const banner = await Banner.findById(id);
  if (!banner) {
    throw new AppError('Banner not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }
  return banner;
};

export const updateBanner = async (id, payload) => {
  const previous = await Banner.findById(id);
  const banner = await Banner.findByIdAndUpdate(id, payload, { new: true, runValidators: true });
  if (!banner) {
    throw new AppError('Banner not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }
  await retireRemovedMedia(previous?.image, banner.image);
  return banner;
};

export const deleteBanner = async (id) => {
  const banner = await Banner.findByIdAndDelete(id);
  if (!banner) {
    throw new AppError('Banner not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }
  await retireRemovedMedia(banner.image, null);
  return { message: 'Banner deleted successfully' };
};

export const getPublicActiveBanners = async () => {
  const theme = await getActiveTheme();
  const ids = theme.config.bannerIds || [];
  if (ids.length) {
    const banners = await Banner.find({ _id: { $in: ids }, isActive: true }).lean();
    if (banners.length) return ids.map(id => banners.find(b => String(b._id) === id)).filter(Boolean);
  }
  return await Banner.find({ isActive: true }).sort({ sortOrder: 1, createdAt: -1 }).lean();
};

// ==========================================
// 2. PROMOTIONAL BANNERS SERVICE
// ==========================================

export const createPromoBanner = async (payload) => {
  return await PromotionalBanner.create(payload);
};

export const getPromoBanners = async (query = {}) => {
  const { page = 1, limit = 20, isActive } = query;
  const filter = {};
  if (isActive !== undefined) {
    filter.isActive = isActive === 'true' || isActive === true;
  }
  const skip = (page - 1) * limit;
  const totalItems = await PromotionalBanner.countDocuments(filter);
  const promotionalBanners = await PromotionalBanner.find(filter)
    .sort({ sortOrder: 1, createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  return {
    promotionalBanners,
    pagination: {
      total: totalItems,
      totalItems,
      totalPages: Math.ceil(totalItems / limit) || 1,
      currentPage: page,
      page,
      limit,
    },
  };
};

export const getPromoBannerById = async (id) => {
  const promoBanner = await PromotionalBanner.findById(id);
  if (!promoBanner) {
    throw new AppError('Promotional banner not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }
  return promoBanner;
};

export const updatePromoBanner = async (id, payload) => {
  const previous = await PromotionalBanner.findById(id);
  const promoBanner = await PromotionalBanner.findByIdAndUpdate(id, payload, {
    new: true,
    runValidators: true,
  });
  if (!promoBanner) {
    throw new AppError('Promotional banner not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }
  await retireRemovedMedia(previous?.image, promoBanner.image);
  return promoBanner;
};

export const deletePromoBanner = async (id) => {
  const promoBanner = await PromotionalBanner.findByIdAndDelete(id);
  if (!promoBanner) {
    throw new AppError('Promotional banner not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }
  await retireRemovedMedia(promoBanner.image, null);
  return { message: 'Promotional banner deleted successfully' };
};

export const getPublicActivePromoBanners = async () => {
  const now = new Date();
  return await PromotionalBanner.find({
    isActive: true,
    $or: [{ startDate: { $exists: false } }, { startDate: null }, { startDate: { $lte: now } }],
    $or: [{ endDate: { $exists: false } }, { endDate: null }, { endDate: { $gte: now } }],
  })
    .sort({ sortOrder: 1, createdAt: -1 })
    .lean();
};

// ==========================================
// 3. CMS PAGES SERVICE
// ==========================================

export const createCmsPage = async (payload, adminUserId) => {
  const existing = await CmsPage.findOne({ slug: payload.slug.toLowerCase().trim() });
  if (existing) {
    throw new AppError(`CMS Page with slug '${payload.slug}' already exists.`, HTTP_STATUS.BAD_REQUEST, ERROR_CODES.BAD_REQUEST);
  }
  return await CmsPage.create({
    ...payload,
    updatedBy: adminUserId,
  });
};

export const getCmsPages = async (query = {}) => {
  const { page = 1, limit = 20, isPublished } = query;
  const filter = {};
  if (isPublished !== undefined) {
    filter.isPublished = isPublished === 'true' || isPublished === true;
  }
  const skip = (page - 1) * limit;
  const totalItems = await CmsPage.countDocuments(filter);
  const pages = await CmsPage.find(filter)
    .populate('updatedBy', 'fullName email role')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  return {
    pages,
    pagination: {
      total: totalItems,
      totalItems,
      totalPages: Math.ceil(totalItems / limit) || 1,
      currentPage: page,
      page,
      limit,
    },
  };
};

export const getCmsPageById = async (id) => {
  const cmsPage = await CmsPage.findById(id).populate('updatedBy', 'fullName email role');
  if (!cmsPage) {
    throw new AppError('CMS Page not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }
  return cmsPage;
};

export const updateCmsPage = async (id, payload, adminUserId) => {
  if (payload.slug) {
    const existing = await CmsPage.findOne({
      slug: payload.slug.toLowerCase().trim(),
      _id: { $ne: id },
    });
    if (existing) {
      throw new AppError(`CMS Page with slug '${payload.slug}' already exists.`, HTTP_STATUS.BAD_REQUEST, ERROR_CODES.BAD_REQUEST);
    }
  }

  const cmsPage = await CmsPage.findByIdAndUpdate(
    id,
    { ...payload, updatedBy: adminUserId },
    { new: true, runValidators: true }
  ).populate('updatedBy', 'fullName email role');

  if (!cmsPage) {
    throw new AppError('CMS Page not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }
  return cmsPage;
};

export const deleteCmsPage = async (id) => {
  const cmsPage = await CmsPage.findByIdAndDelete(id);
  if (!cmsPage) {
    throw new AppError('CMS Page not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }
  return { message: 'CMS Page deleted successfully' };
};

export const getPublicCmsPageBySlug = async (slug) => {
  const normalized = (slug || '').toLowerCase().trim();
  const candidates = [normalized];
  if (normalized === 'privacy') candidates.push('privacy-policy');
  if (normalized === 'privacy-policy') candidates.push('privacy');
  if (normalized === 'terms') candidates.push('terms-and-conditions');
  if (normalized === 'terms-and-conditions') candidates.push('terms');

  const cmsPage = await CmsPage.findOne({ slug: { $in: candidates }, isPublished: true }).lean();
  if (!cmsPage) {
    throw new AppError('Page not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }
  return cmsPage;
};

// ==========================================
// 4. TRUST BADGES SERVICE
// ==========================================

export const createTrustBadge = async (payload) => {
  return await TrustBadge.create(payload);
};

export const getTrustBadges = async (query = {}) => {
  const { page = 1, limit = 20, isActive } = query;
  const filter = {};
  if (isActive !== undefined) {
    filter.isActive = isActive === 'true' || isActive === true;
  }
  const skip = (page - 1) * limit;
  const totalItems = await TrustBadge.countDocuments(filter);
  const trustBadges = await TrustBadge.find(filter)
    .sort({ sortOrder: 1, createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  return {
    trustBadges,
    pagination: {
      total: totalItems,
      totalItems,
      totalPages: Math.ceil(totalItems / limit) || 1,
      currentPage: page,
      page,
      limit,
    },
  };
};

export const getTrustBadgeById = async (id) => {
  const badge = await TrustBadge.findById(id);
  if (!badge) {
    throw new AppError('Trust badge not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }
  return badge;
};

export const updateTrustBadge = async (id, payload) => {
  const previous = await TrustBadge.findById(id);
  const badge = await TrustBadge.findByIdAndUpdate(id, payload, { new: true, runValidators: true });
  if (!badge) {
    throw new AppError('Trust badge not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }
  await retireRemovedMedia(previous?.icon, badge.icon);
  return badge;
};

export const deleteTrustBadge = async (id) => {
  const badge = await TrustBadge.findByIdAndDelete(id);
  if (!badge) {
    throw new AppError('Trust badge not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }
  await retireRemovedMedia(badge.icon, null);
  return { message: 'Trust badge deleted successfully' };
};

export const getPublicActiveTrustBadges = async () => {
  return await TrustBadge.find({ isActive: true }).sort({ sortOrder: 1, createdAt: -1 }).lean();
};

// ==========================================
// 5. FOOTER CONTENT SERVICE
// ==========================================

const normalizeFooter = (footer) => {
  if (!footer) return null;
  const doc = typeof footer.toObject === 'function' ? footer.toObject() : { ...footer };
  const defaultSectionOrder = ['contact', 'about', 'information', 'support', 'bank'];
  const suppliedOrder = Array.isArray(doc.sectionOrder) ? doc.sectionOrder : [];
  doc.sectionOrder = [...new Set(suppliedOrder.filter((key) => defaultSectionOrder.includes(key)))];
  for (const key of defaultSectionOrder) if (!doc.sectionOrder.includes(key)) doc.sectionOrder.push(key);

  // Backwards compatibility fallbacks
  if ((!doc.phoneNumbers || doc.phoneNumbers.length === 0) && doc.phone) {
    doc.phoneNumbers = [{ number: doc.phone, label: 'Primary' }];
  } else if (!doc.phoneNumbers) {
    doc.phoneNumbers = [];
  }

  if ((!doc.whatsappNumbers || doc.whatsappNumbers.length === 0) && doc.whatsappNumber) {
    doc.whatsappNumbers = [{ number: doc.whatsappNumber, label: 'WhatsApp' }];
  } else if (!doc.whatsappNumbers) {
    doc.whatsappNumbers = [];
  }

  if ((!doc.emails || doc.emails.length === 0) && doc.email) {
    doc.emails = [{ email: doc.email, label: 'Primary' }];
  } else if (!doc.emails) {
    doc.emails = [];
  }

  if (!doc.bankAccounts) {
    doc.bankAccounts = [];
  }
  if (!doc.bankDetailsHeading) {
    doc.bankDetailsHeading = 'Bank Details';
  }
  if (doc.showBankDetails === undefined) {
    doc.showBankDetails = true;
  }

  return doc;
};

export const getFooterContent = async () => {
  let footer = await FooterContent.findOne({}).sort({ updatedAt: -1 }).lean();
  if (!footer) {
    footer = await FooterContent.create({ companyName: BRAND_NAME, isActive: true });
    footer = footer.toObject ? footer.toObject() : footer;
  }
  return normalizeFooter(footer);
};

export const updateFooterContent = async (payload) => {
  const updateData = { ...payload };

  // Sync primary phone, email, whatsapp with arrays if provided
  if (Array.isArray(updateData.phoneNumbers) && updateData.phoneNumbers.length > 0) {
    const firstPhone = updateData.phoneNumbers[0]?.number;
    if (firstPhone && !updateData.phone) {
      updateData.phone = firstPhone;
    }
  } else if (updateData.phone && (!updateData.phoneNumbers || updateData.phoneNumbers.length === 0)) {
    updateData.phoneNumbers = [{ number: updateData.phone, label: 'Primary' }];
  }

  if (Array.isArray(updateData.whatsappNumbers) && updateData.whatsappNumbers.length > 0) {
    const firstWa = updateData.whatsappNumbers.find(item => item.type !== 'call')?.number;
    if (firstWa && !updateData.whatsappNumber) {
      updateData.whatsappNumber = firstWa;
    }
  } else if (updateData.whatsappNumber && (!updateData.whatsappNumbers || updateData.whatsappNumbers.length === 0)) {
    updateData.whatsappNumbers = [{ number: updateData.whatsappNumber, label: 'WhatsApp' }];
  }

  if (Array.isArray(updateData.emails) && updateData.emails.length > 0) {
    const firstEmail = updateData.emails[0]?.email;
    if (firstEmail && !updateData.email) {
      updateData.email = firstEmail;
    }
  } else if (updateData.email && (!updateData.emails || updateData.emails.length === 0)) {
    updateData.emails = [{ email: updateData.email, label: 'Primary' }];
  }

  let footer = await FooterContent.findOne({}).sort({ updatedAt: -1 });
  const previous = footer?.toObject ? footer.toObject() : footer;
  if (!footer) {
    footer = await FooterContent.create({ ...updateData, isActive: updateData.isActive !== false });
  } else {
    footer = await FooterContent.findByIdAndUpdate(footer._id, { ...updateData, isActive: updateData.isActive !== false }, {
      new: true,
      runValidators: true,
    });
  }
  await retireRemovedMedia(previous, footer);
  return normalizeFooter(footer);
};

export const getPublicFooterContent = async () => {
  let footer = await FooterContent.findOne({ isActive: true }).sort({ updatedAt: -1 }).lean();
  if (!footer) {
    footer = await FooterContent.findOne({}).sort({ updatedAt: -1 }).lean();
  }
  return normalizeFooter(footer);
};

// ==========================================
// 6. WEBSITE / SEO SETTINGS SERVICE
// ==========================================

export const getWebsiteSettings = async () => {
  return WebsiteSettings.findOneAndUpdate(
    { singletonKey: 'primary' },
    { $setOnInsert: { singletonKey: 'primary' } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );
};

export const updateWebsiteSettings = async (payload, adminUserId) => {
  return WebsiteSettings.findOneAndUpdate(
    { singletonKey: 'primary' },
    { ...payload, singletonKey: 'primary', updatedBy: adminUserId },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );
};

export const getTopLine = async () => {
  const settings = await WebsiteSettings.findOne({ singletonKey: 'primary' }).select('topLine').lean();
  return { ...DEFAULT_TOP_LINE, ...settings?.topLine };
};

export const updateTopLine = async (topLine, adminUserId) => {
  await assertTopLineAnimations(topLine.lottie?.animations);
  const settings = await WebsiteSettings.findOneAndUpdate(
    { singletonKey: 'primary' }, { $set: { topLine, updatedBy: adminUserId } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  ).select('topLine');
  return { ...DEFAULT_TOP_LINE, ...settings.topLine.toObject() };
};

export const getPublicWebsiteSettings = async () => {
  // Storefront status polling must not update timestamps or create audit entries.
  const settings = await WebsiteSettings.findOne({ singletonKey: 'primary' }).lean() || await getWebsiteSettings();
  const metaTitle = brandName(settings.metaTitle), metaDescription = brandName(settings.metaDescription);
  const defaultMetaTitle = SITE_TITLE;
  const defaultMetaDescription = SITE_DESCRIPTION;
  return {
    websiteName: brandName(settings.websiteName),
    metaTitle: !metaTitle || metaTitle === 'VI Nexus | B2B CCTV & Security Equipment Distributor' || metaTitle === 'VI Nexus | IT, Laptop, CCTV & Networking Products' || metaTitle.includes("India's #1 Networking") ? defaultMetaTitle : metaTitle,
    metaDescription: !metaDescription || metaDescription.startsWith('VI Nexus is a leading B2B distributor') || metaDescription.startsWith('Browse laptops, computers, CCTV') || metaDescription.startsWith('Buy high-performance networking products') ? defaultMetaDescription : metaDescription,
    favicon: { url: settings.favicon?.url || '/favicon.jpeg' },
    logo: { url: settings.logo?.url || '/logo.png' },
    ogImage: { url: !settings.ogImage?.url || settings.ogImage.url === '/favicon.jpeg' ? '/social-preview.png' : settings.ogImage.url },
    promoPopupIntervalMinutes: settings.promoPopupIntervalMinutes ?? 15,
    promoPopupEnabled: settings.promoPopupEnabled ?? true,
    maintenanceEnabled: settings.maintenanceEnabled ?? false,
    maintenanceMessage: brandName(settings.maintenanceMessage),
    topLine: { ...DEFAULT_TOP_LINE, ...(settings.topLine?.toObject?.() || settings.topLine) },
  };
};

export const uploadWebsiteAsset = async (field, file, adminUserId) => {
  const allowedFields = {
    favicon: 'favicon',
    logo: 'logo',
    ogImage: 'og-image',
  };
  if (!allowedFields[field]) {
    throw new AppError('Invalid website asset field.', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.VALIDATION_ERROR);
  }

  const settings = await getWebsiteSettings();
  await storageService.replaceFile({
    oldPublicId: settings[field]?.publicId,
    oldUrl: settings[field]?.url,
    buffer: file.buffer,
    originalname: file.originalname,
    mimetype: file.mimetype,
    folder: `vinexus/website/${allowedFields[field]}`,
    category: 'cms',
    commit: async asset => { settings[field] = { url: asset.url, publicId: asset.publicId }; settings.updatedBy = adminUserId; await settings.save(); },
  });
  return settings;
};

export const uploadBannerImage = async (id, file) => {
  const banner = await Banner.findById(id);
  if (!banner) {
    throw new AppError('Banner not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }

  const oldPublicId = banner.image?.publicId;
  const folder = 'vinexus/banners';
  await storageService.replaceFile({
    oldPublicId,
    oldUrl: banner.image?.url,
    buffer: file.buffer,
    originalname: file.originalname,
    mimetype: file.mimetype,
    folder,
    category: 'cms',
    commit: async asset => { banner.image = { url: asset.url, publicId: asset.publicId }; await banner.save(); },
  });
  return banner;
};

export const uploadPromoBannerImage = async (id, file) => {
  const promo = await PromotionalBanner.findById(id);
  if (!promo) {
    throw new AppError('Promotional banner not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }

  const oldPublicId = promo.image?.publicId;
  const folder = 'vinexus/promotional-banners';
  await storageService.replaceFile({
    oldPublicId,
    oldUrl: promo.image?.url,
    buffer: file.buffer,
    originalname: file.originalname,
    mimetype: file.mimetype,
    folder,
    category: 'cms',
    commit: async asset => { promo.image = { url: asset.url, publicId: asset.publicId }; await promo.save(); },
  });
  return promo;
};

export const uploadTrustBadgeIcon = async (id, file) => {
  const badge = await TrustBadge.findById(id);
  if (!badge) {
    throw new AppError('Trust badge not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }

  const oldPublicId = badge.icon?.publicId;
  const folder = 'vinexus/trust-badges';
  await storageService.replaceFile({
    oldPublicId,
    oldUrl: badge.icon?.url,
    buffer: file.buffer,
    originalname: file.originalname,
    mimetype: file.mimetype,
    folder,
    category: 'cms',
    commit: async asset => { badge.icon = { url: asset.url, publicId: asset.publicId }; await badge.save(); },
  });
  return badge;
};
