import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
import { mockPopulatedStore } from './storefrontFixture.js';
import { THEME_PRESETS, presetConfig, sceneMoment, themePalette } from '../../shared/seasonalThemes.js';
const id = '507f1f77bcf86cd799439011';
const rgb = hex => `rgb(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
const none = { id: null, name: 'Store default', config: null, source: 'default', nextChangeAt: null };
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jY9kAAAAASUVORK5CYII=', 'base64');
const showTheme = (page, config) => page.route('**/api/content/theme', route => route.fulfill({ json: { success: true, data: { theme: { id, name: 'Festival', config, nextChangeAt: null } } } }));
// A small in-memory copy of the theme API: drafts, apply, schedule, turn off, delete.
async function mockThemes(page, initial = []) {
  const state = { themes: initial, active: none, calls: [] };
  await page.route(url => url.pathname.startsWith('/api/admin/cms/themes'), async route => {
    const request = route.request(), [key, action, slot] = new URL(request.url()).pathname.split('/themes')[1].split('/').filter(Boolean), method = request.method();
    const body = slot || key === 'animations' ? {} : request.postDataJSON() || {}, theme = state.themes.find(item => item._id === key); state.calls.push([method, key, action, slot].filter(Boolean).join(' '));
    let data = {};
    if (!key) { if (method === 'POST') { const created = { ...body, _id: id, revision: 0, history: [] }; state.themes.push(created); data = { theme: created }; } else data = { themes: state.themes, active: state.active }; }
    else if (key === 'turn-off') { state.active = none; data = { active: none }; }
    else if (key === 'animations') { state.animations = [...(state.animations || []), request.postData()]; data = { animation: { id: 'a'.repeat(64) } }; }
    else if (slot) data = { asset: { url: `/uploads/${slot}.png`, publicId: `themes/${slot}` } };
    else if (action) { Object.assign(theme, { published: structuredClone(theme.draft), publishedAt: new Date().toISOString(), publishedSchedule: theme.schedule, revision: theme.revision + 1 }); if (action === 'apply') state.active = { id: key, name: theme.name, config: theme.published, source: 'manual', nextChangeAt: null }; data = { theme, active: state.active }; }
    else { if (method === 'PUT') Object.assign(theme, body, { revision: theme.revision + 1 }); if (method === 'DELETE') state.themes = state.themes.filter(item => item !== theme); data = { theme }; }
    await route.fulfill({ json: { success: true, data } });
  });
  await page.route('**/api/content/theme', route => route.fulfill({ json: { success: true, data: { theme: state.active } } }));
  await page.route('**/uploads/*.png', route => route.fulfill({ contentType: 'image/png', body: png }));
  return state;
}
const fits = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

for (const key of Object.keys(THEME_PRESETS)) test(`${key} dresses the live storefront in light and dark, with no top line`, async ({ page }, testInfo) => {
  test.slow();
  await mockApi(page); await mockPopulatedStore(page); await showTheme(page, presetConfig(key));
  for (const [scheme, width] of [['light', 1440], ['dark', 1440], ['light', 390]]) {
    await page.setViewportSize({ width, height: 1000 }); await page.emulateMedia({ colorScheme: scheme }); await page.goto('/');
    const palette = themePalette(THEME_PRESETS[key].colors, scheme === 'dark');
    await expect(page.locator('html')).toHaveAttribute('data-season', key);
    await expect(page.locator('.storefront-theme > main')).toHaveCSS('background-color', rgb(palette.background));
    if (width === 1440) await expect(page.locator('nav.catalog-navigation')).toHaveCSS('background-color', rgb(palette.action));
    await expect(page.locator('.store-footer')).toHaveCSS('background-color', rgb(palette.footer));
    await expect(page.locator('.storefront-billboard-row .season-bottom, .storefront-header .season-bottom, .theme-announcement')).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath(`${key}-${scheme}-${width}-top.png`) });
    if (key === 'custom') { await expect(page.locator('.season-bottom')).toHaveCount(0); continue; }
    const line = page.locator('main > .season-bottom'); await line.scrollIntoViewIfNeeded(); await expect(line).toHaveCSS('background-image', new RegExp(`/season/${key}/bottom.svg`));
    const [bottom, footer] = [await line.boundingBox(), await page.locator('.store-footer').boundingBox()];
    expect(Math.abs(bottom.y + bottom.height - footer.y)).toBeLessThan(2);
    await page.screenshot({ path: testInfo.outputPath(`${key}-${scheme}-${width}-bottom.png`) });
    expect(await fits(page)).toBe(true);
  }
});
test('the theme covers every storefront page, its dialogs and drawers, but never the admin panel', async ({ page }) => {
  await mockApi(page); await mockPopulatedStore(page); await seedBrowserSession(page, 'admin'); await showTheme(page, presetConfig('eid'));
  const palette = themePalette(THEME_PRESETS.eid.colors);
  for (const path of ['/products', '/brands', '/offers', '/cart']) { await page.goto(path); await expect(page.locator('html')).toHaveAttribute('data-season', 'eid'); await expect(page.locator('.season-bottom')).toHaveCount(1); }
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto('/'); await page.getByRole('button', { name: /menu/i }).first().click();
  expect(await page.locator('.storefront-theme.fixed').first().evaluate(element => getComputedStyle(element).getPropertyValue('--store-primary').trim())).toBe(palette.primary);
  await page.goto('/admin/dashboard'); await expect(page.locator('.admin-panel')).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-season'); await expect(page.locator('style[data-season-styles]')).toHaveCount(0);
});
test('the store stays on its normal look when the theme service fails or an old design is returned', async ({ page }) => {
  await mockApi(page); await page.route('**/api/content/theme', route => route.fulfill({ status: 500, json: {} }));
  await page.goto('/products'); await expect(page.locator('.storefront-header')).toBeVisible(); await expect(page.locator('html')).not.toHaveAttribute('data-season');
  await showTheme(page, { colors: { primary: '#123456' }, decoration: 'diyas' }); await page.reload(); await expect(page.locator('.storefront-header')).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-season'); await expect(page.locator('.season-bottom,.season-effect')).toHaveCount(0);
});
test('each movement shows, never catches clicks, replaces the snowfall and respects reduced motion', async ({ page }) => {
  await mockApi(page); const config = presetConfig('diwali');
  await page.route('**/api/content/theme', route => route.fulfill({ json: { success: true, data: { theme: { id, name: 'x', config } } } }));
  for (const effect of ['sparks', 'petals', 'confetti', 'stars', 'powder', 'lanterns']) {
    config.design.effect = effect; await page.goto('/products');
    const layer = page.locator(`[data-season-effect=${effect}]`); await expect(layer).toBeVisible(); await expect(layer).toHaveCSS('pointer-events', 'none'); await expect(page.locator('[data-storefront-snowfall]')).toHaveCount(0);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' }); await expect(page.locator('.season-effect')).toBeHidden(); await page.emulateMedia({ reducedMotion: null });
  config.design.effect = 'snow'; await page.goto('/products'); await expect(page.locator('[data-storefront-snowfall] canvas')).toHaveCount(1);
  config.design.effect = 'none'; await page.goto('/products'); await expect(page.locator('html')).toHaveAttribute('data-season', 'diwali'); await expect(page.locator('[data-storefront-snowfall],.season-effect')).toHaveCount(0);
});
test('admin designs a theme with live preview, saves, applies, sees it on the store and turns it off', async ({ page }, testInfo) => {
  await mockApi(page); await mockPopulatedStore(page); await seedBrowserSession(page, 'admin'); const state = await mockThemes(page);
  await page.setViewportSize({ width: 1440, height: 1000 }); await page.goto('/admin/cms/themes');
  await expect(page.getByRole('heading', { name: 'Normal store look' })).toBeVisible(); await expect(page.locator('.season-design')).toHaveCount(8);
  await page.screenshot({ path: testInfo.outputPath('gallery.png'), fullPage: true });
  await page.getByRole('link', { name: 'Use the Diwali design' }).click();
  const preview = page.frameLocator('iframe[title="Theme preview"]');
  await expect(preview.locator('html')).toHaveAttribute('data-season', 'diwali');
  await page.getByRole('button', { name: 'Use Christmas' }).click(); await expect(preview.locator('html')).toHaveAttribute('data-season', 'christmas'); await expect(page.getByLabel('Theme name')).toHaveValue('Christmas theme');
  await page.getByLabel('Main colour').fill('#224488'); await expect(preview.locator('nav.catalog-navigation')).toHaveCSS('background-color', 'rgb(34, 68, 136)');
  await page.getByRole('button', { name: 'Reset colours' }).click(); await expect(preview.locator('nav.catalog-navigation')).toHaveCSS('background-color', rgb(themePalette(THEME_PRESETS.christmas.colors).action));
  await page.getByRole('button', { name: 'Soft tint' }).click(); await expect(preview.locator('html')).toHaveAttribute('data-season-navigation', 'soft');
  await page.getByRole('button', { name: 'Round', exact: true }).click(); await expect(preview.locator('.theme-product-card').first()).toHaveCSS('border-radius', '24px');
  await page.getByLabel('Text font').selectOption('verdana'); await expect(preview.locator('.storefront-theme').first()).toHaveCSS('font-family', /Verdana/);
  await page.getByRole('button', { name: 'Dark mode', exact: true }).last().click(); await expect(preview.locator('html')).toHaveClass(/dark/); await page.getByRole('button', { name: 'Light mode', exact: true }).click(); await expect(preview.locator('html')).not.toHaveClass(/dark/);
  await page.getByRole('button', { name: 'Mobile', exact: true }).click(); await expect(page.locator('iframe[title="Theme preview"]')).toHaveCSS('width', '390px'); await page.getByRole('button', { name: 'Desktop', exact: true }).click();
  await page.getByRole('tab', { name: 'Movement' }).click(); await page.getByRole('button', { name: 'Floating lanterns' }).click(); await expect(preview.locator('[data-season-effect=lanterns]')).toBeAttached();
  await page.screenshot({ path: testInfo.outputPath('editor.png') });
  expect(state.themes).toHaveLength(0);
  await page.getByRole('button', { name: 'Save draft' }).click(); await expect(page).toHaveURL(new RegExp(`/themes/${id}$`)); await expect(page.getByText('All changes saved')).toBeVisible(); expect(state.active.id).toBeNull();
  await page.getByRole('button', { name: 'Apply to store' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Apply to store' }).click();
  await expect(page.getByRole('button', { name: 'Update store' })).toBeVisible(); expect(state.active.config.design).toMatchObject({ effect: 'lanterns', navigation: 'soft', corners: 'round', font: 'verdana' });
  await page.goto('/'); await expect(page.locator('html')).toHaveAttribute('data-season', 'christmas'); await expect(page.locator('[data-season-effect=lanterns]')).toBeAttached();
  await page.goto('/admin/cms/themes'); await expect(page.locator('.season-live').getByRole('heading', { name: 'Christmas theme' })).toBeVisible();
  await page.getByRole('button', { name: 'Turn off' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Turn off' }).click(); await expect(page.getByRole('heading', { name: 'Normal store look' })).toBeVisible();
  await page.getByRole('button', { name: 'Delete Christmas theme' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Delete theme' }).click(); await expect(page.getByText('Themes you save will appear here.')).toBeVisible();
  await page.goto('/'); await expect(page.locator('.storefront-header')).toBeVisible(); await expect(page.locator('html')).not.toHaveAttribute('data-season');
});
test('only background and bottom line pictures can be uploaded, adjusted and removed', async ({ page }, testInfo) => {
  await mockApi(page); await mockPopulatedStore(page); await seedBrowserSession(page, 'admin'); const state = await mockThemes(page);
  await page.goto('/admin/cms/themes/new?preset=holi'); const preview = page.frameLocator('iframe[title="Theme preview"]');
  await expect(page.locator('input[type=file]')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Bottom line' }).click(); await expect(page.locator('input[type=file]')).toHaveCount(1);
  await page.getByLabel('Upload bottom line picture').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('no') }); await expect(page.getByRole('alert')).toContainText('up to 5 MB');
  await page.getByLabel('Upload bottom line picture').setInputFiles({ name: 'line.png', mimeType: 'image/png', buffer: png }); await expect(page.getByText('Using your own picture')).toBeVisible();
  await expect(preview.locator('.season-bottom')).toHaveCSS('background-image', /uploads\/footer\.png/);
  await page.getByLabel('Height', { exact: true }).fill('100'); await expect(preview.locator('.season-bottom')).toHaveCSS('height', '100px');
  await page.getByRole('button', { name: 'One wide picture' }).click(); await expect(preview.locator('.season-bottom img')).toHaveAttribute('src', '/uploads/footer.png');
  await page.screenshot({ path: testInfo.outputPath('bottom-line.png') });
  await page.getByRole('tab', { name: 'Background' }).click(); await page.getByLabel('Upload background picture').setInputFiles({ name: 'page.png', mimeType: 'image/png', buffer: png });
  await expect(preview.locator('main').last()).toHaveCSS('background-image', /uploads\/background\.png/);
  await page.getByRole('button', { name: 'Full width' }).click(); await expect(preview.locator('main').last()).toHaveCSS('background-repeat', /repeat-y/);
  await page.getByRole('button', { name: 'Remove my picture' }).click(); await expect(page.getByText('Using the Holi artwork')).toBeVisible(); await expect(preview.locator('main').last()).toHaveCSS('background-image', /season\/holi\/background/);
  await page.getByLabel('Show the background').uncheck(); await expect(preview.locator('main').last()).not.toHaveCSS('background-image', /url/);
  expect(state.calls.filter(call => call.includes('assets'))).toEqual([`POST ${id} assets footer`, `POST ${id} assets background`]); expect(state.active.id).toBeNull();
});
test('a schedule needs valid India dates and is saved without applying the theme now', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'admin'); const state = await mockThemes(page);
  await page.goto('/admin/cms/themes/new?preset=newyear'); await page.getByRole('tab', { name: 'Schedule' }).click(); await page.getByLabel('Run on a schedule').check();
  await page.getByRole('button', { name: 'Save schedule' }).click(); await expect(page.getByRole('alert')).toContainText('both a start and an end');
  await page.getByLabel('Starts (India time)').fill('2030-12-31T18:00'); await page.getByLabel('Ends (India time)').fill('2030-12-30T18:00'); await page.getByRole('button', { name: 'Save schedule' }).click(); await expect(page.getByRole('alert')).toContainText('end after it starts');
  await page.getByLabel('Ends (India time)').fill('2031-01-02T00:00'); await page.getByRole('button', { name: 'Save schedule' }).click(); await expect(page.getByText(/^Saved: 31 Dec 2030/)).toBeVisible();
  expect(state.themes[0].publishedSchedule).toEqual({ enabled: true, startAt: '2030-12-31T12:30:00.000Z', endAt: '2031-01-01T18:30:00.000Z', priority: 0 }); expect(state.active.id).toBeNull();
  await page.goto('/admin/cms/themes'); await expect(page.getByRole('article', { name: 'New Year theme' })).toContainText('Scheduled');
});
test('a theme from the old designs opens in the new look and keeps the admin’s own picture', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'admin');
  const old = { colors: { primary: '#800020' }, assets: { header: { url: '/uploads/top.png' }, footer: { url: '/uploads/mine.png' } } };
  const state = await mockThemes(page, [{ _id: id, name: 'Legacy Diwali', preset: 'diwali', revision: 4, draft: old, published: old, schedule: null, history: null }]);
  await page.goto('/admin/cms/themes'); await expect(page.getByRole('article', { name: 'Legacy Diwali' })).toContainText('Old design'); await page.getByRole('link', { name: 'Edit Legacy Diwali' }).click();
  await expect(page.getByText(/made with the old designs/)).toBeVisible(); await page.getByRole('button', { name: 'Apply to store' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Apply to store' }).click();
  await expect(page.getByRole('button', { name: 'Update store' })).toBeVisible(); expect(state.active.config).toEqual({ ...presetConfig('diwali'), assets: { footer: { url: '/uploads/mine.png' } } });
});
test('failed loading and saving explain themselves and keep the admin’s edits', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'admin'); let broken = true;
  await page.route(url => url.pathname.startsWith('/api/admin/cms/themes'), route => broken || route.request().method() !== 'GET' ? route.fulfill({ status: 400, json: { success: false, message: 'Storage is busy' } }) : route.fulfill({ json: { success: true, data: { themes: [], active: none } } }));
  await page.goto('/admin/cms/themes'); await expect(page.getByRole('alert').filter({ hasText: 'Storage is busy' }).first()).toBeVisible(); broken = false; await page.getByRole('button', { name: 'Try again' }).click(); await expect(page.locator('.season-design')).toHaveCount(8);
  await page.goto('/admin/cms/themes/new?preset=raksha'); await page.getByLabel('Theme name').fill('Rakhi sale'); await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.locator('#season-error')).toContainText('Storage is busy'); await expect(page.getByLabel('Theme name')).toHaveValue('Rakhi sale'); await expect(page.getByText('Unsaved changes')).toBeVisible();
});
for (const scheme of ['light', 'dark']) for (const width of [320, 390, 768, 1024, 1440]) test(`gallery and editor fit at ${width}px in ${scheme}`, async ({ page }, testInfo) => {
  await mockApi(page); await seedBrowserSession(page, 'admin'); await page.emulateMedia({ colorScheme: scheme }); await page.setViewportSize({ width, height: 900 });
  await mockThemes(page, [{ _id: id, name: 'Diwali 2026 mega festival sale for dealers', preset: 'diwali', revision: 0, draft: presetConfig('diwali'), schedule: { enabled: false }, history: [] }]);
  await page.goto('/admin/cms/themes'); await expect(page.locator('.season-design')).toHaveCount(8); expect(await fits(page)).toBe(true); await page.screenshot({ path: testInfo.outputPath('gallery.png'), fullPage: true });
  await page.goto(`/admin/cms/themes/${id}`);
  for (const tab of ['Design', 'Background', 'Bottom line', 'Decorations', 'Big moment', 'Movement', 'Schedule']) { await page.getByRole('tab', { name: tab }).click(); expect(await fits(page)).toBe(true); const box = await page.locator('.season-panel').evaluate(element => element.scrollWidth <= element.clientWidth + 1); expect(box).toBe(true); }
  for (const [tab, file] of [['Bottom line', 'editor'], ['Decorations', 'decorations'], ['Big moment', 'moment']]) { await page.getByRole('tab', { name: tab }).click(); await page.waitForTimeout(500); await page.screenshot({ path: testInfo.outputPath(`${file}.png`), fullPage: true }); }
});

const item = (extra = {}) => ({ id: 'one', kind: 'sticker', value: 'diya', name: 'Big diya', area: 'page', pages: 'home', motion: 'still', desktop: { spot: 'hero', x: 50, y: 50, size: 120, rotate: 0 }, phone: null, showOnPhone: true, ...extra });
const middle = box => [box.x + box.width / 2, box.y + box.height / 2];
test('admin drags decorations in, moves, resizes, turns, undoes and removes them on the page itself', async ({ page }, testInfo) => {
  test.slow(); await mockApi(page); await mockPopulatedStore(page); await seedBrowserSession(page, 'admin'); const state = await mockThemes(page);
  await page.setViewportSize({ width: 1600, height: 1000 }); await page.goto('/admin/cms/themes/new?preset=diwali'); await page.getByRole('tab', { name: 'Decorations' }).click();
  const frame = page.locator('iframe[title="Theme preview"]'), preview = page.frameLocator('iframe[title="Theme preview"]'), placed = preview.locator('[data-season-item]');
  await expect(preview.locator('[data-season-spot=products]')).toBeAttached(); await page.waitForTimeout(500);
  const view = await frame.boundingBox(), [tx, ty] = middle(await page.getByRole('button', { name: 'Add Diya' }).boundingBox());
  await page.mouse.move(tx, ty); await page.mouse.down(); await page.mouse.move(tx + 40, ty + 20, { steps: 3 }); await page.mouse.move(view.x + view.width * .3, view.y + view.height * .4, { steps: 8 });
  await expect(page.locator('.season-ghost[data-over]')).toBeVisible(); await page.mouse.up();
  await expect(placed).toHaveCount(1); await page.waitForTimeout(250); let [x, y] = middle(await placed.boundingBox());
  expect(Math.abs(x - (view.x + view.width * .3))).toBeLessThan(4); expect(Math.abs(y - (view.y + view.height * .4))).toBeLessThan(6);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 170, y + 60, { steps: 10 }); await page.mouse.up(); await page.waitForTimeout(250);
  let [nx, ny] = middle(await placed.boundingBox()); expect(Math.abs(nx - x - 170)).toBeLessThan(4); expect(Math.abs(ny - y - 60)).toBeLessThan(6);
  const before = (await placed.boundingBox()).width, [hx, hy] = middle(await preview.locator('[data-handle=size]').boundingBox());
  await page.mouse.move(hx, hy); await page.mouse.down(); await page.mouse.move(hx + 40, hy + 40, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(250); expect((await placed.boundingBox()).width).toBeGreaterThan(before * 1.3);
  const [rx, ry] = middle(await preview.locator('[data-handle=turn]').boundingBox()); [nx, ny] = middle(await placed.boundingBox());
  await page.mouse.move(rx, ry); await page.mouse.down(); await page.mouse.move(nx + (ny - ry), ny, { steps: 8 }); await page.mouse.up(); await expect(page.getByLabel('Turn', { exact: true })).toHaveValue('90');
  await page.screenshot({ path: testInfo.outputPath('dragged.png') });
  await page.getByRole('button', { name: 'Undo' }).click(); await expect(page.getByLabel('Turn', { exact: true })).toHaveValue('0'); await expect.poll(async () => Math.abs(middle(await placed.boundingBox())[0] - nx)).toBeLessThan(4);
  await placed.focus(); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(150); expect(middle(await placed.boundingBox())[0]).toBeGreaterThan(nx);
  // A tapped emoji lands in the middle; dragging in the phone preview moves only phones.
  await page.getByRole('button', { name: 'Emoji', exact: true }).click(); await page.getByRole('button', { name: 'Add 🎁 emoji' }).click(); await expect(placed).toHaveCount(2);
  await page.getByRole('button', { name: 'Mobile', exact: true }).click(); await expect(frame).toHaveCSS('width', '390px'); await page.waitForTimeout(600);
  const gift = preview.locator('.season-item.is-emoji'); await gift.scrollIntoViewIfNeeded(); [x, y] = middle(await gift.boundingBox());
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 60, y + 30, { steps: 6 }); await page.mouse.up(); await expect(page.getByText('Editing its phone position')).toBeVisible();
  await page.getByRole('button', { name: 'Save draft' }).click(); await expect(page.getByText('All changes saved')).toBeVisible();
  const [diya, emoji] = state.themes[0].draft.items; expect(diya).toMatchObject({ kind: 'sticker', value: 'diya', phone: null, area: 'page' }); expect(emoji).toMatchObject({ kind: 'emoji', value: '🎁' }); expect(emoji.phone.x).toBeGreaterThan(emoji.desktop.x + 5);
  await expect(page.getByRole('tab', { name: 'Decorations' })).toHaveAttribute('aria-selected', 'true');
  await gift.focus(); await page.keyboard.press('Delete'); await expect(placed).toHaveCount(1);
});
test('dragging near the edge scrolls the page, so an item can go to any section and into the header', async ({ page }) => {
  test.slow(); await mockApi(page); await mockPopulatedStore(page); await seedBrowserSession(page, 'admin');
  await mockThemes(page, [{ _id: id, name: 'Diwali', preset: 'diwali', revision: 0, draft: { ...presetConfig('diwali'), items: [item()] }, schedule: { enabled: false }, history: [] }]);
  await page.setViewportSize({ width: 1600, height: 1000 }); await page.goto(`/admin/cms/themes/${id}`); await page.getByRole('tab', { name: 'Decorations' }).click();
  const placed = page.frameLocator('iframe[title="Theme preview"]').locator('[data-season-item]'), view = await page.locator('iframe[title="Theme preview"]').boundingBox(); await expect(placed).toBeVisible(); await page.waitForTimeout(500);
  let [x, y] = middle(await placed.boundingBox()); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 20, view.y + view.height - 12, { steps: 8 }); await page.waitForTimeout(1500); await page.mouse.move(x + 20, view.y + view.height * .6, { steps: 4 }); await page.mouse.up();
  await expect(page.getByLabel('Section', { exact: true })).not.toHaveValue('hero'); await page.waitForTimeout(250);
  [x, y] = middle(await placed.boundingBox()); expect(Math.abs(y - (view.y + view.height * .6))).toBeLessThan(8);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, view.y + 20, { steps: 8 }); await page.mouse.up(); await expect(page.getByLabel('Section', { exact: true })).toHaveValue('header');
  await page.getByRole('button', { name: 'Stays on screen' }).click(); await expect(page.frameLocator('iframe[title="Theme preview"]').locator('.season-layer.is-screen [data-season-item]')).toHaveCount(1);
});
test('pictures and Lottie animations upload into decorations, and the first upload keeps the editor open', async ({ page }) => {
  await mockApi(page); await mockPopulatedStore(page); await seedBrowserSession(page, 'admin'); const state = await mockThemes(page);
  const lottie = { v: '5.7.0', fr: 30, ip: 0, op: 60, w: 100, h: 100, layers: [{ ty: 4, ip: 0, op: 60, st: 0, ks: { o: { k: 100 }, r: { k: 0 }, p: { k: [50, 50, 0] }, a: { k: [0, 0, 0] }, s: { k: [100, 100, 100] } }, shapes: [{ ty: 'gr', it: [{ ty: 'el', p: { k: [0, 0] }, s: { k: [80, 80] } }, { ty: 'fl', c: { k: [1, 0, 0, 1] }, o: { k: 100 } }, { ty: 'tr', p: { k: [0, 0] }, a: { k: [0, 0] }, s: { k: [100, 100] }, r: { k: 0 }, o: { k: 100 } }] }] }] };
  await page.route('**/api/content/top-line-animations/*', route => route.fulfill({ json: lottie }));
  await page.goto('/admin/cms/themes/new?preset=eid'); await page.getByRole('tab', { name: 'Decorations' }).click(); await page.getByRole('button', { name: 'Upload', exact: true }).click();
  const input = page.getByLabel('Upload pictures or animations'); await input.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('x') }); await expect(page.locator('#season-error')).toContainText('Lottie'); await page.locator('#season-error').getByRole('button', { name: 'Dismiss' }).click();
  await input.setInputFiles([{ name: 'offer.png', mimeType: 'image/png', buffer: png }, { name: 'moon.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(lottie)) }]);
  await expect(page.getByText('2 decorations added.')).toBeVisible(); await expect(page.getByRole('tab', { name: 'Decorations' })).toHaveAttribute('aria-selected', 'true'); await expect(page.getByRole('button', { name: 'Select moon' })).toBeVisible();
  const preview = page.frameLocator('iframe[title="Theme preview"]'); await expect(preview.locator('.season-item.is-image img')).toHaveAttribute('src', '/uploads/item.png'); await expect(preview.locator('.season-item.is-lottie canvas[data-ready]')).toBeAttached();
  expect(state.themes[0].draft.items.map(entry => entry.kind)).toEqual(['image', 'lottie']);
});
test('customers see decorations in place, can tap through them, and phones get their own position', async ({ page }) => {
  await mockApi(page); await mockPopulatedStore(page);
  const config = { ...presetConfig('diwali'), moment: sceneMoment('none'), items: [item(), item({ id: 'two', kind: 'emoji', value: '🎁', motion: 'swing', showOnPhone: false, desktop: { spot: 'trending', x: 20, y: 10, size: 60, rotate: 15 } }), item({ id: 'three', area: 'screen', pages: 'all', desktop: { spot: 'header', x: 95, y: 90, size: 80, rotate: 0 }, phone: { spot: 'header', x: 10, y: 80, size: 40, rotate: 0 } }), item({ id: 'four', pages: 'all', desktop: { spot: 'header', x: 40, y: 50, size: 30, rotate: 0 } })] };
  await showTheme(page, config); await page.setViewportSize({ width: 1440, height: 900 }); await page.goto('/'); await expect(page.locator('[data-season-item]')).toHaveCount(4);
  await expect.poll(async () => { const hero = await page.locator('[data-season-spot=hero]').boundingBox(), diya = await page.locator('[data-season-item=one]').boundingBox(); return Math.abs(middle(hero)[1] - middle(diya)[1]) < 3; }).toBe(true);
  for (const element of await page.locator('[data-season-item]').all()) expect(await element.evaluate(node => getComputedStyle(node).pointerEvents)).toBe('none');
  await expect(page.locator('.season-layer').first()).toHaveAttribute('aria-hidden', 'true'); await expect(page.locator('.storefront-header [data-season-item=four]')).toHaveCount(1);
  await page.goto('/products'); await expect(page.locator('[data-season-item]')).toHaveCount(2);
  await page.setViewportSize({ width: 390, height: 800 }); await page.goto('/'); await expect(page.locator('[data-season-item]')).toHaveCount(3); await expect(page.locator('[data-season-item=three]')).toHaveCSS('width', '40px'); await expect(page.locator('[data-season-item=one]')).toHaveCSS('width', '66px'); expect(await fits(page)).toBe(true);
});
test('Santa rides from left to right once a visit, never over the cart or with reduced motion', async ({ page }, testInfo) => {
  await mockApi(page); await mockPopulatedStore(page); await showTheme(page, presetConfig('christmas')); await page.setViewportSize({ width: 1440, height: 900 }); await page.goto('/cart'); await page.waitForTimeout(1800); await expect(page.locator('.season-moment')).toHaveCount(0);
  await page.goto('/'); const sleigh = page.locator('[data-season-moment=santa] .season-cross'); await expect(sleigh).toBeAttached({ timeout: 6000 }); await expect(page.locator('.season-moment')).toHaveCSS('pointer-events', 'none'); await expect(sleigh.locator('img')).toHaveAttribute('src', '/season/moments/santa.svg');
  const first = (await sleigh.boundingBox()).x; await page.waitForTimeout(1100); await page.screenshot({ path: testInfo.outputPath('santa.png') }); expect((await sleigh.boundingBox()).x).toBeGreaterThan(first + 300);
  await expect(page.locator('.season-moment')).toHaveCount(0, { timeout: 5000 }); await page.reload(); await expect(page.locator('html')).toHaveAttribute('data-season', 'christmas'); await page.waitForTimeout(2000); await expect(page.locator('.season-moment')).toHaveCount(0);
  await page.evaluate(() => sessionStorage.clear()); await page.emulateMedia({ reducedMotion: 'reduce' }); await page.reload(); await page.waitForTimeout(2000); await expect(page.locator('.season-moment')).toHaveCount(0);
});
test('every big moment plays from the editor, and an emoji can be sent across', async ({ page }, testInfo) => {
  test.slow(); await mockApi(page); await mockPopulatedStore(page); await seedBrowserSession(page, 'admin'); const state = await mockThemes(page); await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto('/admin/cms/themes/new?preset=diwali'); await page.getByRole('tab', { name: 'Big moment' }).click(); const preview = page.frameLocator('iframe[title="Theme preview"]'); await expect(preview.locator('[data-season-spot=products]')).toBeAttached();
  await expect(page.getByRole('button', { name: /^Fireworks/ })).toHaveAttribute('aria-pressed', 'true'); await page.getByRole('button', { name: 'Play now' }).click(); await expect(preview.locator('[data-season-moment=fireworks] canvas')).toBeVisible(); await page.waitForTimeout(1900); await page.screenshot({ path: testInfo.outputPath('fireworks.png') });
  for (const [name, scene] of [['Gulal burst', 'gulal'], ['Rising lanterns', 'lanterns'], ['Kite flight', 'kites'], ['Tricolour flypast', 'flypast'], ['Rolling rakhi', 'rakhi'], ['Santa’s sleigh', 'santa']]) { await page.getByRole('button', { name: new RegExp(`^${name}`) }).click(); await expect(preview.locator(`[data-season-moment=${scene}]`)).toBeAttached(); await page.waitForTimeout(1500); await page.screenshot({ path: testInfo.outputPath(`${scene}.png`) }); }
  await page.getByRole('button', { name: /^Your own/ }).click(); await expect(page.getByRole('button', { name: 'Play now' })).toBeDisabled(); await page.getByLabel('Emoji for the big moment').fill('🚀'); await page.getByRole('button', { name: 'Use', exact: true }).click();
  await page.getByRole('button', { name: 'Right to left' }).click(); await page.waitForTimeout(200); await page.getByRole('button', { name: 'Play now' }).click(); await expect(preview.locator('.season-cross.is-left .season-emoji')).toHaveText('🚀');
  await page.getByRole('button', { name: 'Save draft' }).click(); await expect(page.getByText('All changes saved')).toBeVisible(); expect(state.themes[0].draft.moment).toMatchObject({ scene: 'custom', direction: 'left', source: { kind: 'emoji', value: '🚀' } });
});
