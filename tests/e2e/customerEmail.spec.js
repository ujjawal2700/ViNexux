import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';

const id = '507f1f77bcf86cd799439011';
const tokens = user => ({ accessToken: 'e2e-access', refreshToken: 'customer-refresh', user, session: { expiresAt: new Date(Date.now() + 86400000).toISOString() } });
async function setup(page, { email, conflict = false } = {}) {
  await mockApi(page); await seedBrowserSession(page, 'storefront');
  let user = { _id: id, fullName: 'Phone Customer', role: 'customer', phone: '9876543210', isPhoneVerified: true, ...(email ? { email } : {}) };
  const requests = { sends: [], verifications: [] };
  await page.route('**/api/auth/send-otp', route => route.fulfill({ json: { success: true, data: { mockOtpEnabled: true, mockOtp: '123456' } } }));
  await page.route('**/api/auth/verify-otp', route => route.fulfill({ json: { success: true, data: conflict ? { sessionConflict: true, conflictTicket: 'test-conflict' } : tokens(user) } }));
  await page.route('**/api/auth/force-login', route => route.fulfill({ json: { success: true, data: tokens(user) } }));
  await page.route('**/api/auth/refresh-token', route => route.fulfill({ json: { success: true, data: tokens(user) } }));
  await page.route('**/api/auth/me', route => route.fulfill({ json: { success: true, data: { user } } }));
  await page.route('**/api/auth/email/send-otp', route => {
    const body = route.request().postDataJSON(); requests.sends.push(body);
    if (body.identifier === 'taken@example.test') return route.fulfill({ status: 409, json: { success: false, message: 'This email address is already associated with another account.' } });
    if (body.identifier === 'unavailable@example.test') return route.fulfill({ status: 502, json: { success: false, message: 'Email delivery is temporarily unavailable.' } });
    return route.fulfill({ json: { success: true, data: { email: body.identifier, resendAvailableInSeconds: 1, mockOtpEnabled: true, mockOtp: '654321' } } });
  });
  await page.route('**/api/auth/email/verify-otp', route => {
    const body = route.request().postDataJSON(); requests.verifications.push(body);
    if (body.otp !== '654321') return route.fulfill({ status: 400, json: { success: false, message: 'Invalid or expired email code.' } });
    user = { ...user, email: body.identifier, isEmailVerified: true };
    return route.fulfill({ json: { success: true, data: { user: { email: user.email, isEmailVerified: true } } } });
  });
  return requests;
}
async function login(page, conflict = false) {
  await page.goto('/login');
  await page.getByPlaceholder('Email ID Or 9876543210').fill('9876543210');
  await page.locator('.auth-scene form button[type="submit"]').click();
  await page.getByLabel('OTP digit 1', { exact: true }).fill('123456');
  if (conflict) await page.getByRole('button', { name: 'Disconnect other device & continue' }).click();
}

test('phone-only sign-in with an unproven number is not trapped by the email prompt', async ({ page }) => {
  await setup(page);
  const user = { _id: id, fullName: 'Counter Customer', role: 'customer', phone: '9876543210', isPhoneVerified: false };
  for (const path of ['send-otp', 'refresh-token']) await page.route(`**/api/auth/${path}`, route => route.fulfill({ json: { success: true, data: tokens(user) } }));
  await page.route('**/api/auth/me', route => route.fulfill({ json: { success: true, data: { user } } }));
  await page.goto('/login');
  await page.getByPlaceholder('Email ID Or 9876543210').fill('9876543210');
  await page.locator('.auth-scene form button[type="submit"]').click();
  await expect(page).toHaveURL('/');
  await expect(page.getByText('Add and verify your email')).toHaveCount(0);
});

test('admin customer creation accepts a blank email while self-registration requires one', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'admin');
  let created;
  await page.route('**/api/admin/customers', route => {
    created = route.request().postDataJSON();
    return route.fulfill({ json: { success: true, data: { user: { ...created, _id: id } } } });
  });
  await page.goto('/admin/customers');
  await page.getByRole('button', { name: 'Create Customer', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Create Customer Account' });
  await expect(dialog.getByLabel('Email address (optional)', { exact: true })).not.toHaveAttribute('required');
  await dialog.getByLabel('Full name *', { exact: true }).fill('Phone Customer');
  await dialog.getByLabel('Mobile number *', { exact: true }).fill('9876543210');
  await dialog.getByRole('button', { name: 'Create Customer', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(created).toMatchObject({ fullName: 'Phone Customer', phone: '9876543210', email: '' });
  await page.goto('/register');
  await expect(page.getByPlaceholder('you@example.com')).toHaveAttribute('required', '');
});

for (const mobile of [false, true]) test(`email-less phone login requires verified email and persists it after reload at ${mobile ? 'mobile' : 'desktop'} width`, async ({ page }) => {
  if (mobile) await page.setViewportSize({ width: 390, height: 844 });
  const requests = await setup(page);
  await login(page);
  const dialog = page.getByRole('dialog', { name: 'Add and verify your email' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape'); await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Close modal' })).toHaveCount(0);
  await page.reload(); await expect(dialog).toBeVisible();
  await dialog.getByLabel('Email address', { exact: true }).fill(' Buyer@Example.test ');
  await dialog.getByRole('button', { name: 'Send email code', exact: true }).click();
  await expect(dialog).toContainText('buyer@example.test');
  expect(requests.sends.at(-1)).toEqual({ identifier: 'buyer@example.test' });
  await dialog.getByLabel('Email verification code').fill('000000');
  await dialog.getByRole('button', { name: 'Verify email & continue' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Invalid or expired email code.');
  await dialog.getByRole('button', { name: 'Resend email code' }).click();
  await expect.poll(() => requests.sends.length).toBe(2);
  await dialog.getByLabel('Email verification code').fill('654321');
  await dialog.getByRole('button', { name: 'Verify email & continue' }).click();
  await expect(dialog).toHaveCount(0);
  expect(requests.verifications.at(-1)).toEqual({ identifier: 'buyer@example.test', otp: '654321' });
  await page.reload(); await expect(page.getByRole('banner')).toBeVisible();
  await expect(dialog).toHaveCount(0);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('vinexus_user') || sessionStorage.getItem('vinexus_user')));
  expect(stored).toMatchObject({ email: 'buyer@example.test', isEmailVerified: true });
});

test('email prompt handles duplicate addresses, delivery failure and changing an address', async ({ page }) => {
  const requests = await setup(page); await login(page);
  const dialog = page.getByRole('dialog', { name: 'Add and verify your email' });
  for (const [email, message] of [['taken@example.test', 'already associated'], ['unavailable@example.test', 'temporarily unavailable']]) {
    await dialog.getByLabel('Email address', { exact: true }).fill(email);
    await dialog.getByRole('button', { name: 'Send email code', exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText(message);
  }
  await dialog.getByLabel('Email address', { exact: true }).fill('first@example.test');
  await dialog.getByRole('button', { name: 'Send email code', exact: true }).click();
  await dialog.getByRole('button', { name: 'Change email' }).click();
  await dialog.getByLabel('Email address', { exact: true }).fill('replacement@example.test');
  await dialog.getByRole('button', { name: 'Send email code', exact: true }).click();
  await dialog.getByLabel('Email verification code').fill('654321');
  await dialog.getByRole('button', { name: 'Verify email & continue' }).click();
  await expect(dialog).toHaveCount(0);
  expect(requests.verifications.at(-1).identifier).toBe('replacement@example.test');
});

test('email completion is still required after resolving an existing session conflict', async ({ page }) => {
  await setup(page, { conflict: true }); await login(page, true);
  await expect(page.getByRole('dialog', { name: 'Add and verify your email' })).toBeVisible();
});

test('customers who already have email continue through ordinary phone login', async ({ page }) => {
  await setup(page, { email: 'existing@example.test' }); await login(page);
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('dialog', { name: 'Add and verify your email' })).toHaveCount(0);
});
