import mongoose from 'mongoose';
import '../audit/audit.js';
const schema = new mongoose.Schema({
  quoteNumber: { type: String, required: true, unique: true },
  title: { type: String, required: true, trim: true, maxlength: 150 },
  source: { type: String, enum: ['admin'], default: 'admin' },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  requestId: { type: String, required: true },
  selection: { type: Object, required: true }, customer: { type: Object, required: true },
  pricing: { type: Object, required: true }, seller: { type: Object, required: true },
  terms: { type: String, required: true, maxlength: 3000 }, expiresAt: { type: Date, required: true },
  status: { type: String, enum: ['open', 'sent', 'closed'], default: 'open' },
  sentAt: { type: Date, default: null },
  sharedSnapshot: { type: Object, default: null, select: false },
  messages: { type: [{ from: { type: String, enum: ['admin'] }, text: String, at: Date }], default: [] },
  revisions: { type: [Object], default: [] },
}, { timestamps: true, optimisticConcurrency: true });
schema.index({ userId: 1, requestId: 1 }, { unique: true });
schema.index({ createdBy: 1, requestId: 1 }, { unique: true });
schema.index({ userId: 1, sentAt: -1 });
schema.index({ status: 1, createdAt: -1 });
export const AdminQuotation = mongoose.model('AdminQuotation', schema);
