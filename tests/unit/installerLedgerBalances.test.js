import { afterEach, expect, jest, test } from '@jest/globals';
import { deliveryNoteService } from '../../backend/src/services/deliveryNote.service.js';
import { User } from '../../backend/src/models/User.js';
import { PosSale } from '../../backend/src/models/PosSale.js';
import { ledgerAccountLabel } from '../../shared/ledger.js';
const id = '507f1f77bcf86cd799439011';
afterEach(() => jest.restoreAllMocks());

function setup(user, summary = []) {
  jest.spyOn(User, 'findById').mockReturnValue({ select() { return this; }, lean: async () => user });
  const documents = [{ _id: 'bill', documentType: 'invoice', balanceDue: 125 }];
  const aggregate = jest.spyOn(PosSale, 'aggregate').mockResolvedValue(summary);
  const find = jest.spyOn(PosSale, 'find').mockReturnValue({ select() { return this; }, sort() { return this; }, limit() { return this; }, lean: async () => documents });
  return { documents, aggregate, find };
}

test.each(['customer', 'dealer', 'installer'])('%s profile balances include owned invoices and open delivery notes', async role => {
  const { documents, aggregate, find } = setup({ _id: id, role, phone: '9876543210', isPhoneVerified: false }, [
    { balanceDue: 125, paidAmount: 50, refundDue: 10, documentCount: 2 },
  ]);
  expect(await deliveryNoteService.balance(id)).toEqual({ balanceDue: 125, paidAmount: 50, refundDue: 10, documentCount: 2, documents });
  const match = find.mock.calls[0][0];
  expect(match.$and[0]).toEqual({ $or: [{ customerId: id }] });
  expect(match.$and[1]).toEqual({ $or: [{ documentType: { $ne: 'delivery-note' } }, { invoiceId: null }] });
  expect(aggregate.mock.calls[0][0][0]).toEqual({ $match: match });
});

test('new installer profiles display zero balances without an existing invoice', async () => {
  setup({ _id: id, role: 'installer' });
  PosSale.find.mockReturnValue({ select() { return this; }, sort() { return this; }, limit() { return this; }, lean: async () => [] });
  expect(await deliveryNoteService.balance(id)).toEqual({ balanceDue: 0, paidAmount: 0, refundDue: 0, documentCount: 0, documents: [] });
});

test.each([null, { _id: id, role: 'admin' }])('missing and administrative accounts remain excluded', async user => {
  const { aggregate } = setup(user);
  await expect(deliveryNoteService.balance(id)).rejects.toMatchObject({ statusCode: 404 });
  expect(aggregate).not.toHaveBeenCalled();
});

test('ledger screens distinguish installers from retail customers', () => {
  expect(ledgerAccountLabel('installer')).toBe('B2C · Installer');
  expect(ledgerAccountLabel('dealer')).toBe('B2B · Dealer');
  expect(ledgerAccountLabel('customer')).toBe('B2C · Customer');
});
