import mongoose from 'mongoose';
// _id is the SHA-256 of the sanitized JSON: repeat uploads share one record.
const schema = new mongoose.Schema({
  _id: { type: String, match: /^[a-f0-9]{64}$/ },
  data: { type: String, required: true },
}, { timestamps: true });
export const TopLineAnimation = mongoose.model('TopLineAnimation', schema);
