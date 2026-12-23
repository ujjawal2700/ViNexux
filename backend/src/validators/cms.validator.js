import { z } from 'zod';
import { DEFAULT_LOTTIE, LOTTIE_HEIGHTS, LOTTIE_LAYOUTS, LOTTIE_MAX_ANIMATIONS } from '../../../shared/topLineAnimation.js';
import { TOP_LINE_MOTION_PRESETS, DEFAULT_TOP_LINE, TOP_LINE_MAX_LENGTH, TOP_LINE_EFFECTS, TOP_LINE_SPEEDS, TOP_LINE_DENSITIES, TOP_LINE_FONT_WEIGHTS, TOP_LINE_FONT_STYLES, TOP_LINE_FONT_FAMILIES } from '../../../shared/topLine.js';
import mongoose from 'mongoose';

const isValidObjectId = (val) => mongoose.Types.ObjectId.isValid(val);

const noScriptTag = (val) => {
  if (typeof val !== 'string') return true;
  const scriptRegex = /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi;
  const inlineJsRegex = /on\w+\s*=/gi;
  return !scriptRegex.test(val) && !inlineJsRegex.test(val);
};

export const getByIdSchema = {
  params: z.object({
    id: z
      .string({ required_error: 'ID parameter is required' })
      .refine(isValidObjectId, { message: 'Invalid ID format. Must be a valid MongoDB ObjectId' }),
  }),
};

export const bannerSchema = {
  body: z.object({
    title: z.string().trim().max(150).optional(),
    subtitle: z.string().trim().max(300).optional(),
    image: z.object({
      url: z.string({ required_error: 'Image URL is required' }).trim().min(1, { message: 'Image URL cannot be empty' }),
      publicId: z.string().trim().optional(),
    }),
    link: z.string().trim().optional(),
    buttonText: z.string().trim().max(50).optional(),
    isActive: z.boolean().optional().default(true),
    sortOrder: z.number().int().min(0).optional().default(0),
  }),
};

export const updateBannerSchema = {
  params: z.object({
    id: z.string().refine(isValidObjectId, { message: 'Invalid banner ID format' }),
  }),
  body: bannerSchema.body.partial(),
};

const promoBannerBodyObject = z.object({
  title: z.string({ required_error: 'Title is required' }).trim().min(1).max(150),
  image: z.object({
    url: z.string({ required_error: 'Image URL is required' }).trim().min(1),
    publicId: z.string().trim().optional(),
  }),
  link: z.string().trim().optional(),
  sortOrder: z.number().int().min(0).optional().default(0),
  isActive: z.boolean().optional().default(true),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

const validateDates = (data) => {
  if (data.startDate && data.endDate) {
    return new Date(data.endDate) >= new Date(data.startDate);
  }
  return true;
};

export const promoBannerSchema = {
  body: promoBannerBodyObject.refine(validateDates, {
    message: 'End date cannot be earlier than start date',
    path: ['endDate'],
  }),
};

export const updatePromoBannerSchema = {
  params: z.object({
    id: z.string().refine(isValidObjectId, { message: 'Invalid promo banner ID format' }),
  }),
  body: promoBannerBodyObject.partial().refine(validateDates, {
    message: 'End date cannot be earlier than start date',
    path: ['endDate'],
  }),
};

export const cmsPageSchema = {
  body: z.object({
    slug: z
      .string({ required_error: 'Page slug is required' })
      .trim()
      .toLowerCase()
      .min(1)
      .max(100)
      .regex(/^[a-z0-9-]+$/, { message: 'Slug can only contain lowercase alphanumeric characters and hyphens' }),
    title: z.string({ required_error: 'Title is required' }).trim().min(1).max(150),
    content: z
      .string({ required_error: 'Content is required' })
      .trim()
      .min(1)
      .refine(noScriptTag, { message: 'Content contains invalid or unsafe script tags' }),
    isPublished: z.boolean().optional().default(true),
  }),
};

export const updateCmsPageSchema = {
  params: z.object({
    id: z.string().refine(isValidObjectId, { message: 'Invalid page ID format' }),
  }),
  body: z.object({
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(1)
      .max(100)
      .regex(/^[a-z0-9-]+$/, { message: 'Slug can only contain lowercase alphanumeric characters and hyphens' })
      .optional(),
    title: z.string().trim().min(1).max(150).optional(),
    content: z
      .string()
      .trim()
      .min(1)
      .refine(noScriptTag, { message: 'Content contains invalid or unsafe script tags' })
      .optional(),
    isPublished: z.boolean().optional(),
  }),
};

export const trustBadgeSchema = {
  body: z.object({
    title: z.string({ required_error: 'Title is required' }).trim().min(1).max(100),
    description: z.string().trim().max(300).optional(),
    icon: z
      .object({
        url: z.string().trim().min(1),
        publicId: z.string().trim().optional(),
      })
      .optional(),
    isActive: z.boolean().optional().default(true),
    sortOrder: z.number().int().min(0).optional().default(0),
  }),
};

export const updateTrustBadgeSchema = {
  params: z.object({
    id: z.string().refine(isValidObjectId, { message: 'Invalid trust badge ID format' }),
  }),
  body: trustBadgeSchema.body.partial(),
};

export const footerContentSchema = {
  body: z.object({
    companyName: z.string().trim().max(150).optional(),
    companyDescription: z.string().trim().max(500).optional(),
    email: z.string().trim().email({ message: 'Invalid email address format' }).optional().or(z.literal('')),
    phone: z.string().trim().optional(),
    whatsappNumber: z.string().trim().max(20).optional(),
    whatsappMessageNote: z.string().trim().max(500).optional(),
    address: z.string().trim().optional(),
    mapUrl: z.string().trim().max(1000).optional(),
    aboutHeading: z.string().trim().max(80).optional(),
    quickLinksHeading: z.string().trim().max(80).optional(),
    legalLinksHeading: z.string().trim().max(80).optional(),
    contactHeading: z.string().trim().max(80).optional(),
    sectionOrder: z.array(z.enum(['contact', 'about', 'information', 'support', 'bank'])).length(5).optional(),
    quickLinks: z
      .array(
        z.object({
          label: z.string().trim().min(1),
          url: z.string().trim().min(1),
          iconUrl: z.string().trim().max(1000).optional().or(z.literal('')),
          sortOrder: z.number().int().min(0).optional().default(0),
        })
      )
      .optional(),
    legalLinks: z
      .array(
        z.object({
          label: z.string().trim().min(1),
          url: z.string().trim().min(1),
          iconUrl: z.string().trim().max(1000).optional().or(z.literal('')),
          sortOrder: z.number().int().min(0).optional().default(0),
        })
      )
      .optional(),
    socialLinks: z
      .array(
        z.object({
          label: z.string().trim().min(1),
          url: z.string().trim().min(1),
          iconUrl: z.string().trim().max(1000).optional().or(z.literal('')),
          sortOrder: z.number().int().min(0).optional().default(0),
        })
      )
      .max(20)
      .optional(),
    phoneNumbers: z
      .array(
        z.object({
          number: z.string().trim().min(1, 'Phone number cannot be empty').max(50),
          label: z.string().trim().max(100).optional().default(''),
        })
      )
      .max(15)
      .optional(),
    whatsappNumbers: z
      .array(
        z.object({
          number: z.string().trim().min(1, 'Support number cannot be empty').max(50),
          type: z.enum(['whatsapp', 'call']).default('whatsapp'),
          label: z.string().trim().max(100).optional().default(''),
        })
      )
      .max(15)
      .optional(),
    emails: z
      .array(
        z.object({
          email: z.string().trim().email({ message: 'Invalid email address format' }).max(150),
          label: z.string().trim().max(100).optional().default(''),
        })
      )
      .max(15)
      .optional(),
    bankDetailsHeading: z.string().trim().max(80).optional(),
    showBankDetails: z.boolean().optional().default(true),
    bankAccounts: z
      .array(
        z.object({
          accountName: z.string().trim().max(150).optional().default(''),
          bankName: z.string().trim().max(150).optional().default(''),
          accountNumber: z.string().trim().max(50).optional().default(''),
          ifscCode: z.string().trim().max(30).optional().default(''),
          branch: z.string().trim().max(150).optional().default(''),
          accountType: z.string().trim().max(50).optional().default('Current Account'),
          upiId: z.string().trim().max(100).optional().default(''),
          qrCodeUrl: z.string().trim().max(1000).optional().or(z.literal('')).default(''),
        })
      )
      .max(10)
      .optional(),
    copyrightText: z.string().trim().max(250).optional(),
    isActive: z.boolean().optional().default(true),
  }),
};

export const websiteSettingsSchema = {
  body: z.object({
    quickSpecKeys: z.array(z.string().trim().min(1).max(80)).max(100)
      .refine((keys) => new Set(keys.map((key) => key.toLowerCase())).size === keys.length, { message: 'Quick Add specification names must be unique' }).optional(),
    websiteName: z.string().trim().min(1, 'Website name is required').max(150).optional(),
    metaTitle: z.string().trim().min(1, 'Meta title is required').max(200).optional(),
    metaDescription: z.string().trim().min(20, 'Meta description must be at least 20 characters').max(500).optional(),
    promoPopupIntervalMinutes: z.coerce.number().min(1).max(1440).optional(),
    promoPopupEnabled: z.boolean().optional(),
  }),
};

export const websiteAssetSchema = {
  params: z.object({
    field: z.enum(['favicon', 'logo', 'ogImage']),
  }),
};

export const getPageBySlugSchema = {
  params: z.object({
    slug: z
      .string({ required_error: 'Slug parameter is required' })
      .trim()
      .toLowerCase()
      .min(1)
      .max(100),
  }),
};

const billboardGraphicSchema = z.object({
  width: z.number().int().min(1).max(96), height: z.number().int().min(1).max(32),
  palette: z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).min(1).max(64),
  pixels: z.string().max(6144).regex(/^(?:[0-9a-fA-F]{2})+$/),
}).strict().refine(value => value.pixels.length === value.width * value.height * 2 &&
  value.pixels.match(/../g).every(pixel => parseInt(pixel, 16) === 255 || parseInt(pixel, 16) < value.palette.length),
  { message: 'Invalid billboard pixel dimensions or palette indices.' });

const topLineLottieSchema = z.object({
  enabled: z.boolean().default(false),
  animations: z.array(z.object({ id: z.string().regex(/^[a-f0-9]{64}$/), name: z.string().trim().max(120).default('') }).strict()).max(LOTTIE_MAX_ANIMATIONS).default([]),
  height: z.number().refine(value => LOTTIE_HEIGHTS.includes(value), 'Choose an available line height.').default(DEFAULT_LOTTIE.height),
  layout: z.enum(LOTTIE_LAYOUTS.map(layout => layout.value)).default(DEFAULT_LOTTIE.layout),
  speed: z.enum(TOP_LINE_SPEEDS).default(DEFAULT_LOTTIE.speed),
}).strict().refine(value => !value.enabled || value.animations.length > 0, { path: ['animations'], message: 'Upload an animation before showing the animation line.' });

export const topLineSchema = {
  body: z.object({
    motionPreset: z.enum(TOP_LINE_MOTION_PRESETS.map(preset => preset.value)).default('none'),
    graphic: billboardGraphicSchema.nullable().default(null),
    graphicLabel: z.string().trim().max(120).default(''),
    lottie: topLineLottieSchema.default({ ...DEFAULT_LOTTIE, animations: [] }),
    enabled: z.boolean(), text: z.string().trim().max(TOP_LINE_MAX_LENGTH),
    animation: z.enum(['static', 'scroll']),
    textColor: z.string().regex(/^$|^#[0-9a-fA-F]{6}$/, 'Choose a valid text color.').default(''),
    fontWeight: z.enum(TOP_LINE_FONT_WEIGHTS).default('regular'),
    fontStyle: z.enum(TOP_LINE_FONT_STYLES).default('normal'),
    fontFamily: z.enum(TOP_LINE_FONT_FAMILIES.map(font => font.value)).default('theme'),
    underline: z.boolean().default(false),
    fontSize: z.number().int().min(10).max(32).default(12),
    textIntensity: z.number().int().min(0).max(100).default(100),
    textSpeed: z.enum(TOP_LINE_SPEEDS).default('normal'),
    effect: z.enum(TOP_LINE_EFFECTS.map(preset => preset.value)).default(DEFAULT_TOP_LINE.effect),
    effectSpeed: z.enum(TOP_LINE_SPEEDS).default('normal'),
    effectDensity: z.enum(TOP_LINE_DENSITIES).default('medium'),
  }).strict().refine(value => !value.enabled || value.text.length > 0 || Boolean(value.graphic), { path: ['text'], message: 'Add text or pixel artwork before enabling the billboard.' }),
};
