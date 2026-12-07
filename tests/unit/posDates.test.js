import { expect, test } from '@jest/globals';
import { posSaleSchema } from '../../backend/src/validators/pos.validator.js';
import { posInput } from '../helpers/posFixture.js';
import { todayInIndia, validInvoiceDate, posDocumentDate } from '../../shared/posDates.js';

test('invoice dates allow past and future days, reject invalid calendars and default to today for older callers', () => {
  for (const invoiceDate of ['2020-02-29', todayInIndia(), '2099-12-31']) {
    expect(validInvoiceDate(invoiceDate)).toBe(true);
    expect(posSaleSchema.parse({ ...posInput(), invoiceDate }).invoiceDate).toBe(invoiceDate);
  }
  for (const invoiceDate of ['', '2026-02-30', '2026-13-01', 'invalid']) {
    expect(validInvoiceDate(invoiceDate)).toBe(false);
    expect(posSaleSchema.safeParse({ ...posInput(), invoiceDate }).success).toBe(false);
  }
  expect(posSaleSchema.parse(posInput()).invoiceDate).toBe(todayInIndia());
});
test('printed document dates use the selected day while old invoices retain their original creation date', () => {
  const createdAt = '2026-12-08T10:00:00Z';
  expect(posDocumentDate({ invoiceDate: '2026-12-07', createdAt })).toBe('2026-12-07T00:00:00+05:30');
  expect(posDocumentDate({ createdAt })).toBe(createdAt);
  expect(posDocumentDate({ documentType: 'delivery-note', deliveryNoteDate: '2026-11-30', createdAt })).toBe('2026-11-30T00:00:00+05:30');
});
