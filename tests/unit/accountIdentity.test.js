import { expect, test } from '@jest/globals';
import { accountIdentity } from '../../shared/accountIdentity.js';
test('dealer snapshots put the firm before the contact person', () => {
  expect(accountIdentity({ userType: 'dealer', companyName: 'Nexus Security', contactName: 'Amit' })).toEqual({ primary: 'Nexus Security', secondary: 'Amit', label: 'Nexus Security · Amit' });
});
test('older dealer orders resolve the firm from the populated profile', () => {
  expect(accountIdentity({ userType: 'dealer', contactName: 'Amit', userId: { fullName: 'Amit', dealerProfileId: { companyName: 'Nexus Security' } } }).label).toBe('Nexus Security · Amit');
});
test('customers and installers retain their contact identity', () => {
  for (const role of ['customer', 'installer']) expect(accountIdentity({ role, fullName: 'Amit', companyName: 'Ignored' }).label).toBe('Amit');
});
test('dealer session identity includes the firm without changing the contact name', () => {
  expect(accountIdentity({ role: 'dealer', fullName: 'Amit', companyName: 'Nexus Security' }).label).toBe('Nexus Security · Amit');
});
