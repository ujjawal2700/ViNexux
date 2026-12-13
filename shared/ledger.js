import { money } from './posBilling.js';
export const ledgerAccountLabel = role => ({ customer: 'B2C · Customer', dealer: 'B2B · Dealer', installer: 'B2C · Installer' }[role] || 'Account');
export const ledgerTypeLabels = { debit: 'Debit / opening due', credit: 'Credit adjustment', payment: 'Payment received', refund: 'Refund paid', 'set-balance': 'Balance corrected', clear: 'Outstanding cleared', reversal: 'Entry reversed' };
export const ledgerMoney = value => Number(value || 0).toLocaleString('en-IN', { style: 'currency', currency: 'INR' });
export const ledgerDay = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
export function ledgerAging(documents, entries, now = new Date()) {
  const today = new Date(`${new Date(now.getTime() + 19800000).toISOString().slice(0, 10)}T00:00:00+05:30`);
  const buckets = { current: 0, days1to30: 0, days31to60: 0, days61to90: 0, over90: 0 };
  const debts = [];
  let credits = 0;
  for (const doc of documents) {
    credits += Number(doc.refundDue || 0);
    if (doc.balanceDue > 0) debts.push({ amount: doc.balanceDue, dueDate: doc.dueDate || '', createdAt: doc.createdAt });
  }
  const reversed = new Set(entries.filter(entry => entry.reversalOf).map(entry => String(entry.reversalOf)));
  for (const entry of entries.filter(entry => !entry.reversalOf && !reversed.has(String(entry._id)))) {
    if (entry.delta > 0) debts.push({ amount: entry.delta, dueDate: entry.dueDate || '', createdAt: entry.createdAt });
    else credits -= entry.delta;
  }
  // Account credits offset the oldest dated dues first.
  debts.sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || new Date(a.createdAt) - new Date(b.createdAt));
  let overdue = 0, nextDueDate = '';
  for (const debt of debts) {
    const applied = Math.min(credits, debt.amount); credits = money(credits - applied);
    const remaining = money(debt.amount - applied); if (!remaining) continue;
    const days = debt.dueDate ? Math.floor((today - new Date(`${debt.dueDate}T00:00:00+05:30`)) / 86400000) : 0;
    if (days > 0) overdue += remaining;
    const key = days <= 0 ? 'current' : days <= 30 ? 'days1to30' : days <= 60 ? 'days31to60' : days <= 90 ? 'days61to90' : 'over90';
    buckets[key] = money(buckets[key] + remaining);
    if (debt.dueDate && (!nextDueDate || debt.dueDate < nextDueDate)) nextDueDate = debt.dueDate;
  }
  return { aging: buckets, overdue: money(overdue), nextDueDate };
}
