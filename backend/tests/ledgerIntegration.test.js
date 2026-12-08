import test, { before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { randomUUID, randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import ExcelJS from 'exceljs';
import { config } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { DealerProfile } from '../src/models/DealerProfile.js';
import { PosSale } from '../src/models/PosSale.js';
import { LedgerAccount, LedgerEntry } from '../src/models/LedgerEntry.js';
import { getOwnBalanceSummary, createLedgerEntry, getLedgerAccount, listLedgerAccounts, listLedgerBills } from '../src/services/ledger.service.js';
import { exportLedgerAccounts, exportLedgerStatement } from '../src/services/ledgerExport.service.js';
import { ledgerMutation, ledgerStatementQuery, ledgerListQuery, ledgerBillsQuery } from '../src/validators/ledger.validator.js';
import { syncPayment } from '../src/services/pos.service.js';
import { deleteAccount } from '../src/services/adminAccount.service.js';
import { posInvoiceFixture } from '../../tests/helpers/posFixture.js';
const id = () => new mongoose.Types.ObjectId();
let user, admin;
const statement = input => ledgerStatementQuery.parse(input || {});
const listing = input => ledgerListQuery.parse(input || {});
const current = async (account = user._id, period = {}) => getLedgerAccount(account, statement(period));
const action = async (type, values = {}, account = user._id) => {
  const data = await current(account);
  return createLedgerEntry(String(account), ledgerMutation.parse({ requestId: randomUUID(), type, expectedBalance: data.balance, reason: 'Integration verification', ...values }), admin._id);
};
const bill = async (total, options = {}) => {
  const fixture = posInvoiceFixture(), createdAt = new Date('2026-10-01T06:00:00Z');
  const row = { ...fixture, _id: id(), requestId: randomUUID(), shareToken: randomBytes(32).toString('hex'), invoiceNumber: `LEDGER-${randomUUID()}`, documentType: 'invoice', customerId: user._id,
    total, returnedAmount: 0, totalQuantity: 1, paidAmount: 0, balanceDue: total, refundDue: 0, paymentStatus: 'unpaid', payments: [], refunds: [], items: fixture.items.map(item => ({ ...item, lineTotal: total, quantity: 1 })), createdAt, dueDate: '2026-10-10', ...options };
  return PosSale.create(row);
};
before(async () => {
  await mongoose.connect(config.mongodbUri, { autoIndex: false });
  await LedgerEntry.createIndexes();
});
beforeEach(async () => {
  await LedgerEntry.deleteMany({}); await PosSale.deleteMany({}); await LedgerAccount.deleteMany({}); await User.deleteMany({});
  admin = await User.create({ fullName: 'Ledger Admin', email: 'ledger-admin@example.test', role: 'admin', accountStatus: 'active' });
  user = await User.create({ fullName: 'Ledger Customer', email: 'ledger@example.test', phone: '9876543210', role: 'customer', accountStatus: 'active', isPhoneVerified: true });
});
after(async () => { await mongoose.disconnect(); });
test('dealer ledger uses the billing firm, supports firm search and sorting, and falls back to company or contact name', async () => {
  const dealer = await User.create({ fullName: 'Asha Contact', email: 'firm@example.test', role: 'dealer', accountStatus: 'active', posBillingProfile: { name: 'Zenith Billing Firm' } });
  await DealerProfile.create({ userId: dealer._id, companyName: 'Registered Company' });
  const find = search => listLedgerAccounts(listing({ search, sortBy: 'name', sortOrder: 'asc' }));
  assert.equal((await find('Zenith')).accounts[0].name, 'Zenith Billing Firm');
  assert.equal((await current(dealer._id)).user.name, 'Zenith Billing Firm');
  assert.equal((await find('Asha')).accounts[0].name, 'Zenith Billing Firm');
  assert.equal((await current()).user.name, user.fullName, 'B2C keeps the customer name');
  await User.updateOne({ _id: dealer._id }, { $unset: { 'posBillingProfile.name': '' } });
  assert.equal((await find('Registered')).accounts[0].name, 'Registered Company');
  assert.equal((await current(dealer._id)).user.name, 'Registered Company');
  await DealerProfile.deleteOne({ userId: dealer._id });
  assert.equal((await find('Asha')).accounts[0].name, 'Asha Contact');
  assert.equal((await current(dealer._id)).user.name, 'Asha Contact');
});
test('live bill dues, customer/dealer filters, account credits, overdue ageing and list totals agree', async () => {
  await bill(150); await bill(50, { dueDate: '2099-01-01' });
  await action('debit', { amount: 25, dueDate: '2026-10-10' }); await action('credit', { amount: 40 });
  const data = await current(); assert.equal(data.balance, 185); assert.equal(data.overdue, 135); assert.equal(data.aging.current, 50); assert.equal(data.statement.closingBalance, data.balance);
  const list = await listLedgerAccounts(listing({ balance: 'overdue', role: 'customer' })); assert.equal(list.total, 1); assert.equal(list.accounts[0].overdue, data.overdue); assert.equal(list.summary.outstanding, 185);
  assert.equal((await listLedgerAccounts(listing({ role: 'dealer' }))).total, 0);
  assert.equal((await listLedgerAccounts(listing({ search: '[literal]' }))).total, 0);
  assert.equal((await listLedgerAccounts(listing({ search: '9876543210' }))).total, 1);
});
test('receipt allocates oldest bills, preserves invoice cash totals, and a reversal restores dues', async () => {
  const first = await bill(100), second = await bill(70, { dueDate: '2026-11-10' });
  const receipt = await action('payment', { amount: 130, method: 'upi', reference: 'UTR-001' });
  assert.equal(receipt.allocations.length, 2); assert.equal(receipt.delta, 0);
  assert.equal((await PosSale.findById(first._id)).balanceDue, 0); assert.equal((await PosSale.findById(second._id)).balanceDue, 40);
  let data = await current(); assert.equal(data.balance, 40); assert.equal(data.statement.closingBalance, 40); assert.equal(data.events.filter(row => row.type === 'payment').length, 1);
  await action('reversal', { reversalOf: String(receipt._id) });
  data = await current(); assert.equal(data.balance, 170); assert.equal(data.statement.closingBalance, 170); assert.ok(data.events.find(row => row.entryId === String(receipt._id)).reversed);
  await assert.rejects(action('reversal', { reversalOf: String(receipt._id) }), /already reversed/);
});
test('opening due, target balance, clearing via adjustment and clearing via receipt remain traceable', async () => {
  const opening = await action('debit', { amount: 300, dueDate: '2026-10-10', reason: 'Opening balance migrated from register' });
  await action('set-balance', { targetBalance: 250 }); assert.equal((await current()).balance, 250);
  await action('clear', { clearMode: 'adjustment' }); assert.equal((await current()).balance, 0);
  await action('debit', { amount: 80 }); await action('clear', { clearMode: 'payment', method: 'cash' });
  const data = await current(); assert.equal(data.balance, 0); assert.equal(data.statement.closingBalance, 0); assert.ok(data.events.find(row => row.entryId === String(opening._id)).reason.includes('Opening'));
  assert.equal(await LedgerEntry.countDocuments({ userId: user._id }), 5);
});
test('advance payments, credit refunds and their reversals preserve signed balances', async () => {
  await assert.rejects(action('payment', { amount: 50, method: 'cash' }), /exceeds/);
  const receipt = await action('payment', { amount: 50, method: 'cash', allowAdvance: true }); assert.equal(receipt.delta, -50);
  const refund = await action('refund', { amount: 20, method: 'bank' }); assert.equal((await current()).balance, -30);
  await action('reversal', { reversalOf: String(refund._id) }); assert.equal((await current()).balance, -50);
  await assert.rejects(action('refund', { amount: 51, method: 'cash' }), /cannot exceed/);
  assert.equal((await current()).statement.closingBalance, -50);
});
test('bill refunds update POS and cannot be followed by reversing already refunded receipts', async () => {
  const sale = await bill(100);
  const received = await action('payment', { amount: 100, method: 'cash' });
  const returned = await PosSale.findById(sale._id); returned.returnedAmount = 50; returned.returns.push({ requestId: randomUUID(), amount: 50, reason: 'Part returned', items: [], createdAt: new Date() }); syncPayment(returned); await returned.save();
  assert.equal((await current()).balance, -50);
  const refunded = await action('refund', { amount: 30, method: 'bank' }); assert.equal(refunded.allocations.length, 1);
  assert.equal((await current()).balance, -20);
  await assert.rejects(action('reversal', { reversalOf: String(received._id) }), /already been refunded/);
  assert.equal((await current()).balance, -20); assert.equal((await current()).statement.closingBalance, -20);
});
test('stale balance writes and changed idempotency payloads are rejected; concurrent retries record once', async () => {
  const body = ledgerMutation.parse({ type: 'debit', amount: 25, expectedBalance: 0, requestId: randomUUID(), reason: 'Concurrent opening' });
  const [a, b] = await Promise.all([createLedgerEntry(String(user._id), body, admin._id), createLedgerEntry(String(user._id), body, admin._id)]);
  assert.equal(String(a._id), String(b._id)); assert.equal(await LedgerEntry.countDocuments(), 1);
  await assert.rejects(createLedgerEntry(String(user._id), { ...body, amount: 26 }, admin._id), /different ledger action/);
  const results = await Promise.allSettled([1, 2].map(() => createLedgerEntry(String(user._id), { ...body, requestId: randomUUID(), expectedBalance: 25 }, admin._id)));
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1); assert.equal((await current()).balance, 50);
});
test('verified legacy phone ownership never overrides another account and payments bind the legacy bill', async () => {
  const other = await User.create({ fullName: 'Other buyer', email: 'other@example.test', role: 'dealer', accountStatus: 'active' });
  await bill(100, { customerId: other._id });
  const legacy = await bill(40, { customerId: null });
  assert.equal((await current()).balance, 40); assert.equal((await listLedgerAccounts(listing({ search: 'Ledger Customer' }))).accounts[0].balance, 40);
  await action('credit', { amount: 5 }); assert.equal(String((await PosSale.findById(legacy._id)).customerId), String(user._id));
  await action('payment', { amount: 20, method: 'cash' });
  assert.equal((await current(other._id)).balance, 100);
});
test('converted delivery notes count once and ledger receipt reversal follows transferred invoice payments', async () => {
  const note = await bill(100, { documentType: 'delivery-note' });
  const receipt = await action('payment', { amount: 40, method: 'upi' });
  const paidNote = await PosSale.findById(note._id);
  const convertedAt = new Date();
  const invoice = await bill(100, { payments: paidNote.payments.map(payment => ({ ...payment.toObject(), requestId: `${note._id}:${payment.requestId}`, kind: 'delivery-note-transfer' })), paidAmount: 40, balanceDue: 60, paymentStatus: 'partial', deliveryNoteIds: [note._id], createdAt: convertedAt });
  paidNote.invoiceId = invoice._id; await paidNote.save();
  let data = await current(); assert.equal(data.documentDue, 60); assert.equal(data.statement.closingBalance, 60);
  await action('reversal', { reversalOf: String(receipt._id) });
  data = await current(); assert.equal(data.balance, 100); assert.equal(data.statement.closingBalance, 100); assert.equal((await PosSale.findById(invoice._id)).payments.length, 0);
});
test('statement date filters carry forward opening balance and exports include all matching movements', async () => {
  await bill(100);
  await action('debit', { amount: 50 });
  const data = await current(user._id, { from: new Date(Date.now() + 19800000).toISOString().slice(0, 10), limit: 1 });
  assert.equal(data.statement.openingBalance, 100); assert.equal(data.statement.closingBalance, 150); assert.equal(data.events.length, 1);
  const full = await getLedgerAccount(String(user._id), statement({ limit: 1 }), true); assert.ok(full.events.length > 1);
  const buffer = await exportLedgerStatement(full, { format: 'xlsx' }), workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(buffer);
  assert.equal(workbook.getWorksheet('Details').rowCount, full.events.length + 1);
  const pdf = await exportLedgerStatement(full, { format: 'pdf' }); assert.equal(pdf.subarray(0, 4).toString(), '%PDF'); await writeFile('/tmp/vinexus-ledger-statement.pdf', pdf);
  const list = await listLedgerAccounts(listing(), true); const registerPdf = await exportLedgerAccounts(list, { format: 'pdf' }); await writeFile('/tmp/vinexus-ledger-register.pdf', registerPdf);
});
test('financial accounts retain history instead of being hard-deleted; validation rejects unsafe inputs', async () => {
  await action('debit', { amount: 10 });
  await assert.rejects(deleteAccount({ id: String(user._id), role: 'customer' }), /Block the account/);
  for (const input of [{ type: 'payment', amount: 1 }, { type: 'debit', amount: -1 }, { type: 'debit', amount: 0.001 }, { type: 'set-balance' }, { type: 'clear' }, { type: 'refund', amount: 1, method: 'cash', dueDate: '2026-02-30' }]) assert.equal(ledgerMutation.safeParse({ expectedBalance: 0, requestId: randomUUID(), reason: 'Validation', ...input }).success, false);
});

test('reversals restore the original due-date ageing rather than creating an undated replacement debt', async () => {
  await action('debit', { amount: 100, dueDate: '2020-01-01' });
  const credit = await action('credit', { amount: 100 });
  assert.equal((await current()).overdue, 0);
  await action('reversal', { reversalOf: String(credit._id) });
  const data = await current(); assert.equal(data.overdue, 100); assert.equal(data.aging.over90, 100);
  const list = await listLedgerAccounts(listing({ balance: 'overdue' })); assert.equal(list.accounts[0].overdue, 100); assert.equal(list.accounts[0].balance, 100);
});

test('latest saved movements appear on page one while balances remain chronological and invoice precedes its initial payment', async () => {
  const createdAt = new Date('2026-10-01T06:00:00.010Z');
  await bill(100, { createdAt, payments: [{ method: 'cash', amount: 50, requestId: randomUUID(), createdAt: new Date(createdAt.getTime() - 5) }], paidAmount: 50, balanceDue: 50, paymentStatus: 'partial' });
  const due = await action('debit', { amount: 10 });
  const credit = await action('credit', { amount: 5 });
  const latest = await current(user._id, { limit: 1 });
  assert.equal(latest.events[0].entryId, String(credit._id)); assert.equal(latest.events[0].balance, 55);
  const second = await current(user._id, { page: 2, limit: 1 });
  assert.equal(second.events[0].entryId, String(due._id)); assert.equal(second.events[0].balance, 60);
  const chronological = await current(user._id, { sortOrder: 'asc' });
  assert.match(chronological.events[0].description, /^Invoice /); assert.equal(chronological.events[0].balance, 100);
  assert.equal(chronological.events[1].description, 'Payment received'); assert.equal(chronological.events[1].balance, 50);
  assert.equal(chronological.events.at(-1).balance, chronological.balance);
  assert.equal(latest.statement.closingBalance, chronological.statement.closingBalance);
});

test('bill-specific receipt pays only the selected bill and records its number in history and exports', async () => {
  const older = await bill(100), chosen = await bill(80, { dueDate: '2026-11-10', invoiceNumber: 'CHOSEN-080' });
  const received = await action('payment', { amount: 50, method: 'upi', allocationMode: 'bill', billId: String(chosen._id) });
  assert.equal(received.allocations.length, 1); assert.equal(String(received.allocations[0].saleId), String(chosen._id));
  assert.equal((await PosSale.findById(older._id)).paidAmount, 0);
  assert.equal((await PosSale.findById(chosen._id)).balanceDue, 30);
  const data = await current(); const event = data.events.find(row => row.entryId === String(received._id));
  assert.equal(event.number, 'CHOSEN-080'); assert.equal(event.saleId, String(chosen._id)); assert.equal(event.allocationMode, 'bill');
  assert.equal(data.balance, 130); assert.equal(data.statement.closingBalance, data.balance);
  const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(await exportLedgerStatement(data, { format: 'xlsx' }));
  const sheet = workbook.getWorksheet('Details');
  const receiptRow = sheet.getRows(2, data.events.length).find(row => row.getCell(2).value === 'Payment received');
  assert.equal(receiptRow.getCell(3).value, 'CHOSEN-080');
  await action('reversal', { reversalOf: String(received._id) });
  assert.equal((await PosSale.findById(chosen._id)).balanceDue, 80); assert.equal((await current()).balance, 180);
});

test('an optional account-only receipt leaves every bill unpaid and can be reversed', async () => {
  const first = await bill(100), second = await bill(70);
  const received = await action('payment', { amount: 50, method: 'cash', allocationMode: 'account' });
  assert.equal(received.delta, -50); assert.equal(received.allocations.length, 0);
  assert.equal((await PosSale.findById(first._id)).balanceDue, 100);
  assert.equal((await PosSale.findById(second._id)).balanceDue, 70);
  const data = await current(); assert.equal(data.balance, 120); assert.equal(data.statement.closingBalance, 120);
  assert.equal(data.events.find(row => row.entryId === String(received._id)).allocationMode, 'account');
  await action('reversal', { reversalOf: String(received._id) }); assert.equal((await current()).balance, 170);
});

test('bill selection rejects other accounts, paid bills, voids and converted delivery notes atomically', async () => {
  const other = await User.create({ fullName: 'Other bill owner', email: 'other-bill@example.test', role: 'customer' });
  const foreign = await bill(90, { customerId: other._id });
  const paid = await bill(20, { balanceDue: 0, paidAmount: 20, paymentStatus: 'paid', payments: [{ amount: 20, method: 'cash', requestId: randomUUID() }] });
  const voided = await bill(10, { status: 'voided', balanceDue: 0 });
  const converted = await bill(30, { documentType: 'delivery-note', invoiceId: new mongoose.Types.ObjectId() });
  for (const selected of [foreign, paid, voided, converted]) {
    await assert.rejects(action('payment', { amount: 5, method: 'cash', allocationMode: 'bill', billId: String(selected._id) }), /belonging|already paid|voided|Converted/);
  }
  assert.equal(await LedgerEntry.countDocuments(), 0);
  assert.equal((await PosSale.findById(foreign._id)).paidAmount, 0);
});

test('bill overpayment never spills to another bill, while existing account credits remain separate', async () => {
  const chosen = await bill(80), other = await bill(100);
  await assert.rejects(action('payment', { amount: 81, method: 'cash', allocationMode: 'bill', billId: String(chosen._id), allowAdvance: true }), /exceeds this bill/);
  await action('credit', { amount: 170 });
  await action('payment', { amount: 80, method: 'bank', allocationMode: 'bill', billId: String(chosen._id) });
  assert.equal((await PosSale.findById(chosen._id)).balanceDue, 0);
  assert.equal((await PosSale.findById(other._id)).balanceDue, 100);
  const data = await current(); assert.equal(data.balance, -70); assert.equal(data.statement.closingBalance, -70);
});

test('bill search is scoped to one account and supports number, products, SKU, IST dates and paging', async () => {
  const other = await User.create({ fullName: 'Foreign Customer', email: 'foreign-search@example.test', role: 'dealer' });
  const needle = await bill(80, { invoiceNumber: 'SEARCH-DEC-002', createdAt: new Date('2026-12-01T18:45:00Z'), items: posInvoiceFixture().items.map(item => ({ ...item, productName: 'Special Camera', sku: 'CAM-NEEDLE' })) });
  await bill(90, { customerId: other._id, invoiceNumber: 'FOREIGN-DEC-002' });
  const legacy = await bill(30, { customerId: null, invoiceNumber: 'LEGACY-OWNED' });
  const search = query => listLedgerBills(String(user._id), ledgerBillsQuery.parse(query));
  const all = await search({ limit: 1 }); assert.equal(all.total, 2); assert.equal(all.pages, 2); assert.equal(all.bills.length, 1);
  const second = await search({ limit: 1, page: 2 }); assert.equal(second.bills.length, 1); assert.notEqual(String(second.bills[0]._id), String(all.bills[0]._id));
  for (const text of ['SEARCH-DEC', 'Special Camera', 'CAM-NEEDLE', '02/12/2026', '2026-12-02', '2 Dec 2026']) {
    const matches = await search({ search: text }); assert.equal(matches.total, 1, text); assert.equal(String(matches.bills[0]._id), String(needle._id));
  }
  assert.equal((await search({ date: '2026-12-02' })).total, 1);
  assert.equal((await search({ search: 'FOREIGN' })).total, 0);
  assert.equal((await search({ search: '[literal]' })).total, 0);
  assert.equal(String((await search({ search: 'LEGACY' })).bills[0]._id), String(legacy._id));
  const paid = await bill(20, { balanceDue: 0, paidAmount: 20, invoiceNumber: 'PAID-REFERENCE' });
  const reference = await search({ search: 'PAID-REFERENCE' }); assert.equal(String(reference.bills[0]._id), String(paid._id)); assert.equal(reference.bills[0].canReceivePayment, false);
});

test('bill receipts remain idempotent and concurrent writes cannot overpay a selected bill', async () => {
  const chosen = await bill(100); await bill(50);
  const body = ledgerMutation.parse({ requestId: randomUUID(), type: 'payment', amount: 75, method: 'cash', allocationMode: 'bill', billId: String(chosen._id), expectedBalance: 150, reason: 'Concurrent chosen bill' });
  const outcomes = await Promise.allSettled([body, { ...body, requestId: randomUUID() }].map(input => createLedgerEntry(String(user._id), input, admin._id)));
  assert.equal(outcomes.filter(result => result.status === 'fulfilled').length, 1);
  const receipt = outcomes.find(result => result.status === 'fulfilled').value;
  assert.equal((await PosSale.findById(chosen._id)).balanceDue, 25);
  const original = receipt.requestId === body.requestId ? body : { ...body, requestId: receipt.requestId };
  assert.equal(String((await createLedgerEntry(String(user._id), original, admin._id))._id), String(receipt._id));
  await assert.rejects(createLedgerEntry(String(user._id), { ...original, allocationMode: 'account', billId: undefined }, admin._id), /different ledger action/);
});

test('customer and dealer balance summaries reconcile with ledger and never include another account or history', async () => {
  await bill(100);
  const other = await User.create({ fullName: 'Other Dealer', email: 'other-balance@example.test', role: 'dealer', accountStatus: 'active' });
  await bill(9999, { customerId: other._id });
  await action('credit', { amount: 25 });
  assert.deepEqual(await getOwnBalanceSummary(user._id), { closingBalance: 75, outstanding: 75, creditBalance: 0, overdue: 75 });
  assert.equal((await getOwnBalanceSummary(other._id)).closingBalance, 9999);
  await action('set-balance', { targetBalance: -30 });
  assert.deepEqual(await getOwnBalanceSummary(user._id), { closingBalance: -30, outstanding: 0, creditBalance: 30, overdue: 0 });
  assert.equal((await getOwnBalanceSummary(other._id)).closingBalance, 9999);
});
