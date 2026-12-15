import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
import { DEFAULT_TOP_LINE, TOP_LINE_EFFECTS } from '../../shared/topLine.js';
const defaults = DEFAULT_TOP_LINE;
async function setup(page, { saved = defaults, employee = null } = {}) {
  await mockApi(page); await seedBrowserSession(page, 'admin');
  const state = { saved: { ...saved }, writes: [], fail: false };
  if (employee) await page.route('**/api/admin/access/self', route => route.fulfill({ json: { success: true, data: { access: { role: 'admin', isEmployee: true, accessRoleActive: true, permissions: employee } } } }));
  await page.route('**/api/admin/cms/top-line', route => {
    if (route.request().method() === 'PUT') {
      state.writes.push(route.request().postDataJSON());
      if (state.fail) return route.fulfill({ status: 500, json: { success: false, message: 'Could not save announcement' } });
      state.saved = route.request().postDataJSON();
    }
    return route.fulfill({ json: { success: true, data: { topLine: state.saved } } });
  });
  await page.route('**/api/content/website-settings', route => route.fulfill({ json: { success: true, data: { settings: { topLine: state.saved } } } }));
  return state;
}

test('sidebar editor saves text and movement, previews it, and persists after reload', async ({ page }, testInfo) => {
  const state = await setup(page); await page.goto('/admin/dashboard');
  await page.getByRole('link', { name: 'Top Line', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Top Line', exact: true })).toBeVisible();
  await page.getByRole('switch', { name: 'Use custom top-line text' }).check();
  await page.getByLabel('Top-line text', { exact: true }).fill('Welcome to ViNexus — Special offers ₹100');
  await page.getByLabel('Text movement', { exact: true }).selectOption('scroll');
  const preview = page.getByRole('region', { name: 'Top line announcement', exact: true });
  await expect(preview.locator('.top-line-announcement__text')).toHaveCSS('animation-name', 'top-line-sideways');
  await expect(preview.getByRole('button', { name: /Pause top line|Resume top line/ })).toHaveCount(0);
  await page.getByLabel('Dot animation preset', { exact: true }).selectOption('water-drops');
  await page.getByLabel('Text speed', { exact: true }).selectOption('slow');
  await page.getByLabel('Effect speed', { exact: true }).selectOption('fast');
  await page.getByLabel('Dot density', { exact: true }).selectOption('dense');
  await expect(preview.locator('.top-line-dots i')).toHaveCount(40);
  await expect(preview.getByText('You are not logged in.', { exact: true })).toBeVisible();
  await page.getByLabel('Announcement text color', { exact: true }).evaluate(input => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '#123456');
    input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.getByLabel('Font size (px)', { exact: true }).selectOption('18');
  await expect(preview.locator('.top-line-announcement__text')).toHaveCSS('font-size', '18px');
  await page.getByLabel('Font weight', { exact: true }).selectOption('bold');
  await page.getByLabel('Font style', { exact: true }).selectOption('italic');
  await page.getByLabel('Font family', { exact: true }).selectOption('serif');
  await page.getByRole('checkbox', { name: 'Underline text', exact: true }).check();
  await expect(preview.locator('.top-line-announcement__text')).toHaveCSS('font-weight', '700');
  await expect(preview.locator('.top-line-announcement__text')).toHaveCSS('font-style', 'italic');
  await expect(preview.locator('.top-line-announcement__copy').first()).toHaveCSS('text-decoration-line', 'underline');
  await page.getByLabel('Text intensity (%)', { exact: true }).press('End');
  await page.getByLabel('Text intensity (%)', { exact: true }).press('ArrowLeft');
  await expect(preview.locator('.top-line-announcement__text')).toHaveCSS('color', 'rgb(18, 52, 86)');
  await expect(preview.locator('.top-line-announcement__text')).toHaveCSS('opacity', '0.99');

  await page.getByRole('button', { name: 'Save top line', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Top line saved.');
  expect(state.saved).toEqual({ ...defaults, enabled: true, text: 'Welcome to ViNexus — Special offers ₹100', animation: 'scroll', textColor: '#123456', textIntensity: 99, fontSize: 18, fontWeight: 'bold', fontStyle: 'italic', fontFamily: 'serif', underline: true, textSpeed: 'slow', effect: 'water-drops', effectSpeed: 'fast', effectDensity: 'dense' });
  await page.reload(); await expect(page.getByLabel('Top-line text', { exact: true })).toHaveValue(state.saved.text);
  await expect(page.getByLabel('Text movement', { exact: true })).toHaveValue('scroll');
  await expect(page.getByLabel('Dot animation preset', { exact: true })).toHaveValue('water-drops');
  await expect(page.getByLabel('Effect speed', { exact: true })).toHaveValue('fast');
  await expect(page.getByLabel('Announcement text color', { exact: true })).toHaveValue('#123456');
  await expect(page.getByLabel('Text intensity (%)', { exact: true })).toHaveValue('99');
  await expect(page.getByLabel('Font size (px)', { exact: true })).toHaveValue('18');
  await expect(page.getByLabel('Font weight', { exact: true })).toHaveValue('bold');
  await expect(page.getByLabel('Font style', { exact: true })).toHaveValue('italic');
  await expect(page.getByLabel('Font family', { exact: true })).toHaveValue('serif');
  await expect(page.getByRole('checkbox', { name: 'Underline text', exact: true })).toBeChecked();
  await page.getByLabel('Text movement', { exact: true }).selectOption('static');
  await expect(preview.locator('.top-line-announcement__text')).toHaveCSS('animation-name', 'none');
  await page.screenshot({ path: testInfo.outputPath('top-line-editor.png'), fullPage: true });
});

test('storefront shows custom text for guests and customers and respects reduced motion on mobile', async ({ page }, testInfo) => {
  const text = 'Today’s offers ₹100 · '.repeat(15);
  const state = await setup(page, { saved: { ...defaults, enabled: true, text, animation: 'scroll', effect: 'rain' } });
  await page.goto('/');
  const bar = page.getByRole('region', { name: 'Top line announcement', exact: true });
  await expect(bar.locator('.top-line-announcement__copy').first()).toHaveText(text);
  await expect(bar.locator('.top-line-announcement__copy').last()).toHaveAttribute('aria-hidden', 'true');
  expect(await bar.locator('.top-line-announcement__copy').first().evaluate(element => {
    const range = document.createRange(); range.selectNodeContents(element);
    const text = range.getBoundingClientRect(), viewport = element.closest('.top-line-announcement__viewport').getBoundingClientRect();
    return text.right > viewport.left && text.left < viewport.right;
  })).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('top-line-storefront.png'), fullPage: false });
  await expect(page.getByText('You are not logged in.', { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(bar.locator('.top-line-announcement__text')).toHaveCSS('animation-name', 'none');
  await expect(bar.getByRole('button', { name: /Pause top line|Resume top line/ })).toHaveCount(0);
  await expect(bar.locator('.top-line-dots')).toBeHidden();
  state.saved = { enabled: true, text: 'Still message for everyone', animation: 'static' };
  await seedBrowserSession(page, 'account'); await page.reload();
  await expect(bar.locator('.top-line-announcement__viewport')).toHaveText('Still message for everyone');
  await expect(bar.locator('.top-line-announcement__status')).toContainText('Welcome back,');
  await expect(bar.locator('.top-line-announcement__status')).toContainText('E2E Customer');
  await expect(bar.locator('.top-line-announcement__text')).toHaveCSS('animation-name', 'none');
});

test('disabled custom text restores login status and announcement content is always plain text', async ({ page }) => {
  const state = await setup(page); await page.goto('/');
  await expect(page.getByText('You are not logged in.', { exact: true })).toBeVisible();
  state.saved = { enabled: true, text: '<img src=x onerror="window.topLineInjected=true">', animation: 'static' };
  await page.reload();
  const bar = page.getByRole('region', { name: 'Top line announcement', exact: true });
  await expect(bar.locator('.top-line-announcement__viewport')).toHaveText(state.saved.text);
  await expect(bar.getByText('You are not logged in.', { exact: true })).toBeVisible();
  await expect(bar.locator('img')).toHaveCount(0);
  expect(await page.evaluate(() => window.topLineInjected)).toBeUndefined();
});

test('failed saves retain the text and allow retry; top-line-only read permission cannot edit', async ({ page }) => {
  const state = await setup(page); await page.goto('/admin/cms/top-line');
  await page.getByLabel('Top-line text', { exact: true }).fill('Keep my message'); state.fail = true;
  await page.getByRole('button', { name: 'Save top line', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Could not save announcement');
  await expect(page.getByLabel('Top-line text', { exact: true })).toHaveValue('Keep my message');
  state.fail = false; await page.getByRole('button', { name: 'Save top line', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Top line saved.');
  await setup(page, { saved: state.saved, employee: { 'top-line': { read: true, write: false } } });
  await page.reload(); await expect(page.getByRole('button', { name: 'Save top line', exact: true })).toBeDisabled();
  await expect(page.getByLabel('Top-line text', { exact: true })).toBeDisabled();
  await expect(page.getByRole('link', { name: 'Top Line', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Website / SEO Settings', exact: true })).toHaveCount(0);
});

test('top line preserves desktop columns, stacks readable mobile messages and uses monochrome dots', async ({ page }, testInfo) => {
  const state = await setup(page, { saved: { ...defaults, enabled: true, text: 'Our customer message', animation: 'scroll', effect: 'floating-dots' } });
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 844 }); await page.goto('/');
    const bar = page.getByRole('region', { name: 'Top line announcement', exact: true });
    await expect(bar.locator('.top-line-dots i')).toHaveCount(24);
    const effectBounds = await bar.locator('.top-line-dots').boundingBox(), barBounds = await bar.boundingBox();
    expect(Math.abs(effectBounds.width - barBounds.width)).toBeLessThan(1);
    expect(Math.abs(effectBounds.x - barBounds.x)).toBeLessThan(1);
    expect(effectBounds.height).toBeGreaterThanOrEqual(barBounds.height - 1);
    await expect(bar.locator(':scope > .top-line-dots')).toHaveCount(1);
    const bounds = await bar.evaluate(element => ({ full: element.getBoundingClientRect().width, height: element.getBoundingClientRect().height, status: element.querySelector('.top-line-announcement__status').getBoundingClientRect().width, custom: element.querySelector('.top-line-announcement__custom').getBoundingClientRect().width }));
    if(width >= 640) { expect(Math.abs(bounds.status * 3 - bounds.full)).toBeLessThan(2);expect(Math.abs(bounds.custom - bounds.status * 2)).toBeLessThan(2); }
    else { expect(Math.abs(bounds.status - bounds.full)).toBeLessThan(2);expect(Math.abs(bounds.custom - bounds.full)).toBeLessThan(2); }
    expect(bounds.height).toBeGreaterThanOrEqual(40); expect(bounds.height).toBeLessThanOrEqual(110);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(await bar.locator('.top-line-dots i').evaluateAll(dots => [...new Set(dots.map(dot => getComputedStyle(dot).backgroundColor))].sort())).toEqual(['rgb(0, 0, 0)', 'rgb(255, 255, 255)']);
    await page.screenshot({ path: testInfo.outputPath(`top-line-split-${width}.png`), fullPage: false });
  }
  for (const preset of TOP_LINE_EFFECTS.filter(preset => preset.value !== 'none')) {
    state.saved = { ...state.saved, effect: preset.value };
    await page.reload(); await expect(page.locator('.top-line-dots')).toHaveAttribute('data-effect', preset.value);
    expect(await page.locator('.top-line-dots i').first().evaluate(dot => getComputedStyle(dot).animationName)).not.toBe('none');
  }
});


test('custom color and intensity apply to the message while the generic status stays readable', async ({ page }) => {
  const state = await setup(page, { saved: { ...defaults, enabled: true, text: 'Adjusted message', effect: 'rain', textColor: '#224466', textIntensity: 35, fontSize: 20, fontWeight: 'bold', fontStyle: 'italic', fontFamily: 'serif', underline: true } });
  await page.goto('/');
  const bar = page.getByRole('region', { name: 'Top line announcement', exact: true });
  await expect(bar.locator('.top-line-announcement__text')).toHaveCSS('color', 'rgb(34, 68, 102)');
  await expect(bar.locator('.top-line-announcement__text')).toHaveCSS('opacity', '0.35');
  await expect(bar.locator('.top-line-announcement__text')).toHaveCSS('font-size', '20px');
  await expect(bar.locator('.top-line-announcement__text')).toHaveCSS('font-weight', '700');
  await expect(bar.locator('.top-line-announcement__text')).toHaveCSS('font-style', 'italic');
  await expect(bar.locator('.top-line-announcement__text')).toHaveCSS('text-decoration-line', 'underline');
  expect(await bar.locator('.top-line-announcement__text').evaluate(element => getComputedStyle(element).fontFamily)).toContain('Georgia');
  await expect(bar.locator('.top-line-announcement__status')).toHaveCSS('opacity', '1');
  await expect(bar.getByText('You are not logged in.', { exact: true })).toBeVisible();
  state.saved = { ...state.saved, textColor: '', textIntensity: 100, fontWeight: 'regular', fontStyle: 'normal', fontFamily: 'theme', underline: false }; await page.reload();
  await expect(bar.locator('.top-line-announcement__text')).toHaveCSS('color', 'rgb(107, 114, 128)');
  await expect(bar.locator('.top-line-announcement__text')).toHaveCSS('opacity', '1');
  await expect(bar.locator('.top-line-announcement__text')).toHaveCSS('font-weight', '400');
  await expect(bar.locator('.top-line-announcement__text')).toHaveCSS('font-style', 'normal');
  await expect(bar.locator('.top-line-announcement__text')).toHaveCSS('text-decoration-line', 'none');
});

test('default welcome is centered without a divider until a custom announcement is enabled', async ({ page }, testInfo) => {
  const state = await setup(page); await seedBrowserSession(page, 'account'); await page.goto('/');
  const bar = page.getByRole('region', { name: 'Top line announcement', exact: true });
  const status = bar.locator('.top-line-announcement__status'), custom = bar.locator('.top-line-announcement__custom');
  for (const setting of [{ ...defaults }, { ...defaults, enabled: true, text: '   ' }, { ...defaults, enabled: false, text: 'Hidden message' }]) {
    state.saved = setting; await page.reload();
    await expect(status).toContainText('Welcome back,'); await expect(custom).toBeHidden();
    await expect(status).toHaveCSS('border-right-width', '0px');
    const outer = await bar.boundingBox(), inner = await status.boundingBox();
    expect(Math.abs(inner.width - outer.width)).toBeLessThan(2);
    expect(Math.abs(inner.x + inner.width / 2 - outer.x - outer.width / 2)).toBeLessThan(2);
  }
  await bar.screenshot({ path: testInfo.outputPath('default-centered.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(custom).toBeHidden(); await expect(status).toHaveCSS('border-right-width', '0px');
  state.saved = { ...defaults, enabled: true, text: 'Custom announcement' }; await page.reload();
  await expect(custom).toBeVisible(); await expect(status).toHaveCSS('border-right-width', '0px');
  expect(Math.abs((await status.boundingBox()).width - (await bar.boundingBox()).width)).toBeLessThan(2);
});
