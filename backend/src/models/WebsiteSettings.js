import '../audit/audit.js';
import { DEFAULT_LOTTIE, LOTTIE_HEIGHTS, LOTTIE_LAYOUTS } from '../../../shared/topLineAnimation.js';
import { TOP_LINE_MOTION_PRESETS, DEFAULT_TOP_LINE, TOP_LINE_MAX_LENGTH, TOP_LINE_EFFECTS, TOP_LINE_SPEEDS, TOP_LINE_DENSITIES, TOP_LINE_FONT_WEIGHTS, TOP_LINE_FONT_STYLES, TOP_LINE_FONT_FAMILIES } from '../../../shared/topLine.js';
import mongoose from 'mongoose';
import { DEFAULT_QUICK_SPEC_KEYS } from '../../../shared/productSpecifications.js';

const imageAssetSchema = new mongoose.Schema(
  {
    url: { type: String, trim: true, default: '' },
    publicId: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const websiteSettingsSchema = new mongoose.Schema(
  {
    singletonKey: { type: String, default: 'primary', unique: true, immutable: true },
    quickSpecKeys: { type: [{ type: String, trim: true, maxlength: 80 }], default: () => [...DEFAULT_QUICK_SPEC_KEYS] },
    topLine: { type: new mongoose.Schema({
      enabled: { type: Boolean, default: false },
      motionPreset: { type: String, enum: TOP_LINE_MOTION_PRESETS.map(preset => preset.value), default: 'none' },
      lottie: { type: new mongoose.Schema({
        enabled: { type: Boolean, default: false },
        animations: { type: [new mongoose.Schema({ id: { type: String, match: /^[a-f0-9]{64}$/, required: true }, name: { type: String, trim: true, maxlength: 120, default: '' } }, { _id: false, id: false })], default: () => [] },
        height: { type: Number, enum: LOTTIE_HEIGHTS, default: DEFAULT_LOTTIE.height },
        layout: { type: String, enum: LOTTIE_LAYOUTS.map(layout => layout.value), default: DEFAULT_LOTTIE.layout },
        speed: { type: String, enum: TOP_LINE_SPEEDS, default: DEFAULT_LOTTIE.speed },
      }, { _id: false }), default: () => ({ ...DEFAULT_LOTTIE, animations: [] }) },
      graphicLabel: { type: String, trim: true, maxlength: 120, default: '' },
      graphic: { type: new mongoose.Schema({
        width: { type: Number, min: 1, max: 96, required: true },
        height: { type: Number, min: 1, max: 32, required: true },
        palette: { type: [String], required: true },
        pixels: { type: String, maxlength: 6144, required: true },
      }, { _id: false }), default: null },
      text: { type: String, trim: true, maxlength: TOP_LINE_MAX_LENGTH, default: '' },
      animation: { type: String, enum: ['static', 'scroll'], default: 'static' },
      textColor: { type: String, match: /^$|^#[0-9a-fA-F]{6}$/, default: '' },
      fontWeight: { type: String, enum: TOP_LINE_FONT_WEIGHTS, default: 'regular' },
      fontStyle: { type: String, enum: TOP_LINE_FONT_STYLES, default: 'normal' },
      fontFamily: { type: String, enum: TOP_LINE_FONT_FAMILIES.map(font => font.value), default: 'theme' },
      underline: { type: Boolean, default: false },
      fontSize: { type: Number, min: 10, max: 32, validate: Number.isInteger, default: 12 },
      textIntensity: { type: Number, min: 0, max: 100, validate: Number.isInteger, default: 100 },
      textSpeed: { type: String, enum: TOP_LINE_SPEEDS, default: 'normal' },
      effect: { type: String, enum: TOP_LINE_EFFECTS.map(preset => preset.value), default: DEFAULT_TOP_LINE.effect },
      effectSpeed: { type: String, enum: TOP_LINE_SPEEDS, default: 'normal' },
      effectDensity: { type: String, enum: TOP_LINE_DENSITIES, default: 'medium' },
    }, { _id: false }), default: () => ({ ...DEFAULT_TOP_LINE }) },
    maintenanceEnabled: { type: Boolean, default: false },
    maintenanceMessage: { type: String, trim: true, maxlength: 1000, default: 'Our website is under maintenance. Please check back soon.' },
    activeThemeId: { type: String, default: null },
    activeThemeSince: { type: Date, default: null },
    websiteName: { type: String, trim: true, required: true, default: 'VI Nexus', maxlength: 150 },
    metaTitle: {
      type: String,
      trim: true,
      required: true,
      default: 'VI Nexus | IT, Laptop, CCTV & Networking Products',
      maxlength: 200,
    },
    metaDescription: {
      type: String,
      trim: true,
      required: true,
      default: 'Browse laptops, computers, CCTV, networking and IT products on VI Nexus. Explore product details and send an enquiry to our team.',
      maxlength: 500,
    },
    favicon: { type: imageAssetSchema, default: () => ({ url: '/favicon.jpeg', publicId: '' }) },
    logo: { type: imageAssetSchema, default: () => ({ url: '/logo.png', publicId: '' }) },
    ogImage: { type: imageAssetSchema, default: () => ({ url: '/social-preview.png', publicId: '' }) },
    promoPopupIntervalMinutes: { type: Number, default: 15, min: 1, max: 1440 },
    promoPopupEnabled: { type: Boolean, default: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export const WebsiteSettings = mongoose.model('WebsiteSettings', websiteSettingsSchema);
export default WebsiteSettings;
