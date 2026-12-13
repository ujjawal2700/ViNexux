import mongoose from 'mongoose';
import { createHash } from 'node:crypto';
import { User } from '../models/User.js';
import { DealerProfile } from '../models/DealerProfile.js';
import { PosSale } from '../models/PosSale.js';
import { LedgerAccount, LedgerEntry } from '../models/LedgerEntry.js';
import { invoiceOwnerFilter } from './customerInvoice.service.js';
import { transact, syncPayment } from './pos.service.js';
import { AppError } from '../utils/AppError.js';
import { money, toPaise } from '../../../shared/posBilling.js';
import { ledgerAging, ledgerDay, ledgerTypeLabels } from '../../../shared/ledger.js';
const fail = (message, status = 409) => { throw new AppError(message, status, 'LEDGER_CONFLICT'); };
const effectiveDocument = { $or: [{ documentType: { $ne: 'delivery-note' } }, { invoiceId: null }] };
const amount = field => ({ $ifNull: [field, 0] });
const literalRegex = text => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
const userFields = 'fullName email phone role accountStatus isPhoneVerified posBillingProfile.name';
const selectedDocuments = 'invoiceDate customerId customer documentType invoiceId deliveryNoteIds invoiceNumber dueDate createdAt updatedAt total returnedAmount balanceDue refundDue paidAmount paymentStatus status payments refunds returns voidedAt +revisions';

export function ledgerListPipeline(query) {
  const match = { role: query.role === 'all' ? { $in: ['customer', 'dealer', 'installer'] } : query.role };
  const today = ledgerDay();
  const phone = { $ifNull: ['$phone', ''] };
  const tail = { $substrCP: [phone, { $max: [0, { $subtract: [{ $strLenCP: phone }, 10] }] }, 10] };
  const stages = [{ $match: match }, { $lookup: { from: 'dealerprofiles', localField: '_id', foreignField: 'userId', as: 'dealer' } },
    { $set: { name: { $cond: [{ $eq: ['$role', 'dealer'] }, { $let: {
      vars: { billing: { $trim: { input: { $ifNull: ['$posBillingProfile.name', ''] } } }, company: { $trim: { input: { $ifNull: [{ $arrayElemAt: ['$dealer.companyName', 0] }, ''] } } } },
      in: { $cond: [{ $ne: ['$$billing', ''] }, '$$billing', { $cond: [{ $ne: ['$$company', ''] }, '$$company', '$fullName'] }] },
    } }, '$fullName'] } } },
    ...(query.search ? [{ $match: { $or: ['name', 'fullName', 'email', 'phone'].map(key => ({ [key]: literalRegex(query.search) })) } }] : []),
    { $lookup: {
    from: 'possales', let: { id: '$_id', phone: tail, verified: '$isPhoneVerified' }, pipeline: [
      { $match: { $and: [effectiveDocument, { $expr: { $or: [
        { $eq: ['$customerId', '$$id'] },
        { $and: [{ $eq: [{ $ifNull: ['$customerId', null] }, null] }, { $eq: ['$$verified', true] }, { $regexMatch: { input: '$$phone', regex: /^[6-9]\d{9}$/ } }, { $in: ['$customer.phone', ['$$phone', { $concat: ['91', '$$phone'] }, { $concat: ['+91', '$$phone'] }]] }] },
      ] } }] } },
      { $group: { _id: null, documentDue: { $sum: amount('$balanceDue') }, refundDue: { $sum: amount('$refundDue') }, paid: { $sum: amount('$paidAmount') }, documentCount: { $sum: 1 },
        overdue: { $sum: { $cond: [{ $and: [{ $gt: ['$dueDate', ''] }, { $lt: ['$dueDate', today] }] }, amount('$balanceDue'), 0] } }, lastActivity: { $max: '$updatedAt' } } },
    ], as: 'docs',
  } }, { $lookup: { from: 'ledgerentries', let: { id: '$_id' }, pipeline: [
    { $match: { $expr: { $eq: ['$userId', '$$id'] }, reversalOf: { $exists: false } } },
    { $lookup: { from: 'ledgerentries', localField: '_id', foreignField: 'reversalOf', as: 'reversals' } },
    { $match: { 'reversals.0': { $exists: false } } },
    { $group: { _id: null, delta: { $sum: '$delta' }, credits: { $sum: { $cond: [{ $lt: ['$delta', 0] }, { $multiply: ['$delta', -1] }, 0] } },
      overdue: { $sum: { $cond: [{ $and: [{ $gt: ['$delta', 0] }, { $gt: ['$dueDate', ''] }, { $lt: ['$dueDate', today] }] }, '$delta', 0] } }, lastActivity: { $max: '$createdAt' } } },
  ], as: 'adjustments' } }, { $lookup: { from: 'ledgerentries', let: { id: '$_id' }, pipeline: [
    { $match: { $expr: { $eq: ['$userId', '$$id'] } } }, { $sort: { createdAt: -1 } }, { $limit: 1 }, { $project: { createdAt: 1 } },
  ], as: 'latestEntry' } }, { $set: { docs: { $arrayElemAt: ['$docs', 0] }, adjustments: { $arrayElemAt: ['$adjustments', 0] } } },
  { $project: { name: 1, email: 1, phone: 1, role: 1, accountStatus: 1,
    documentDue: amount('$docs.documentDue'), refundDue: amount('$docs.refundDue'), paid: amount('$docs.paid'), documentCount: amount('$docs.documentCount'), accountMovement: amount('$adjustments.delta'),
    balance: { $round: [{ $subtract: [{ $add: [amount('$docs.documentDue'), amount('$adjustments.delta')] }, amount('$docs.refundDue')] }, 2] },
    overdue: { $round: [{ $max: [0, { $subtract: [{ $add: [amount('$docs.overdue'), amount('$adjustments.overdue')] }, { $add: [amount('$docs.refundDue'), amount('$adjustments.credits')] }] }] }, 2] },
    lastActivity: { $max: ['$docs.lastActivity', { $arrayElemAt: ['$latestEntry.createdAt', 0] }] },
  } }];
  if (query.balance !== 'all') stages.push({ $match: query.balance === 'overdue' ? { overdue: { $gt: 0 } } : { balance: query.balance === 'outstanding' ? { $gt: 0 } : query.balance === 'credit' ? { $lt: 0 } : 0 } });
  return stages;
}
export async function listLedgerAccounts(query, exporting = false) {
  const pipeline = ledgerListPipeline(query), sort = { $sort: { [query.sortBy]: query.sortOrder === 'asc' ? 1 : -1, _id: 1 } };
  const group = { $group: { _id: null, count: { $sum: 1 }, outstanding: { $sum: { $max: ['$balance', 0] } }, credit: { $sum: { $max: [{ $multiply: ['$balance', -1] }, 0] } }, overdue: { $sum: '$overdue' } } };
  let rows, summary;
  if (exporting) {
    [summary = { count: 0 }] = await User.aggregate([...pipeline, group]).allowDiskUse(true);
    if (summary.count > 10000) fail('This export exceeds 10,000 accounts. Narrow the filters.', 422);
    rows = await User.aggregate([...pipeline, sort, { $limit: 10001 }]).allowDiskUse(true);
    if (rows.length > 10000) fail('This export exceeds 10,000 accounts. Narrow the filters.', 422);
  } else {
    const [result] = await User.aggregate([...pipeline, { $facet: { rows: [sort, { $skip: (query.page - 1) * query.limit }, { $limit: query.limit }], summary: [group] } }]).allowDiskUse(true);
    rows = result.rows; summary = result.summary[0] || { count: 0 };
  }
  delete summary._id;
  for (const key of ['outstanding', 'credit', 'overdue']) summary[key] = money(summary[key] || 0);
  return { accounts: rows, summary, total: summary.count, page: query.page, pages: Math.max(1, Math.ceil(summary.count / query.limit)) };
}
// Always apply the account ownership filter before search or pagination.
export async function listLedgerBills(userId, query) {
  const user = await User.findById(userId).select(userFields).lean();
  if (!user || !['customer', 'dealer', 'installer'].includes(user.role)) fail('Customer, dealer or installer account not found.', 404);
  const filters = [invoiceOwnerFilter(user)];
  const formattedDate = format => ({ $dateToString: { date: '$createdAt', format, timezone: 'Asia/Kolkata', onNull: '' } });
  if (query.date) filters.push({ $or: [
    { invoiceDate: query.date },
    { deliveryNoteDate: query.date },
    { $expr: { $eq: [formattedDate('%Y-%m-%d'), query.date] } },
  ] });
  for (const term of query.search.split(/\s+/).filter(Boolean)) {
    const regex = literalRegex(term);
    filters.push({ $or: [
      ...['invoiceNumber', 'deliveryNoteNumber', 'items.productName', 'items.sku', 'items.modelNumber', 'items.variantName', 'invoiceDate', 'deliveryNoteDate', 'dueDate'].map(field => ({ [field]: regex })),
      ...['%Y-%m-%d', '%d/%m/%Y', '%d-%m-%Y', '%d.%m.%Y', '%d %b %Y', '%d %B %Y'].map(format => ({ $expr: { $regexMatch: { input: formattedDate(format), regex } } })),
    ] });
  }
  const filter = { $and: filters };
  const [bills, total] = await Promise.all([
    PosSale.find(filter).select('invoiceDate invoiceNumber documentType invoiceId deliveryNoteDate createdAt dueDate total paidAmount balanceDue status items.productName items.sku items.modelNumber items.variantName')
      .sort({ createdAt: -1, _id: -1 }).skip((query.page - 1) * query.limit).limit(query.limit).lean(),
    PosSale.countDocuments(filter),
  ]);
  return { bills: bills.map(bill => ({ ...bill,
    products: [...new Set((bill.items || []).map(item => [item.productName, item.variantName, item.sku, item.modelNumber].filter(Boolean).join(' · ')))].join(', '),
    canReceivePayment: bill.status === 'completed' && bill.balanceDue > 0 && !(bill.documentType === 'delivery-note' && bill.invoiceId),
    items: undefined,
  })), total, page: query.page, pages: Math.max(1, Math.ceil(total / query.limit)) };
}

async function ledgerContext(userId, session = null) {
  const user = await User.findById(userId).select(userFields).session(session).lean();
  if (!user || !['customer', 'dealer', 'installer'].includes(user.role)) fail('Customer, dealer or installer account not found.', 404);
  const documents = await PosSale.find(invoiceOwnerFilter(user)).select(selectedDocuments).sort({ createdAt: 1, _id: 1 }).limit(10001).session(session);
  const entries = await LedgerEntry.find({ userId }).sort({ createdAt: 1, _id: 1 }).limit(10001).session(session).lean();
  if (documents.length > 10000 || entries.length > 10000) fail('This account exceeds the supported statement size. Contact support to archive its older financial records.', 422);
  const effective = documents.filter(doc => doc.documentType !== 'delivery-note' || !doc.invoiceId);
  const documentDue = money(effective.reduce((sum, doc) => sum + (doc.balanceDue || 0), 0));
  const refundDue = money(effective.reduce((sum, doc) => sum + (doc.refundDue || 0), 0));
  const accountMovement = money(entries.reduce((sum, entry) => sum + entry.delta, 0));
  return { user, documents, entries, effective, documentDue, refundDue, accountMovement, balance: money(documentDue - refundDue + accountMovement), ...ledgerAging(effective, entries) };
}

function statementEvents(context) {
  const events = [], docs = new Map(context.documents.map(doc => [String(doc._id), doc]));
  const add = (id, createdAt, description, effect, extra = {}) => events.push({ _id: id, createdAt: new Date(createdAt).toISOString(), description, debit: effect > 0 ? effect : 0, credit: effect < 0 ? -effect : 0, effect: money(effect), ...extra });
  for (const doc of context.documents) {
    const reference = { saleId: String(doc._id), documentType: doc.documentType, number: doc.invoiceNumber };
    const revisions = doc.revisions || [];
    const firstTotal = revisions.find(rev => rev.before?.total !== undefined)?.before.total ?? doc.total;
    add(`${doc._id}:bill`, doc.createdAt, `${doc.documentType === 'delivery-note' ? 'Delivery note' : 'Invoice'} ${doc.invoiceNumber}`, firstTotal, { ...reference, sortPriority: 0 });
    revisions.forEach((rev, index) => { const delta = money((rev.afterTotal ?? rev.before?.total ?? 0) - (rev.before?.total ?? rev.afterTotal ?? 0)); if (delta) add(`${doc._id}:edit:${index}`, rev.createdAt, 'Bill amount revised', delta, reference); });
    (doc.returns || []).forEach((entry, index) => add(`${doc._id}:return:${index}`, entry.createdAt, `Sale return · ${entry.reason || ''}`, -entry.amount, reference));
    if (doc.status === 'voided') add(`${doc._id}:void`, doc.voidedAt || doc.updatedAt, 'Bill voided', -money(doc.total - (doc.returnedAmount || 0)), reference);
    for (const [field, sign, label] of [['payments', -1, 'Payment received'], ['refunds', 1, 'Refund paid']]) {
      (doc[field] || []).forEach((entry, index) => {
        if (entry.kind === 'delivery-note-transfer' || String(entry.requestId || '').includes('ledger:')) return;
        add(`${doc._id}:${field}:${index}`, new Date(Math.max(new Date(entry.createdAt || doc.createdAt).getTime(), new Date(doc.createdAt).getTime())), label, money(sign * entry.amount), { ...reference, method: entry.method, reference: entry.reference });
      });
    }
    if (doc.documentType === 'delivery-note' && doc.invoiceId) {
      const invoice = docs.get(String(doc.invoiceId));
      if (invoice) add(`${doc._id}:transfer`, invoice.createdAt, `Transferred to ${invoice.invoiceNumber}`, -money(doc.total - (doc.returnedAmount || 0)), reference);
    }
  }
  const reversed = new Set(context.entries.filter(entry => entry.reversalOf).map(entry => String(entry.reversalOf)));
  for (const entry of context.entries) add(String(entry._id), entry.createdAt, ledgerTypeLabels[entry.type], entry.effect, { entryId: String(entry._id), type: entry.type, reason: entry.reason, reference: entry.reference, method: entry.method, dueDate: entry.dueDate, createdBy: entry.createdBy, allocations: entry.allocations, allocationMode: entry.allocationMode,
    ...(entry.billId && entry.allocations?.length ? { saleId: String(entry.billId), number: entry.allocations[0].number, documentType: docs.get(String(entry.billId))?.documentType } : {}), reversed: reversed.has(String(entry._id)), reversalOf: entry.reversalOf });
  events.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt) || (a.sortPriority ?? 1) - (b.sortPriority ?? 1) || a._id.localeCompare(b._id));
  let running = 0;
  return events.map(event => { running = money(running + event.effect); return { ...event, balance: running }; });
}
export async function getLedgerAccount(userId, query, exporting = false) {
  const context = await ledgerContext(userId);
  const dealer = context.user.role === 'dealer' ? await DealerProfile.findOne({ userId }).select('companyName').lean() : null;
  context.user.name = context.user.role === 'dealer'
    ? context.user.posBillingProfile?.name?.trim() || dealer?.companyName?.trim() || context.user.fullName
    : context.user.fullName;
  const allEvents = statementEvents(context);
  const from = query.from ? new Date(`${query.from}T00:00:00+05:30`) : null;
  const to = query.to ? new Date(new Date(`${query.to}T00:00:00+05:30`).getTime() + 86400000) : null;
  const openingBalance = money(allEvents.filter(event => from && new Date(event.createdAt) < from).reduce((sum, event) => sum + event.effect, 0));
  const filtered = allEvents.filter(event => (!from || new Date(event.createdAt) >= from) && (!to || new Date(event.createdAt) < to));
  if (exporting && filtered.length > 10000) fail('This statement exceeds 10,000 movements. Narrow its date range.', 422);
  const debit = money(filtered.reduce((sum, row) => sum + row.debit, 0)), credit = money(filtered.reduce((sum, row) => sum + row.credit, 0));
  // Running balances are calculated chronologically, before presentation order
  // and pagination. Newest-first must never recalculate those balances backwards.
  const ordered = query.sortOrder === 'asc' ? filtered : [...filtered].reverse();
  const pageEvents = exporting ? ordered : ordered.slice((query.page - 1) * query.limit, query.page * query.limit);
  const actorIds = [...new Set(pageEvents.map(event => event.createdBy && String(event.createdBy)).filter(Boolean))];
  const actors = actorIds.length ? await User.find({ _id: { $in: actorIds } }).select('fullName').lean() : [];
  const names = new Map(actors.map(actor => [String(actor._id), actor.fullName]));
  return { user: context.user, balance: context.balance, documentDue: context.documentDue, refundDue: context.refundDue, accountMovement: context.accountMovement,
    aging: context.aging, overdue: context.overdue, nextDueDate: context.nextDueDate,
    statement: { openingBalance, debit, credit, closingBalance: money(openingBalance + debit - credit) },
    events: pageEvents.map(event => ({ ...event, actor: event.createdBy ? names.get(String(event.createdBy)) || 'Former administrator' : '' })),
    total: filtered.length, page: query.page, pages: Math.max(1, Math.ceil(filtered.length / query.limit)),
    documents: context.effective.filter(doc => doc.balanceDue > 0 || doc.refundDue > 0).map(doc => ({ _id: doc._id, invoiceNumber: doc.invoiceNumber, documentType: doc.documentType, dueDate: doc.dueDate, total: doc.total, balanceDue: doc.balanceDue, refundDue: doc.refundDue, status: doc.status })),
  };
}

export async function createLedgerEntry(userId, input, adminId) {
  const fingerprint = createHash('sha256').update(JSON.stringify(input)).digest('hex');
  // This lock has no financial amount and makes simultaneous first writes safe.
  try { await LedgerAccount.updateOne({ _id: userId }, { $setOnInsert: { revision: 0 } }, { upsert: true }); } catch (error) { if (error.code !== 11000) throw error; }
  return transact(async session => {
    await LedgerAccount.updateOne({ _id: userId }, { $inc: { revision: 1 } }, { session });
    const replay = await LedgerEntry.findOne({ userId, requestId: input.requestId }).session(session).lean();
    if (replay) { if (replay.requestFingerprint !== fingerprint) fail('This request was already used for a different ledger action.'); return replay; }
    const context = await ledgerContext(userId, session);
    if (toPaise(context.balance) !== toPaise(input.expectedBalance)) fail('The balance changed while this form was open. Refresh and review the latest balance before saving.');
    // A verified legacy-phone match becomes an explicit account link before
    // posting money, so later contact edits cannot detach the account's bills.
    for (const document of context.documents) {
      if (!document.customerId) { document.customerId = context.user._id; await document.save({ session }); }
    }
    const id = new mongoose.Types.ObjectId(), now = new Date();
    let effect = 0, delta = 0, entryAmount = input.amount || 0, allocations = [], method = input.method;
    const isReceipt = input.type === 'payment' || input.type === 'clear' && input.clearMode === 'payment';
    if (input.type === 'reversal') {
      const original = context.entries.find(entry => String(entry._id) === input.reversalOf);
      if (!original || original.type === 'reversal') fail('Choose an original ledger entry to reverse.');
      if (context.entries.some(entry => String(entry.reversalOf || '') === input.reversalOf)) fail('This entry was already reversed.');
      const field = original.type === 'refund' ? 'refunds' : 'payments';
      for (const allocation of original.allocations) {
        const source = context.documents.find(doc => String(doc._id) === String(allocation.saleId));
        if (!source) fail('A linked bill was removed. Restore it before reversing this entry.');
        const targets = [source, ...(source.invoiceId ? context.documents.filter(doc => String(doc._id) === String(source.invoiceId)) : [])];
        for (const sale of targets) {
          const before = sale[field].length;
          sale[field] = sale[field].filter(row => row.requestId !== allocation.paymentRequestId && !String(row.requestId || '').endsWith(`:${allocation.paymentRequestId}`));
          if (before === sale[field].length) fail('A linked payment changed. Review the bill before reversing this entry.');
          syncPayment(sale);
          if (sale.paidAmount < 0) fail('This payment has already been refunded. Correct the refund before reversing the payment.');
          sale.markModified(field); await sale.save({ session });
        }
      }
      delta = money(-original.delta); effect = money(-original.effect); entryAmount = original.amount;
    } else if (isReceipt || input.type === 'refund') {
      const refund = input.type === 'refund';
      if (input.type === 'clear') { if (context.balance <= 0) fail('There is no positive outstanding balance to collect.'); entryAmount = context.balance; }
      if (refund && (context.balance >= 0 || toPaise(entryAmount) > toPaise(-context.balance))) fail('Refund cannot exceed the account credit balance.');
      const billAllocation = input.type === 'payment' && input.allocationMode === 'bill';
      const selectedBill = billAllocation ? context.effective.find(doc => String(doc._id) === input.billId) : null;
      if (billAllocation && !selectedBill) fail('Choose a bill belonging to this account. Converted delivery notes must be paid against their invoice.');
      if (billAllocation && (selectedBill.status !== 'completed' || !(selectedBill.balanceDue > 0))) fail('This bill is voided or already paid. Refresh the bills and choose an unpaid bill.');
      if (billAllocation && toPaise(entryAmount) > toPaise(selectedBill.balanceDue)) fail('Payment exceeds this bill’s remaining due. Enter a smaller amount.');
      if (!refund && !billAllocation && !input.allowAdvance && toPaise(entryAmount) > Math.max(0, toPaise(context.balance))) fail('Payment exceeds the outstanding balance. Enable advance credit to accept an overpayment.');
      let remaining = entryAmount;
      const field = refund ? 'refunds' : 'payments';
      const candidates = billAllocation ? [selectedBill] : input.type === 'payment' && input.allocationMode === 'account' ? [] : context.effective;
      const eligible = candidates.filter(doc => (refund ? doc.refundDue : doc.balanceDue) > 0 && (refund || doc.status === 'completed'));
      eligible.sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || new Date(a.createdAt) - new Date(b.createdAt));
      for (const sale of eligible) {
        if (!remaining) break;
        const applied = money(Math.min(remaining, refund ? sale.refundDue : sale.balanceDue));
        const paymentRequestId = `ledger:${id}:${sale._id}`;
        sale[field].push({ amount: applied, method, reference: input.reference, requestId: paymentRequestId, kind: refund ? 'ledger-refund' : 'ledger-payment', createdAt: now, createdBy: adminId });
        sale.customerId ||= context.user._id;
        sale.markModified(field); syncPayment(sale); await sale.save({ session });
        allocations.push({ saleId: sale._id, number: sale.invoiceNumber, amount: applied, paymentRequestId });
        remaining = money(remaining - applied);
      }
      delta = money((refund ? 1 : -1) * remaining); effect = money((refund ? 1 : -1) * entryAmount);
    } else {
      delta = input.type === 'set-balance' ? money(input.targetBalance - context.balance) : input.type === 'clear' ? money(-context.balance) : money(input.type === 'credit' ? -entryAmount : entryAmount);
      if (!delta) fail('This action would not change the account balance.');
      effect = delta; entryAmount = Math.abs(delta); method = undefined;
    }
    if (Math.abs(context.balance + effect) > 100000000) fail('The resulting account balance exceeds the supported limit.');
    const [entry] = await LedgerEntry.create([{ _id: id, userId, requestId: input.requestId, requestFingerprint: fingerprint, type: input.type, amount: entryAmount, effect, delta,
      previousBalance: context.balance, resultingBalance: money(context.balance + effect), method, reference: input.reference, reason: input.reason, dueDate: input.dueDate,
      ...(input.type === 'payment' ? { allocationMode: input.allocationMode || 'auto', ...(input.billId ? { billId: input.billId } : {}) } : {}),
      ...(input.type === 'reversal' ? { reversalOf: input.reversalOf } : {}), allocations, createdBy: adminId, createdAt: now }], { session });
    return entry;
  });
}

// Customer access exposes an own-account summary only, never ledger entries.
export async function getOwnBalanceSummary(userId) {
  const [account] = await User.aggregate([
    { $match: { _id: new mongoose.Types.ObjectId(String(userId)) } },
    ...ledgerListPipeline({ role: 'all', balance: 'all' }),
  ]);
  if (!account) fail('Customer, dealer or installer account not found.', 404);
  return { closingBalance: account.balance, outstanding: money(Math.max(0, account.balance)),
    creditBalance: money(Math.max(0, -account.balance)), overdue: account.overdue };
}
