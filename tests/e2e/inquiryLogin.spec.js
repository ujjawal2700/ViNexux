import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
const id = '507f1f77bcf86cd799439011';
const camera = { _id: id, name: 'Outdoor CCTV Camera', sku: 'CAM-1', modelNumber: 'DS-2CD', stockQuantity: 0, stockStatus: 'out-of-stock', standardPrice: 100, isActive: true, images: [], specifications: [] };
for (const portal of ['customer', 'admin']) test(`${portal} OTP submits automatically, shows invalid code and verifies a correction once`, async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'storefront');
  let attempts = [];
  await page.route('**/api/auth/send-otp', route => route.fulfill({ json: { success: true, data: { mockOtpEnabled: true, mockOtp: '123456' } } }));
  await page.route('**/api/auth/verify-otp', route => {
    const body = route.request().postDataJSON(); attempts.push(body);
    if (attempts.length === 1) return route.fulfill({ status: 400, json: { success: false, message: 'Invalid or expired verification code' } });
    return route.fulfill({ json: { success: true, data: { accessToken: 'e2e-access', refreshToken: portal === 'admin' ? 'admin-refresh' : 'customer-refresh', user: { _id: id, name: 'Login User', role: portal, phone: '9876543210', email: `${portal}@example.test` }, session: { expiresAt: new Date(Date.now() + 86400000).toISOString() } } } });
  });
  await page.goto(portal === 'admin' ? '/admin/login' : '/login');
  if (portal === 'admin') {
    await page.getByPlaceholder('Enter Email Address or Phone Number').fill('admin@example.test');
    await page.getByPlaceholder('Enter Administrator Password').fill('password123');
    await page.getByPlaceholder('Enter Administrator Password').press('Enter');
  } else {
    await page.getByPlaceholder('Email ID Or 9876543210').fill('9876543210');
    await page.getByPlaceholder('Email ID Or 9876543210').press('Enter');
  }
  await expect(page).toHaveURL(/verify-otp/);
  for (let i = 0; i < 6; i++) await page.getByLabel(`OTP digit ${i + 1}`, { exact: true }).fill(String(i + 1));
  await expect(page.getByText('Invalid or expired verification code', { exact: true })).toBeVisible();
  expect(attempts).toHaveLength(1);
  await page.getByLabel('OTP digit 6', { exact: true }).focus();
  await page.keyboard.press('7');
  await expect(page).toHaveURL(portal === 'admin' ? '/admin/dashboard' : '/');
  expect(attempts).toHaveLength(2);
});

const session = role => ({ accessToken: 'e2e-access', refreshToken: 'customer-refresh', user: { _id: id, role, phone: '9876543210', email: 'customer@example.test', dealerStatus: 'approved' }, session: { expiresAt: new Date(Date.now() + 86400000).toISOString() } });
const submitPhone = async page => { await page.getByLabel('Email ID or mobile number', { exact: true }).fill('9876543210'); await page.locator('.auth-scene form button[type="submit"]').click(); };

for (const role of ['customer', 'dealer']) test(`${role} signs in with only a mobile number when the server skips codes`, async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'storefront');
  let sent; const verified = [];
  await page.route('**/api/auth/verify-otp', route => { verified.push(1); return route.fulfill({ status: 400, json: { success: false } }); });
  await page.route('**/api/auth/send-otp', route => { sent = route.request().postDataJSON(); return route.fulfill({ json: { success: true, data: session(role) } }); });
  await page.goto('/login');
  await expect(page.getByText('Send your verification code via')).toBeVisible();
  await submitPhone(page);
  await expect(page).toHaveURL('/');
  expect(sent).toEqual({ identifier: '9876543210' }); expect(verified).toHaveLength(0);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).toContain('customer-refresh');
});

test('phone sign-in on a second device asks before signing the first one out', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'storefront');
  await page.route('**/api/auth/send-otp', route => route.fulfill({ json: { success: true, data: { sessionConflict: true, conflictTicket: 'ticket-1' } } }));
  let ticket;
  await page.route('**/api/auth/force-login', route => { ticket = route.request().postDataJSON().conflictTicket; return route.fulfill({ json: { success: true, data: session('customer') } }); });
  await page.goto('/login'); await submitPhone(page);
  await expect(page.getByText('Already signed in on another device')).toBeVisible();
  await page.getByRole('button', { name: 'Use a different number', exact: true }).click();
  await expect(page.getByLabel('Email ID or mobile number', { exact: true })).toHaveValue('9876543210');
  await submitPhone(page);
  await page.getByRole('button', { name: 'Sign out other device & continue', exact: true }).click();
  await expect(page).toHaveURL('/'); expect(ticket).toBe('ticket-1');
});

test('an unregistered mobile number is refused with a clear message', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'storefront');
  await page.route('**/api/auth/send-otp', route => route.fulfill({ status: 404, json: { success: false, message: 'No registered user account found with this email or phone number. Please signup first.' } }));
  await page.goto('/login'); await submitPhone(page);
  await expect(page.getByRole('alert')).toContainText('Please signup first'); await expect(page).toHaveURL('/login');
});

test('team members sign in with their password and never see the OTP page', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'storefront');
  let sent; const verified = [];
  await page.route('**/api/auth/verify-otp', route => { verified.push(1); return route.fulfill({ status: 400, json: { success: false } }); });
  await page.route('**/api/auth/send-otp', route => { sent = route.request().postDataJSON(); return route.fulfill({ json: { success: true, data: { accessToken: 'e2e-access', refreshToken: 'admin-refresh', user: { _id: id, name: 'Team Member', role: 'admin', isEmployee: true, email: 'team@example.test' }, session: { expiresAt: new Date(Date.now() + 86400000).toISOString() } } } }); });
  await page.goto('/admin/login');
  await page.getByPlaceholder('Enter Email Address or Phone Number').fill('team@example.test');
  await page.getByPlaceholder('Enter Administrator Password').fill('482913');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page).toHaveURL('/admin/dashboard');
  expect(sent).toMatchObject({ portal: 'admin', password: '482913' }); expect(verified).toHaveLength(0);
});

test('customer OTP accepts operating-system autofill without clicking Verify', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'storefront');
  await page.route('**/api/auth/send-otp', route => route.fulfill({ json: { success: true, data: { mockOtpEnabled: true } } }));
  await page.route('**/api/auth/verify-otp', route => route.fulfill({ json: { success: true, data: { accessToken: 'e2e-access', refreshToken: 'customer-refresh', user: { _id: id, role: 'customer', phone: '9876543210', email: 'customer@example.test' } } } }));
  await page.goto('/login'); await page.getByPlaceholder('Email ID Or 9876543210').fill('9876543210');
  await page.locator('.auth-scene form button[type="submit"]').click();
  await page.getByLabel('OTP digit 1', { exact: true }).fill('123456');
  await expect(page).toHaveURL('/');
});

test('checkout displays and focuses specific contact validation errors and submits completed fields', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'account');
  const address = { _id: id, label: 'Home', line1: 'A', line2: 'B'.repeat(255), city: 'C', state: 'D', pincode: '302001', isDefault: true };
  await page.route('**/api/addresses', route => route.fulfill({ json: { success: true, data: { addresses: [address] } } }));
  await page.route('**/api/cart', route => route.fulfill({ json: { success: true, data: { cart: { items: [{ productId: { ...camera, stockQuantity: 10, stockStatus: 'in-stock' }, quantity: 1, priceSnapshot: 100 }] } } } }));
  let payload, attempts = 0;
  await page.route('**/api/enquiries', route => {
    payload = route.request().postDataJSON(); attempts++;
    if (attempts === 1) return route.fulfill({ status: 400, json: { message: 'Validation error', details: [{ path: 'contactEmail', message: 'Please enter a valid email address.' }] } });
    return route.fulfill({ status: 201, json: { success: true, data: { enquiry: { _id: id, enquiryNumber: 'ENQ-TEST' } } } });
  });
  await page.goto('/account/checkout-enquiry');
  await page.getByRole('button',{name:'Edit contact details',exact:true}).click();
  await page.getByRole('radio',{name:/By Courier Only/}).check();
  await page.getByRole('radio',{name:/Bank Transfer/}).check();
  await page.getByLabel('Full Name', { exact: true }).fill('');
  await page.getByRole('button', { name: 'Place order', exact: true }).click();
  await expect(page.getByLabel('Full Name', { exact: true })).toBeFocused();
  expect(attempts).toBe(0);
  await page.getByLabel('Full Name', { exact: true }).fill('Customer Name');
  await page.getByRole('button', { name: 'Place order', exact: true }).click();
  await expect(page.getByLabel('Email', { exact: true })).toBeFocused();
  await expect(page.getByText('Please enter a valid email address.', { exact: true }).first()).toBeVisible();
  await page.getByLabel('Email', { exact: true }).fill('valid@example.test');
  await page.getByRole('button', { name: 'Place order', exact: true }).click();
  await expect(page).toHaveURL(`/account/orders/${id}`);
  expect(payload.contactName).toBe('Customer Name'); expect(payload.deliveryAddress.line1).toBe('A'); expect(payload.selectedProductIds).toEqual([id]);
});

test('out-of-stock products open a description enquiry without a WhatsApp order link', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'account');
  await page.route(`**/api/products/${id}`, route => route.fulfill({ json: { success: true, data: camera } }));
  await page.route('**/api/content/footer-content', route => route.fulfill({ json: { success: true, data: { footer: { whatsappNumbers: [{ number: '9876543210' }] } } } }));
  let added;
  await page.route('**/api/cart/items', route => { added = route.request().postDataJSON(); return route.fulfill({ json: { success: true, data: { cart: { items: [{ productId: camera, quantity: 1 }] } } } }); });
  await page.goto(`/products/${id}`);
  await expect(page.getByRole('link', { name: 'Order on WhatsApp', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Enquire about availability', exact: true }).click();
  await expect(page.getByRole('dialog').getByLabel('Description *', { exact: true })).toBeVisible();
  expect(added).toBeUndefined();
  await expect(page.locator('input[aria-label="Search products"]:visible').first()).toHaveAttribute('placeholder', 'Search cameras, brands & more…');
});

test('guests log in before enquiring and unavailable products are not stored in their cart', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'storefront');
  await page.route(`**/api/products/${id}`, route => route.fulfill({ json: { success: true, data: camera } }));
  await page.goto(`/products/${id}`);
  await expect(page.getByRole('link', { name: 'Order on WhatsApp', exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: 'Login to order', exact: true }).first().click();
  await expect(page).toHaveURL('/login');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('vinexus_guest_cart') || '[]'))).toEqual([]);
});
