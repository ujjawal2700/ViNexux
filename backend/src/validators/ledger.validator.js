import { z } from 'zod';
const money = z.number().finite().min(-100000000).max(100000000).refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 0.00001, 'Use at most two decimal places.');
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => !isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value, 'Enter a valid calendar date.');
export const ledgerId = z.string().regex(/^[a-f\d]{24}$/i);
export const ledgerListQuery = z.object({
  search: z.string().trim().max(150).default(''), role: z.enum(['all', 'customer', 'dealer', 'installer']).default('all'),
  balance: z.enum(['all', 'outstanding', 'credit', 'clear', 'overdue']).default('all'),
  page: z.coerce.number().int().min(1).max(100000).default(1), limit: z.coerce.number().int().min(1).max(100).default(25),
  sortBy: z.enum(['balance', 'overdue', 'name']).default('balance'), sortOrder: z.enum(['asc', 'desc']).default('desc'),
  format: z.enum(['pdf', 'xlsx']).optional(),
});
export const ledgerStatementQuery = z.object({
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  from: day.optional(), to: day.optional(), page: z.coerce.number().int().min(1).max(100000).default(1), limit: z.coerce.number().int().min(1).max(100).default(50), format: z.enum(['pdf', 'xlsx']).optional(),
}).refine(q => !q.from || !q.to || q.from <= q.to, { message: 'From date must be before the to date.', path: ['to'] });
export const ledgerBillsQuery = z.object({
  search: z.string().trim().max(150).default(''), date: day.optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export const ledgerMutation = z.object({
  requestId: z.string().uuid(), type: z.enum(['debit', 'credit', 'payment', 'refund', 'set-balance', 'clear', 'reversal']),
  amount: money.optional(), targetBalance: money.optional(), expectedBalance: money,
  method: z.enum(['cash', 'upi', 'bank']).optional(), reference: z.string().trim().max(150).default(''),
  reason: z.string().trim().min(3).max(1000), dueDate: day.optional(), allowAdvance: z.boolean().default(false),
  allocationMode: z.enum(['auto', 'account', 'bill']).optional(), billId: ledgerId.optional(),
  clearMode: z.enum(['payment', 'adjustment']).optional(), reversalOf: ledgerId.optional(),
}).strict().superRefine((input, ctx) => {
  const issue = (path, message) => ctx.addIssue({ code: 'custom', path: [path], message });
  if (['debit', 'credit', 'payment', 'refund'].includes(input.type) && !(input.amount > 0)) issue('amount', 'Enter an amount greater than zero.');
  if (input.type === 'set-balance' && input.targetBalance === undefined) issue('targetBalance', 'Enter the new balance.');
  if (input.type === 'clear' && !input.clearMode) issue('clearMode', 'Choose payment collection or a balance adjustment.');
  if ((['payment', 'refund'].includes(input.type) || input.type === 'clear' && input.clearMode === 'payment') && !input.method) issue('method', 'Choose Cash, UPI or Bank.');
  if (input.type === 'reversal' && !input.reversalOf) issue('reversalOf', 'Choose an entry to reverse.');
  if ((input.allocationMode || input.billId) && input.type !== 'payment') issue('allocationMode', 'Bill selection applies only to received payments.');
  if (input.allocationMode === 'bill' && !input.billId) issue('billId', 'Choose a bill for this payment.');
  if (input.billId && input.allocationMode !== 'bill') issue('billId', 'Use bill allocation when selecting a bill.');
  if (input.dueDate && !['debit', 'set-balance'].includes(input.type)) issue('dueDate', 'Due dates apply to new debits or balance adjustments.');
});
