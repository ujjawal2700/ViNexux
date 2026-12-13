import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
const id = '507f1f77bcf86cd799439011';
const baseAccount = { _id: id, fullName: 'Ledger Customer', name: 'Ledger Customer', email: 'ledger@example.test', phone: '9876543210', role: 'customer', accountStatus: 'active' };
async function setup(page, { balance = 200, stale = false, readOnly = false, historyCount = 0, bills = [], dealer = false, installer = false } = {}) {
  const account = dealer ? { ...baseAccount, role: 'dealer', fullName: 'Dealer Contact', name: 'Zenith Billing Firm' } : installer ? { ...baseAccount, role: 'installer', fullName: 'Ledger Installer', name: 'Ledger Installer' } : baseAccount;
  await mockApi(page); await seedBrowserSession(page, 'admin');
  if (readOnly) await page.route('**/api/admin/access/self', route => route.fulfill({ json: { success: true, data: { access: { role: 'admin', isEmployee: true, accessRoleActive: true, permissions: { ledger: { read: true, write: false } } } } } }));
  const state = { balance, posts: [], bills, billQueries: [], listQueries: [], statementQueries: [], exports: [], events: Array.from({ length: historyCount }, (_, index) => ({ _id: `old-${index}`, entryId: `old-${index}`, type: 'debit', effect: 0, debit: 0, credit: 0, balance, reason: `Historical movement ${index + 1}`, description: 'Historical movement', createdAt: new Date(Date.UTC(2026, 9, 1, 0, index)).toISOString() })), stale };
  await page.route('**/api/admin/ledger/**', route => {
    const request = route.request(), url = new URL(request.url()), q = Object.fromEntries(url.searchParams);
    const reply = data => route.fulfill({ json: { success: true, data } });
    if (url.pathname.endsWith('/export') || url.pathname.endsWith('/statement')) { state.exports.push(q); return route.fulfill({ body: 'fixture', contentType: 'application/octet-stream' }); }
    if (url.pathname.endsWith('/bills')) {
      const userId = url.pathname.split('/').at(-2);
      state.billQueries.push({ userId, ...q });
      const filtered = bills.filter(bill => bill.customerId === userId && (!q.search || `${bill.invoiceNumber} ${bill.products} ${bill.createdAt}`.toLowerCase().includes(q.search.toLowerCase())) && (!q.date || bill.createdAt.startsWith(q.date)));
      const page = Number(q.page || 1), limit = Number(q.limit || 20);
      return reply({ bills: filtered.slice((page - 1) * limit, page * limit), total: filtered.length, page, pages: Math.max(1, Math.ceil(filtered.length / limit)) });
    }
    if (request.method() === 'POST') {
      const body = request.postDataJSON(); state.posts.push(body);
      if (state.stale) { state.stale = false; state.balance += 20; return route.fulfill({ status: 409, json: { success: false, message: 'The balance changed while this form was open. Refresh and review.' } }); }
      let effect = 0;
      if (body.type === 'set-balance') effect = body.targetBalance - state.balance;
      else if (body.type === 'clear') effect = -state.balance;
      else if (body.type === 'reversal') { const original = state.events.find(row => row.entryId === body.reversalOf); effect = -original.effect; original.reversed = true; }
      else effect = ['payment', 'credit'].includes(body.type) ? -body.amount : body.amount;
      state.balance += effect;
      const selectedBill = bills.find(bill => bill._id === body.billId);
      if (selectedBill) selectedBill.balanceDue -= body.amount;
      state.events.push({ allocationMode: body.allocationMode, ...(selectedBill ? { number: selectedBill.invoiceNumber, saleId: selectedBill._id, allocations: [{ saleId: selectedBill._id, number: selectedBill.invoiceNumber, amount: body.amount }] } : {}), _id: `${state.events.length}`, entryId: `${state.events.length + 1}`.padStart(24, '0'), type: body.type, effect, debit: Math.max(0, effect), credit: Math.max(0, -effect), balance: state.balance, reason: body.reason, method: body.method, reference: body.reference, dueDate: body.dueDate, createdAt: new Date().toISOString(), description: body.type, actor: 'E2E Admin' });
      return reply({ _id: state.events.at(-1).entryId, resultingBalance: state.balance });
    }
    if (url.pathname.endsWith('/accounts')) {
      const match = q.search === 'Second' ? { ...account, _id: '507f1f77bcf86cd799439012', name: 'Second Dealer', fullName: 'Second Dealer', role: 'dealer' } : account;
      state.listQueries.push(q); return reply({ accounts: [{ ...match, balance: state.balance, documentDue: Math.max(0, state.balance), overdue: Math.max(0, state.balance) }], summary: { count: 1, outstanding: Math.max(0, state.balance), credit: Math.max(0, -state.balance), overdue: Math.max(0, state.balance) }, total: 1, pages: 1 });
    }
    state.statementQueries.push(q);
    const selectedUser = url.pathname.endsWith('507f1f77bcf86cd799439012') ? { ...account, _id: '507f1f77bcf86cd799439012', name: 'Second Dealer', fullName: 'Second Dealer', role: 'dealer' } : account;
    const filtered = state.events.filter(event => (!q.from || event.createdAt >= `${q.from}T00:00:00+05:30`) && (!q.to || new Date(event.createdAt) < new Date(`${q.to}T23:59:59+05:30`)));
    const ordered = q.sortOrder === 'asc' ? filtered : [...filtered].reverse();
    const page = Number(q.page || 1), limit = Number(q.limit || 50);
    return reply({ user: selectedUser, balance: state.balance, documentDue: Math.max(0, state.balance), refundDue: 0, accountMovement: 0, overdue: Math.max(0, state.balance), aging: { days1to30: Math.max(0, state.balance) }, documents: [], events: ordered.slice((page - 1) * limit, page * limit), total: filtered.length, page, pages: Math.max(1, Math.ceil(filtered.length / limit)), statement: { openingBalance: balance, closingBalance: state.balance, debit: 0, credit: 0 } });
  });
  return state;
}
const save = async (page, note) => { await page.getByLabel('Reason / notes', { exact: true }).fill(note); await page.getByRole('button', { name: 'Save ledger entry', exact: true }).click(); await expect(page.getByRole('dialog')).toHaveCount(0); await expect(page.getByText('Ledger updated. The entry is saved in the account history.')).toBeVisible(); };

test('dealer ledger list, account heading and search show the billing firm instead of the contact', async ({ page }) => {
  await setup(page, { dealer: true }); await page.goto('/admin/ledger');
  await page.getByRole('link', { name: 'Zenith Billing Firm', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Zenith Billing Firm', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Dealer Contact', exact: true })).toHaveCount(0);
  await page.getByLabel('Search ledger users', { exact: true }).fill('Zenith');
  await expect(page.getByRole('list', { name: 'Matching ledger users' })).toContainText('Zenith Billing Firm');
});

test('ledger filters accounts, records and reverses movements, clears balances, and exports statements on mobile', async ({ page }, testInfo) => {
  const state = await setup(page); await page.goto('/admin/ledger');
  await page.getByLabel('Account type', { exact: true }).selectOption('dealer');
  await page.getByLabel('Balance filter', { exact: true }).selectOption('overdue');
  await page.getByLabel('Search accounts', { exact: true }).fill('Ledger');
  await expect.poll(() => state.listQueries.at(-1)).toMatchObject({ role: 'dealer', balance: 'overdue', search: 'Ledger' });
  await page.getByRole('link', { name: 'Open ledger', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ledger Customer', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Receive payment', exact: true }).click();
  await page.getByLabel('Amount (INR)', { exact: true }).fill('75'); await page.getByLabel('Payment method', { exact: true }).selectOption('upi'); await page.getByLabel('Payment reference (optional)', { exact: true }).fill('UTR-123');
  await save(page, 'Received through UPI'); expect(state.posts.at(-1)).toMatchObject({ type: 'payment', amount: 75, method: 'upi', expectedBalance: 200 });
  await page.getByRole('button', { name: 'Add due / opening balance', exact: true }).click(); await page.getByLabel('Amount (INR)', { exact: true }).fill('50'); await page.getByLabel('Due date (optional)', { exact: true }).fill('2026-12-01'); await save(page, 'Additional opening due');
  expect(state.posts.at(-1)).toMatchObject({ type: 'debit', amount: 50, expectedBalance: 125, dueDate: '2026-12-01' });
  await page.getByRole('button', { name: 'Edit outstanding', exact: true }).click(); await page.getByLabel('New outstanding (INR)', { exact: true }).fill('100'); await save(page, 'Corrected after checking old register'); expect(state.balance).toBe(100);
  await page.getByRole('button', { name: 'Clear outstanding', exact: true }).click(); await page.getByRole('radio', { name: 'Write off / adjust the balance to zero' }).check(); await save(page, 'Clear adjustment for customer'); expect(state.posts.at(-1)).toMatchObject({ type: 'clear', clearMode: 'adjustment', expectedBalance: 100 });
  await expect(page.getByRole('button', { name: 'Clear outstanding', exact: true })).toBeDisabled();
  const cleared = page.getByRole('row').filter({ hasText: 'Clear adjustment for customer' }); await cleared.getByRole('button', { name: 'Reverse entry', exact: true }).click(); await save(page, 'Undo mistaken write off'); expect(state.balance).toBe(100);
  await page.getByLabel('From date (IST)', { exact: true }).fill('2026-11-01'); await page.getByLabel('To date (IST)', { exact: true }).fill('2026-11-29'); await expect.poll(() => state.statementQueries.at(-1)?.to).toBe('2026-11-29');
  for (const [format, label] of [['pdf', 'PDF'], ['xlsx', 'Excel']]) { const download = page.waitForEvent('download'); await page.getByRole('button', { name: `Export ${label}`, exact: true }).click(); expect((await download).suggestedFilename()).toBe(`vinexus-ledger-${id}.${format}`); expect(state.exports.at(-1)).toMatchObject({ from: '2026-11-01', to: '2026-11-29', format }); }
  await page.screenshot({ path: testInfo.outputPath('ledger-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 }); await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390); await page.screenshot({ path: testInfo.outputPath('ledger-mobile.png'), fullPage: true });
});
test('advance receipt and refund controls manage account credit', async ({ page }) => {
  const state = await setup(page, { balance: 0 }); await page.goto(`/admin/ledger/${id}`);
  await page.getByRole('button', { name: 'Receive payment', exact: true }).click(); await page.getByLabel('Amount (INR)', { exact: true }).fill('50'); await page.getByRole('checkbox', { name: /Allow an advance payment/ }).check(); await save(page, 'Advance received for next order'); expect(state.balance).toBe(-50); expect(state.posts.at(-1).allowAdvance).toBe(true);
  await page.getByRole('button', { name: 'Refund credit', exact: true }).click(); await page.getByLabel('Amount (INR)', { exact: true }).fill('20'); await page.getByLabel('Payment method', { exact: true }).selectOption('bank'); await save(page, 'Part of advance returned'); expect(state.balance).toBe(-30);
});
test('stale edits require reviewing the fresh balance before saving', async ({ page }) => {
  const state = await setup(page, { stale: true }); await page.goto(`/admin/ledger/${id}`);
  await page.getByRole('button', { name: 'Edit outstanding', exact: true }).click(); await page.getByLabel('New outstanding (INR)', { exact: true }).fill('100'); await page.getByLabel('Reason / notes', { exact: true }).fill('Correct after reconciliation'); await page.getByRole('button', { name: 'Save ledger entry', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('balance changed'); await expect(page.getByRole('button', { name: 'Save ledger entry', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: /Review latest balance:/ }).click(); await page.getByRole('button', { name: 'Save ledger entry', exact: true }).click(); await expect(page.getByRole('dialog')).toHaveCount(0); expect(state.posts.at(-1).expectedBalance).toBe(220); expect(state.balance).toBe(100);
});
test('read-only ledger roles can view statements and cannot mutate balances', async ({ page }) => {
  await setup(page, { readOnly: true }); await page.goto(`/admin/ledger/${id}`); await expect(page.getByRole('heading', { name: 'Ledger Customer', exact: true })).toBeVisible(); await expect(page.getByRole('button', { name: 'Receive payment', exact: true })).toHaveCount(0); await expect(page.getByRole('button', { name: 'Edit outstanding', exact: true })).toHaveCount(0); await expect(page.getByRole('button', { name: 'Export PDF', exact: true })).toBeEnabled();
});

test('new receipts, dues and credits immediately appear first even after paging or filtering old history', async ({ page }) => {
  const state = await setup(page, { historyCount: 120 });
  await page.goto(`/admin/ledger/${id}`);
  await expect(page.getByLabel('Movement order', { exact: true })).toHaveValue('desc');
  await page.getByRole('button', { name: 'Next Page', exact: true }).click();
  await expect.poll(() => state.statementQueries.at(-1)?.page).toBe('2');
  await page.getByLabel('From date (IST)', { exact: true }).fill('2020-01-01');
  await page.getByLabel('To date (IST)', { exact: true }).fill('2020-01-31');
  await expect(page.getByText('No movements in this period.')).toBeVisible();
  for (const [label, amount, note, balance] of [
    ['Receive payment', '25', 'Payment visible immediately', 175],
    ['Add due / opening balance', '10', 'New due visible immediately', 185],
    ['Add credit', '5', 'Credit visible immediately', 180],
  ]) {
    await page.getByRole('button', { name: label, exact: true }).click();
    await page.getByLabel('Amount (INR)', { exact: true }).fill(amount);
    await save(page, note);
    const firstMovement = page.locator('tbody tr').first();
    await expect(firstMovement).toContainText(note);
    await expect(firstMovement).toContainText('Just saved');
    await expect(firstMovement).toContainText(`₹${balance}.00`);
    expect(state.statementQueries.at(-1)).toMatchObject({ page: '1', sortOrder: 'desc' });
    expect(state.statementQueries.at(-1).from).toBeUndefined();
    expect(state.statementQueries.at(-1).to).toBeUndefined();
    await expect(page.getByLabel('From date (IST)', { exact: true })).toHaveValue('');
  }
  expect(state.posts).toHaveLength(3);
});

test('statement page searches users by name, email or phone and opens another account', async ({ page }) => {
  const state = await setup(page);
  await page.goto(`/admin/ledger/${id}`);
  await page.getByLabel('Search ledger users', { exact: true }).fill('Second');
  const matches = page.getByRole('list', { name: 'Matching ledger users' });
  await expect(matches.getByRole('link', { name: /Second Dealer/ })).toBeVisible();
  expect(state.listQueries.at(-1)).toMatchObject({ search: 'Second', role: 'all', balance: 'all' });
  await matches.getByRole('link', { name: /Second Dealer/ }).click();
  await expect(page).toHaveURL('/admin/ledger/507f1f77bcf86cd799439012');
  await expect(page.getByRole('heading', { name: 'Second Dealer', exact: true })).toBeVisible();
  await page.getByLabel('Search ledger users', { exact: true }).fill('ledger@example.test');
  await page.getByRole('button', { name: 'View matching accounts', exact: true }).click();
  await expect(page).toHaveURL('/admin/ledger?search=ledger%40example.test');
  await expect(page.getByLabel('Search accounts', { exact: true })).toHaveValue('ledger@example.test');
});

const receiptBills = () => [
  { _id: '507f1f77bcf86cd799439021', customerId: id, invoiceNumber: 'LED-OLDER-001', documentType: 'invoice', createdAt: '2026-12-01T06:00:00Z', products: 'Router · ROUTER-01', total: 50, balanceDue: 50, status: 'completed', canReceivePayment: true },
  { _id: '507f1f77bcf86cd799439022', customerId: id, invoiceNumber: 'LED-CAMERA-002', documentType: 'invoice', createdAt: '2026-12-02T06:00:00Z', products: 'Camera · CAM-02', total: 150, balanceDue: 150, status: 'completed', canReceivePayment: true },
  { _id: '507f1f77bcf86cd799439023', customerId: id, invoiceNumber: 'LED-PAID-003', documentType: 'invoice', createdAt: '2026-12-01T06:00:00Z', products: 'Paid cable', total: 100, balanceDue: 0, status: 'completed', canReceivePayment: false },
  { _id: '507f1f77bcf86cd799439024', customerId: '507f1f77bcf86cd799439012', invoiceNumber: 'OTHER-USER-004', createdAt: '2026-12-02T06:00:00Z', products: 'Foreign camera', total: 400, balanceDue: 400, status: 'completed', canReceivePayment: true },
];

test('receipt bill picker searches only this account’s bills and shows the selected invoice in history', async ({ page }) => {
  const state = await setup(page, { bills: receiptBills() }); await page.goto(`/admin/ledger/${id}`);
  await page.getByRole('button', { name: 'Receive payment', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('radio', { name: 'Receive against LED-OLDER-001' })).toBeVisible();
  await expect(dialog.getByRole('radio', { name: 'Receive against LED-PAID-003' })).toBeDisabled();
  await expect(dialog.getByText('OTHER-USER-004', { exact: true })).toHaveCount(0);
  await dialog.getByLabel('Search this account’s bills', { exact: true }).fill('CAM-02');
  await expect(dialog.getByRole('radio', { name: 'Receive against LED-CAMERA-002' })).toBeVisible();
  await expect(dialog.getByRole('radio', { name: 'Receive against LED-OLDER-001' })).toHaveCount(0);
  await dialog.getByLabel('Bill date (IST)', { exact: true }).fill('2026-12-02');
  await expect.poll(() => state.billQueries.at(-1)).toMatchObject({ userId: id, search: 'CAM-02', date: '2026-12-02' });
  await dialog.getByRole('radio', { name: 'Receive against LED-CAMERA-002' }).check();
  await dialog.getByLabel('Amount (INR)', { exact: true }).fill('75');
  await expect(dialog.getByLabel('Amount (INR)', { exact: true })).toHaveAttribute('max', '150');
  await save(page, 'Received for selected camera bill');
  expect(state.posts.at(-1)).toMatchObject({ allocationMode: 'bill', billId: '507f1f77bcf86cd799439022', amount: 75 });
  expect(state.bills[0].balanceDue).toBe(50); expect(state.bills[1].balanceDue).toBe(75);
  await expect(page.getByRole('row').filter({ hasText: 'Received for selected camera bill' })).toContainText('Received against bill: LED-CAMERA-002');
});

test('no bill stays optional, preserves bill dues, and works even when the bill lookup fails', async ({ page }) => {
  const state = await setup(page, { bills: receiptBills() });
  await page.route(`**/api/admin/ledger/accounts/${id}/bills**`, route => route.fulfill({ status: 500, json: { success: false, message: 'Bill search unavailable' } }));
  await page.goto(`/admin/ledger/${id}`); await page.getByRole('button', { name: 'Receive payment', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Bill search unavailable')).toBeVisible();
  await dialog.getByLabel('Amount (INR)', { exact: true }).fill('25');
  await save(page, 'Receipt without a bill');
  expect(state.posts.at(-1)).toMatchObject({ allocationMode: 'account', amount: 25 });
  expect(state.posts.at(-1).billId).toBeUndefined();
  expect(state.bills[0].balanceDue).toBe(50); expect(state.bills[1].balanceDue).toBe(150);
  await expect(page.getByRole('row').filter({ hasText: 'Receipt without a bill' })).toContainText('Account receipt · No bill selected');
});

test('bill picker paginates all account bills, keeps a selection across filters, and fits mobile', async ({ page }) => {
  const bills = Array.from({ length: 25 }, (_, index) => ({ ...receiptBills()[0], _id: String(index + 1).padStart(24, '0'), invoiceNumber: `PAGE-${index + 1}` }));
  const state = await setup(page, { bills }); await page.goto(`/admin/ledger/${id}`);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Receive payment', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('radio', { name: 'Receive against PAGE-1', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Next Page', exact: true }).click();
  await expect(dialog.getByRole('radio', { name: 'Receive against PAGE-25', exact: true })).toBeVisible();
  await dialog.getByRole('radio', { name: 'Receive against PAGE-25', exact: true }).check();
  await dialog.getByLabel('Search this account’s bills', { exact: true }).fill('no-matching-bill');
  await expect(dialog.getByText(/No bills match these filters/)).toBeVisible();
  await expect(dialog.getByText('Selected bill: PAGE-25', { exact: true })).toBeVisible();
  expect(state.billQueries.at(-1).page).toBe('1');
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await dialog.getByRole('button', { name: 'Remove bill selection', exact: true }).click();
  await expect(dialog.getByRole('radio', { name: /No bill \(account receipt\)/ })).toBeChecked();
});


test('installer profile balances open a ledger that supports dues and payments', async ({ page }) => {
  const state = await setup(page, { installer: true });
  await page.route(`**/api/admin/installers/${id}`, route => route.fulfill({ json: { success: true, data: { user: { ...baseAccount, fullName: 'Ledger Installer', role: 'installer', installerDocuments: [] } } } }));
  await page.route(`**/api/admin/pos/account-balances/${id}`, route => route.fulfill({ json: { success: true, data: { balanceDue: 200, paidAmount: 50, refundDue: 0, documentCount: 1, documents: [] } } }));
  await page.goto(`/admin/installers/${id}`);
  await expect(page.getByText('Customer or dealer not found.', { exact: true })).toHaveCount(0);
  await expect(page.getByText('₹200.00', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Open account ledger', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ledger Installer', exact: true })).toBeVisible();
  await expect(page.getByText(/B2C · Installer/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Add due / opening balance', exact: true }).click();
  await page.getByLabel('Amount (INR)', { exact: true }).fill('50');
  await save(page, 'Installer opening balance');
  expect(state.balance).toBe(250);
  await page.getByRole('button', { name: 'Receive payment', exact: true }).click();
  await page.getByLabel('Amount (INR)', { exact: true }).fill('100');
  await save(page, 'Installer payment received');
  expect(state.balance).toBe(150);
  await page.goto('/admin/ledger');
  await page.getByLabel('Account type', { exact: true }).selectOption('installer');
  await expect.poll(() => state.listQueries.at(-1)).toMatchObject({ role: 'installer' });
  await expect(page.getByText('B2C · Installer · active', { exact: true })).toBeVisible();
});
