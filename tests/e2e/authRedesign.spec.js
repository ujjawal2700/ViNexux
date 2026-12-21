import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
const id='507f1f77bcf86cd799439011';
async function setup(page) {
  await mockApi(page); await seedBrowserSession(page,'storefront');
  await page.route('**/api/auth/send-otp',route=>route.fulfill({json:{success:true,data:{resendAvailableInSeconds:1}}}));
}
async function noOverflow(page) { expect(await page.locator('.auth-frame').evaluate(node=>node.scrollWidth<=node.clientWidth)).toBe(true); }
for(const width of [1440,390]) {
  for(const role of ['customer','dealer']) test(`${role} login and OTP redesigned at ${width}px`,async({page})=>{
    await page.setViewportSize({width,height:1000});await setup(page);let requests=[];
    await page.route('**/api/auth/verify-otp',route=>{requests.push(route.request().postDataJSON());return route.fulfill({status:400,json:{success:false,message:'Invalid or expired verification code'}});});
    await page.goto(`/login?role=${role}`);await expect(page.getByRole('heading',{name:'Sign in.',exact:true})).toBeVisible();
    await expect(page.getByLabel('Email ID or mobile number',{exact:true})).toHaveCSS('font-size','16px');
    await expect(page.getByRole('button',{name:'Get OTP & Login',exact:true})).toHaveCSS('font-size','16px');
    await page.getByLabel('Email ID or mobile number',{exact:true}).fill(`${role}@example.test`);
    await page.getByRole('button',{name:'Email',exact:true}).click();await expect(page.getByRole('button',{name:'Email',exact:true})).toHaveAttribute('aria-pressed','true');
    await noOverflow(page);await page.locator('.auth-scene').screenshot({path:test.info().outputPath('login.png')});
    await page.getByRole('button',{name:'Get OTP & Login',exact:true}).click();await expect(page).toHaveURL('/verify-otp');await expect(page.locator('[data-quotation-float]')).toHaveCount(0);
    await expect(page.getByRole('heading',{name:'Enter your code.',exact:true})).toBeVisible();await expect(page.getByText(`${role}@example.test`,{exact:true})).toBeVisible();
    const digits=page.getByRole('textbox',{name:/^OTP digit/});await expect(digits).toHaveCount(6);await expect(digits.first()).toHaveCSS('font-size',width<700?'28px':'30px');await digits.first().fill('123456');await expect(page.getByRole('alert')).toContainText('Invalid or expired');expect(requests).toHaveLength(1);
    await noOverflow(page);await page.locator('.auth-scene').screenshot({path:test.info().outputPath('otp.png')});
    await page.getByRole('button',{name:'Resend OTP',exact:true}).click();await expect(digits.first()).toHaveValue('');await expect(digits.first()).toBeFocused();
    await page.getByRole('button',{name:'Change Number',exact:true}).click();await expect(page.getByLabel('Email ID or mobile number',{exact:true})).toHaveValue(`${role}@example.test`);
  });
  test(`registration and shared OTP support customer and dealer at ${width}px`,async({page})=>{
    await page.setViewportSize({width,height:1000});await setup(page);
    await page.route('**/api/auth/verify-signup-otp',route=>route.fulfill({status:400,json:{success:false,message:'Invalid registration code'}}));
    await page.goto('/register?role=dealer');await expect(page.getByRole('button',{name:/Dealer \/ B2B/})).toHaveAttribute('aria-pressed','true');
    await expect(page.getByPlaceholder('15-character GSTIN')).toBeVisible();await expect(page.getByText('Aadhaar front photo',{exact:false})).toHaveCount(0);await expect(page.getByText('Aadhaar back photo',{exact:false})).toHaveCount(0);
    await noOverflow(page);await page.locator('.auth-scene').screenshot({path:test.info().outputPath('dealer-register.png')});
    await page.getByRole('button',{name:'Customer',exact:true}).click();await expect(page.getByPlaceholder('15-character GSTIN')).toHaveCount(0);
    await page.getByPlaceholder('Your Full Name').fill('Test Customer');await page.getByPlaceholder('you@example.com').fill('buyer@example.test');await page.getByPlaceholder('10-digit Mobile number').fill('9876543210');await page.getByRole('checkbox',{name:/I accept the Terms/}).check();
    await noOverflow(page);await page.locator('.auth-scene').screenshot({path:test.info().outputPath('customer-register.png')});
    await page.getByRole('button',{name:'Create Account',exact:true}).click();await expect(page.getByRole('heading',{name:'Verify your mobile.',exact:true})).toBeVisible();
    await expect(page.locator('.auth-progress [aria-current="step"]')).toContainText('Verify mobile');
    const digits=page.getByRole('textbox',{name:/^OTP digit/});await digits.first().fill('123456');await expect(digits.nth(5)).toHaveValue('6');await page.getByRole('button',{name:'Verify & Create Account',exact:true}).click();await expect(page.getByRole('alert')).toContainText('Invalid registration code');
    await page.locator('.auth-scene').screenshot({path:test.info().outputPath('register-otp.png')});await noOverflow(page);
    await page.getByRole('button',{name:'Edit details',exact:true}).click();await expect(page.getByPlaceholder('Your Full Name')).toHaveValue('Test Customer');
  });
  test(`admin login uses the shared design at ${width}px`,async({page})=>{
    await page.setViewportSize({width,height:1000});await setup(page);await page.goto('/admin/login');await expect(page.getByRole('heading',{name:'Administrator sign in.',exact:true})).toBeVisible();
    await page.getByLabel('Administrator Email / Phone',{exact:true}).fill('admin@example.test');await page.getByLabel('Administrator Password',{exact:true}).fill('Password123!');await page.getByRole('checkbox',{name:'Show password',exact:true}).check();await expect(page.getByLabel('Administrator Password',{exact:true})).toHaveAttribute('type','text');
    await page.locator('.auth-scene').screenshot({path:test.info().outputPath('admin-login.png')});await noOverflow(page);await page.getByRole('button',{name:'Request Admin OTP',exact:true}).click();await expect(page).toHaveURL('/admin/verify-otp');await expect(page.getByText('Administrator access',{exact:true})).toBeVisible();
  });
}
for (const portal of ['customer','admin']) test(`${portal} password recovery follows the account design`,async({page})=>{
  await page.setViewportSize({width:390,height:900});await setup(page);
  const prefix=portal==='admin'?'/admin':'';
  let passwordRequest;
  await page.route('**/api/auth/verify-reset-otp',route=>route.fulfill({json:{success:true,data:{resetToken:'test-reset-ticket'}}}));
  await page.route('**/api/auth/reset-password',route=>{passwordRequest=route.request().postDataJSON();return route.fulfill({json:{success:true,data:{}}});});
  await page.goto(`${prefix}/forgot-password`);
  await page.getByLabel('Email address or phone',{exact:true}).fill('buyer@example.test');
  await page.getByRole('button',{name:'Send verification code',exact:true}).click();
  await expect(page).toHaveURL(`${prefix}/reset-password`);
  await expect(page.getByRole('heading',{name:'Enter your code.',exact:true})).toBeVisible();
  await noOverflow(page);await page.getByRole('textbox',{name:'OTP digit 1',exact:true}).fill('123456');
  await page.getByRole('button',{name:'Verify code',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Set a new password.',exact:true})).toBeVisible();
  await page.getByLabel('New password',{exact:true}).fill('NewPassword123!');await page.getByLabel('Confirm new password',{exact:true}).fill('NewPassword123!');
  await page.getByRole('button',{name:'Reset password',exact:true}).click();
  await expect(page).toHaveURL(`${prefix}/login`);expect(passwordRequest).toEqual({resetToken:'test-reset-ticket',newPassword:'NewPassword123!'});
});
