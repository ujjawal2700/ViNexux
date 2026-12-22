import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';

const openRegistration = async page => {
  await mockApi(page); await seedBrowserSession(page, 'storefront');
  await page.route('https://tile.openstreetmap.org/**', route => route.abort());
  await page.goto('/register');
  await page.getByRole('button', { name: 'Dealer / B2B', exact: true }).click();
};
const selectState = async (page, name) => {
  await page.getByRole('combobox', { name: 'State', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search states...' }).fill(name);
  await page.getByRole('option', { name, exact: true }).click();
};
const fillDealerRegistration = async page => {
  for (const [placeholder, value] of [['Full Name of Proprietor / Authorized Person', 'Test Dealer'], ['Business / Trade Registered Name', 'Test Company'], ['Official Email Address', 'dealer@example.test'], ['10-digit Indian Mobile Number', '9876543210'], ['10-digit WhatsApp Number', '9876543210'], ['15-character GSTIN', '08ABCDE1234F1Z5'], ['10-character PAN', 'ABCDE1234F'], ['Shop / Office No, Building, Street, Area', 'Business Road'], ['6-digit Pincode', '312001']]) {
    await page.getByPlaceholder(placeholder, { exact: true }).fill(value);
  }
  await page.locator('select').selectOption('Proprietorship');
  for (const label of ['GST Certificate (Photo or PDF)']) await page.getByLabel(label, { exact: false }).setInputFiles({ name: 'document.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 fixture') });
  await selectState(page, 'Rajasthan');
  await page.getByRole('combobox', { name: 'City', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search cities...' }).fill('chittorgarh');
  await page.getByRole('option', { name: 'Chittorgarh', exact: true }).click();
  await page.getByLabel('Latitude', { exact: false }).fill('24.88');
  await page.getByLabel('Longitude', { exact: false }).fill('74.63');
  await page.getByRole('checkbox', { name: /I accept the Terms & Conditions and Privacy Policy/ }).check();
};
for (const width of [1280, 390]) {
  test(`Rajasthan finds Chittorgarh and the dropdown stays above the map at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await openRegistration(page);
    const loaded = page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/data/india-places/rajasthan.json'));
    await selectState(page, 'Rajasthan'); await loaded;
    await page.getByRole('combobox', { name: 'City', exact: true }).click();
    await page.getByRole('searchbox', { name: 'Search cities...' }).fill('chittorgarh');
    const option = page.getByRole('option', { name: 'Chittorgarh', exact: true });
    await expect(option).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('rajasthan-city-dropdown.png') });
    expect(await option.evaluate(el => { const r = el.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('[role="option"]') === el; })).toBe(true);
    await option.click();
    await expect(page.getByRole('combobox', { name: 'City', exact: true })).toHaveText('Chittorgarh');
    await page.getByRole('combobox', { name: 'City', exact: true }).click();
    await page.getByRole('searchbox', { name: 'Search cities...' }).fill('Rawatbhata');
    await page.getByRole('option', { name: 'Rawatbhata', exact: true }).click();
    await expect(page.getByRole('combobox', { name: 'City', exact: true })).toHaveText('Rawatbhata');
    await page.getByRole('combobox', { name: 'City', exact: true }).click();
    await page.getByRole('searchbox', { name: 'Search cities...' }).fill('Chittaurgarh');
    await expect(page.getByRole('option', { name: 'Chittorgarh', exact: true })).toBeVisible();
    await page.getByRole('option', { name: 'Chittorgarh', exact: true }).click();
    await selectState(page, 'Gujarat');
    await expect(page.getByRole('combobox', { name: 'City', exact: true })).toHaveText('Select City *');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('rural or unlisted names cannot be added when city data is unavailable', async ({ page }) => {
  await openRegistration(page);
  await page.route('**/data/india-places/rajasthan.json*', route => route.fulfill({ status: 503, body: '' }));
  await selectState(page, 'Rajasthan');
  await page.getByRole('combobox', { name: 'City', exact: true }).click();
  const search = page.getByRole('searchbox', { name: 'Search cities...' });
  await search.fill('Rural Settlement');
  await expect(page.getByRole('listbox', { name: 'City', exact: true }).getByRole('option')).toHaveCount(0);
  await expect(page.getByText('No matching city in this state.')).toBeVisible();
  await search.press('Enter');
  await expect(page.getByRole('combobox', { name: 'City', exact: true })).toHaveText('Select City *');
});

for (const width of [1280, 390]) test(`dealer signup preserves details on failure and opens OTP without reloading at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await openRegistration(page);
  let documentNavigations = 0;
  page.on('framenavigated', frame => { if (frame === page.mainFrame()) documentNavigations++; });
  let submitted;
  let sendAttempts = 0;
  await page.route('**/api/auth/send-otp', async route => {
    sendAttempts++;
    await new Promise(resolve => setTimeout(resolve, 400));
    return route.fulfill(sendAttempts === 1 ? { status: 503, json: { success: false, message: 'SMS temporarily unavailable. Please retry.' } } : { json: { success: true, data: {} } });
  });
  let verificationAttempts = 0, refreshAttempts = 0;
  await page.route('**/api/auth/refresh-token', route => { refreshAttempts++; return route.fulfill({ status: 401, json: { success: false } }); });
  await page.route('**/api/auth/verify-signup-otp', route => {
    verificationAttempts++;
    return route.fulfill(verificationAttempts === 1 ? { status: 401, json: { success: false, message: 'Registration code rejected' } } : { json: { success: true, data: {} } });
  });
  await page.route('**/api/auth/signup', route => {
    submitted = route.request().postDataJSON();
    return route.fulfill({ status: 401, json: { success: false, message: 'Captured test registration' } });
  });
  await fillDealerRegistration(page);
  const create = page.getByRole('button', { name: 'Create Account & Submit KYC' });
  await create.click();
  await expect(page.getByRole('alert')).toContainText('SMS temporarily unavailable');
  await expect(page.getByRole('alert')).toBeInViewport();
  await expect(page.getByPlaceholder('Full Name of Proprietor / Authorized Person')).toHaveValue('Test Dealer');
  await expect(page.getByText('document.pdf', { exact: true })).toBeVisible();
  await create.click();
  await expect(page.getByRole('heading', { name: 'Verify your phone number' })).toBeVisible();
  const otp = page.getByRole('textbox', { name: /^OTP digit/ });
  await expect(otp.first()).toBeInViewport();
  await expect(otp.first()).toBeFocused();
  await page.getByRole('button', { name: 'Edit details', exact: true }).click();
  await expect(page.getByPlaceholder('Official Email Address')).toHaveValue('dealer@example.test');
  await expect(page.getByText('document.pdf', { exact: true })).toBeVisible();
  await create.click();
  await expect(otp.first()).toBeFocused();
  for (let i = 0; i < 6; i++) await otp.nth(i).fill(String(i + 1));
  // An old stored session must not make public registration errors trigger
  // silent session refresh or replace the registration error/state.
  await page.evaluate(() => localStorage.setItem('vinexus_refresh_token', 'stale-registration-session'));
  const verify = page.getByRole('button', { name: 'Verify & Submit KYC' });
  await verify.click();
  await expect(page.getByRole('alert')).toContainText('Registration code rejected');
  await expect(otp.first()).toHaveValue('1');
  await verify.click();
  await expect(page.getByRole('alert')).toContainText('Captured test registration');
  expect(refreshAttempts).toBe(0);
  await expect.poll(() => submitted?.city).toBe('Chittorgarh');
  expect(submitted.state).toBe('Rajasthan');
  expect(documentNavigations).toBe(0);
  await expect(page).toHaveURL('/register');
  expect(submitted.aadhaarNumber).toBeUndefined();
  expect(submitted.documents?.aadhaarFront).toBeUndefined();
  expect(submitted.documents?.aadhaarBack).toBeUndefined();
});

test('Rajasthan suggestions exclude numbered settlements and reject another state dataset', async ({ page }) => {
  await openRegistration(page);
  await page.route('**/data/india-places/rajasthan.json*', route => route.fulfill({ json: { state: 'Maharashtra', names: ['Mumbai'], aliases: {} } }));
  await selectState(page, 'Rajasthan');
  await expect(page.getByText('Full city list is unavailable.', { exact: false })).toBeVisible();
  await page.getByRole('combobox', { name: 'City', exact: true }).click();
  await expect(page.getByRole('option', { name: 'Chittorgarh', exact: true })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Mumbai', exact: true })).toHaveCount(0);
  for (const name of ['1 Arm (Surjanwali)', '11 Arm', '1A', '2A']) await expect(page.getByRole('option', { name, exact: true })).toHaveCount(0);
});

test('late Rajasthan response cannot replace Maharashtra city suggestions', async ({ page }) => {
  await openRegistration(page);
  let signalArrival, releaseResponse;
  const arrived = new Promise(resolve => { signalArrival = resolve; });
  const release = new Promise(resolve => { releaseResponse = resolve; });
  await page.route('**/data/india-places/rajasthan.json*', async route => {
    const response = await route.fetch(); signalArrival();
    await release; await route.fulfill({ response });
  });
  await selectState(page, 'Rajasthan'); await arrived;
  await selectState(page, 'Maharashtra');
  const late = page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/data/india-places/rajasthan.json'));
  releaseResponse(); await late;
  await page.getByRole('combobox', { name: 'City', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search cities...' }).fill('Mumbai');
  await expect(page.getByRole('option', { name: 'Mumbai', exact: true })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search cities...' }).fill('Chittorgarh');
  await expect(page.getByRole('option', { name: 'Chittorgarh', exact: true })).toHaveCount(0);
});

for (const width of [1280, 390]) for (const role of ['customer', 'dealer']) for (const field of ['phone', 'email']) {
  test(`${role} duplicate ${field} is highlighted before OTP and clears on edit at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await openRegistration(page);
    if (role === 'dealer') await fillDealerRegistration(page);
    else {
      await page.getByRole('button', { name: 'Customer', exact: true }).click();
      await page.getByPlaceholder('Your Full Name').fill('Test Customer');
      await page.getByPlaceholder('you@example.com').fill('buyer@example.test');
      await page.getByPlaceholder('10-digit Mobile number').fill('9876543210');
      await page.getByRole('checkbox', { name: /I accept the Terms/ }).check();
    }
    let calls = 0;
    await page.route('**/api/auth/send-otp', route => {
      calls++;
      expect(route.request().postDataJSON().email).toBe(calls > 1 && field === 'email' ? 'updated@example.test' : role === 'dealer' ? 'dealer@example.test' : 'buyer@example.test');
      return route.fulfill(calls === 1 ? { status: 409, json: { success: false, message: `An account with this ${field} already exists.`, error: { code: 'SIGNUP_CONTACT_EXISTS', details: [{ path: field, message: `This ${field} is already registered. Please sign in.` }] } } } : { json: { success: true, data: {} } });
    });
    const create = page.getByRole('button', { name: role === 'dealer' ? 'Create Account & Submit KYC' : 'Create Account', exact: true });
    await create.click();
    const input = page.locator(`.auth-register-form input[name="${field}"]`);
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(input).toBeFocused(); await expect(input).toBeInViewport();
    await expect(input).toHaveCSS('border-top-color', 'rgb(220, 53, 79)');
    await expect(input).toHaveCSS('animation-name', 'auth-field-shake');
    await expect(page.getByRole('heading', { name: 'Verify your phone number' })).toHaveCount(0);
    await expect(page.locator(`#signup-${field}-error`)).toContainText('already registered');
    expect(calls).toBe(1);
    await input.fill(field === 'email' ? 'updated@example.test' : '9876543211');
    await expect(input).toHaveAttribute('aria-invalid', 'false');
    await create.click();
    await expect(page.getByRole('textbox', { name: 'OTP digit 1', exact: true })).toBeFocused();
    await expect(page.locator('.auth-heading')).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('registration-otp-layout.png') });
  });
}

for (const failUpload of [false, true]) test(`dealer uploads only after OTP and opens account confirmation (${failUpload ? 'upload retry' : 'success'})`, async ({ page }) => {
  await page.setViewportSize({ width: failUpload ? 390 : 1280, height: 900 });
  await openRegistration(page);
  const events = [];
  let verified = false;
  let releaseUpload;
  const uploadGate = new Promise(resolve => { releaseUpload = resolve; });
  await page.route('**/api/auth/send-otp', route => { events.push('request-otp'); return route.fulfill({ json: { success: true, data: {} } }); });
  await page.route('**/api/auth/verify-signup-otp', route => {
    events.push('verify-otp');
    const valid = route.request().postDataJSON().otp === '123456';
    verified = valid;
    return route.fulfill({ status: valid ? 200 : 400, json: { success: valid, message: 'Invalid registration code', data: {} } });
  });
  await page.route('**/api/auth/signup', route => {
    expect(verified).toBe(true); events.push('signup');
    return route.fulfill({ json: { success: true, data: { accessToken: 'verified-dealer-token', refreshToken: 'dealer-refresh', user: { _id: '507f1f77bcf86cd799439011', fullName: 'Test Dealer', companyName: 'Test Company', email: 'dealer@example.test', phone: '9876543210', role: 'dealer', isPhoneVerified: true, isEmailVerified: true } } } });
  });
  await page.route('**/api/dealers/kyc/documents', async route => {
    expect(verified).toBe(true); expect(route.request().headers().authorization).toBe('Bearer verified-dealer-token');
    events.push('upload'); await uploadGate;
    return route.fulfill({ status: failUpload ? 503 : 200, json: { success: !failUpload, data: {} } });
  });
  await fillDealerRegistration(page);
  expect(events).toEqual([]);
  await page.getByRole('button', { name: 'Create Account & Submit KYC' }).click();
  const digits = page.getByRole('textbox', { name: /^OTP digit/ });
  await digits.first().fill('111111');
  await page.getByRole('button', { name: 'Verify & Submit KYC' }).click();
  await expect(page.getByRole('alert')).toContainText('Invalid registration code');
  expect(events).toEqual(['request-otp', 'verify-otp']);
  await digits.first().fill('123456');
  await page.getByRole('button', { name: 'Verify & Submit KYC' }).click();
  await expect.poll(() => events.at(-1)).toBe('upload');
  await expect(page).toHaveURL('/register');
  await expect(digits.first()).toBeVisible();
  releaseUpload();
  await expect(page).toHaveURL('/account/profile');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Test Company');
  if (failUpload) {
    await expect(dialog).toContainText('couldn’t upload');
    await expect(dialog.getByRole('link', { name: 'Complete KYC' })).toHaveAttribute('href', '/account/kyc');
  } else {
    await expect(dialog).toContainText('within 24 hours');
    await expect(dialog).toContainText('Dealer prices will become available once your profile is approved');
  }
  await dialog.getByRole('button', { name: 'View my account' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL('/account/profile');
  expect(events).toEqual(['request-otp', 'verify-otp', 'verify-otp', 'signup', 'upload']);
});

for (const width of [1280, 390]) test(`dealer WhatsApp number can stay synced with mobile at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await openRegistration(page);
  const mobile = page.getByPlaceholder('10-digit Indian Mobile Number', { exact: true });
  const whatsapp = page.getByRole('textbox', { name: 'WhatsApp number', exact: true });
  const same = page.getByRole('checkbox', { name: 'Same as mobile number', exact: true });
  await same.check();
  await expect(whatsapp).toHaveValue('');
  await mobile.fill('9876543210');
  await expect(whatsapp).toHaveValue('9876543210');
  await expect(whatsapp).toHaveAttribute('readonly', '');
  await mobile.fill('9876543211');
  await expect(whatsapp).toHaveValue('9876543211');
  await same.uncheck();
  await expect(whatsapp).toHaveValue('9876543211');
  await whatsapp.fill('9876543212');
  await mobile.fill('9876543213');
  await expect(whatsapp).toHaveValue('9876543212');
  await same.check();
  await expect(whatsapp).toHaveValue('9876543213');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
