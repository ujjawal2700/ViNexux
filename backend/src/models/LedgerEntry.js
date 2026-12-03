import '../audit/audit.js';
import mongoose from 'mongoose';
const allocation = new mongoose.Schema({ saleId: { type: mongoose.Schema.Types.ObjectId, ref: 'PosSale' }, number: String, amount: Number, paymentRequestId: String }, { _id: false });
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  requestId: { type: String, required: true }, requestFingerprint: { type: String, required: true },
  type: { type: String, enum: ['debit', 'credit', 'payment', 'refund', 'set-balance', 'clear', 'reversal'], required: true },
  amount: { type: Number, required: true, min: 0 },
  // delta is the account-only movement; effect includes payments allocated to bills.
  delta: { type: Number, required: true }, effect: { type: Number, required: true },
  previousBalance: Number, resultingBalance: Number,
  method: { type: String, enum: ['cash', 'upi', 'bank'] }, reference: { type: String, maxlength: 150, default: '' },
  reason: { type: String, required: true, maxlength: 1000 }, dueDate: String,
  allocationMode: { type: String, enum: ['auto', 'account', 'bill'] },
  billId: { type: mongoose.Schema.Types.ObjectId, ref: 'PosSale' },
  allocations: { type: [allocation], default: [] },
  reversalOf: { type: mongoose.Schema.Types.ObjectId, ref: 'LedgerEntry' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });
schema.index({ userId: 1, requestId: 1 }, { unique: true });
schema.index({ reversalOf: 1 }, { unique: true, partialFilterExpression: { reversalOf: { $type: 'objectId' } } });
schema.index({ userId: 1, createdAt: -1 });
export const LedgerEntry = mongoose.model('LedgerEntry', schema);
// Serializes ledger writes per account, including first writes and retries.
export const LedgerAccount = mongoose.model('LedgerAccount', new mongoose.Schema({ _id: mongoose.Schema.Types.ObjectId, revision: { type: Number, default: 0 } }));
