import mongoose from 'mongoose';
import { Enquiry } from '../models/Enquiry.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';

export const ENQUIRY_COOLDOWN_MS = 6 * 60 * 60 * 1000;

// The per-user write serializes simultaneous submissions, including enquiries
// submitted through different storefront entry points. Both the check and
// creation commit together; failed submissions never start a cooldown.
export async function createProductEnquiry(input) {
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const locked = await User.updateOne({ _id: input.userId }, { $inc: { enquirySubmissionVersion: 1 } }, { session, timestamps: false });
      if (!locked.matchedCount) throw new AppError('User account not found.', 404, 'NOT_FOUND');
      if (input.requestId) {
        const existing = await Enquiry.findOne({ userId: input.userId, requestId: input.requestId }).session(session);
        if (existing) { result = { enquiry: existing, created: false }; return; }
      }
      const now = Date.now();
      const recent = await Enquiry.findOne({ userId: input.userId, items: { $elemMatch: { productId: { $in: [...new Set(input.items.filter(item => !item.isReward).map(item => String(item.productId)))] }, isReward: { $ne: true } } }, createdAt: { $gt: new Date(now - ENQUIRY_COOLDOWN_MS) } })
        .sort({ createdAt: -1 }).select('_id enquiryNumber createdAt').session(session).lean();
      if (recent) {
        const retryAt = new Date(new Date(recent.createdAt).getTime() + ENQUIRY_COOLDOWN_MS);
        const error = new AppError('You have already sent an enquiry for a selected product within the last 6 hours. Please follow up on your existing enquiry, or try again after the 6-hour wait.', 429, 'DUPLICATE_ENQUIRY', [{ path: 'productId', message: 'An enquiry for a selected product was already submitted within the last 6 hours.', enquiryId: String(recent._id), enquiryNumber: recent.enquiryNumber, retryAt: retryAt.toISOString() }]);
        error.retryAfterSeconds = Math.max(1, Math.ceil((retryAt.getTime() - now) / 1000));
        throw error;
      }
      const [enquiry] = await Enquiry.create([input], { session });
      result = { enquiry, created: true };
    });
  } finally { await session.endSession(); }
  result.enquiry.$session?.(null);
  return result;
}
