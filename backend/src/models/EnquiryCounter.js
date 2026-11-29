import mongoose from 'mongoose';
const schema = new mongoose.Schema({ _id: String, sequence: { type: Number, default: 0 } });
export const EnquiryCounter = mongoose.model('EnquiryCounter', schema);
