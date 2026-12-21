import '../audit/audit.js';
import mongoose from 'mongoose';
const schema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, default: '', maxlength: 3000 },
  posterUrl: { type: String, required: true },
  isActive: { type: Boolean, default: false },
  startsAt: { type: Date, default: null }, endsAt: { type: Date, default: null },
  eligibility: { type: String, enum: ['all', 'products', 'brand', 'brand-products'], required: true },
  productIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
  brandId: { type: mongoose.Schema.Types.ObjectId, ref: 'Brand', default: null },
  categoryIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Category' }],
  qualificationType: { type: String, enum: ['quantity', 'value'], default: 'quantity' },
  minimumQuantity: { type: Number, default: 1, min: 1, max: 100000 },
  minimumValue: { type: Number, default: 0, min: 0, max: 1000000000 },
  rewardProductId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  rewardVariantId: { type: mongoose.Schema.Types.ObjectId, default: null },
  rewardQuantity: { type: Number, default: 1, min: 1, max: 1000 },
  repeatReward: { type: Boolean, default: false },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
schema.index({ isActive: 1, startsAt: 1, endsAt: 1 });
export const Offer = mongoose.model('Offer', schema);
