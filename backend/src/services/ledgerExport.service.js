import { detailedReportExcel, detailedReportPdf } from './detailedReportExport.service.js';
const c = (key, label, type = 'text') => ({ key, label, type });
export async function exportLedgerAccounts(data, filters) {
  const report = { title: 'Account ledger register', generatedAt: new Date().toISOString(), filters, total: data.total, summary: data.summary,
    columns: [c('name', 'Account'), c('role', 'Account type'), c('email', 'Email'), c('phone', 'Phone'), c('documentDue', 'Bill dues', 'money'), c('refundDue', 'Bill refunds owed', 'money'), c('accountMovement', 'Account adjustments / unallocated funds', 'money'), c('balance', 'Net outstanding (+ due / - credit)', 'money'), c('overdue', 'Overdue', 'money'), c('lastActivity', 'Last activity (IST)', 'date')], rows: data.accounts };
  return filters.format === 'pdf' ? detailedReportPdf(report) : detailedReportExcel(report);
}
export async function exportLedgerStatement(data, filters) {
  const report = { title: 'Account ledger statement', generatedAt: new Date().toISOString(), filters: { account: `${data.user.name || data.user.fullName} | ${data.user.phone || data.user.email || ''}`, ...filters }, total: data.total,
    summary: { openingBalance: data.statement.openingBalance, debit: data.statement.debit, credit: data.statement.credit, closingBalance: data.statement.closingBalance, currentBalance: data.balance },
    columns: [c('createdAt', 'Recorded (IST)', 'date'), c('description', 'Movement'), c('number', 'Bill number'), c('reason', 'Reason / notes'), c('method', 'Payment method'), c('reference', 'Reference'), c('debit', 'Debit (INR)', 'money'), c('credit', 'Credit (INR)', 'money'), c('balance', 'Running balance (INR)', 'money'), c('actor', 'Administrator'), c('dueDate', 'Due date')], rows: data.events.map(event => ({ ...event, number: event.number || (event.allocations || []).map(allocation => `${allocation.number} (${allocation.amount.toFixed(2)})`).join(', ') || (event.allocationMode === 'account' ? 'Account receipt — no bill' : '') })) };
  return filters.format === 'pdf' ? detailedReportPdf(report) : detailedReportExcel(report);
}
