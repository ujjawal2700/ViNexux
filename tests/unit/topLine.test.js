import { describe, expect, test } from '@jest/globals';
import { topLineSchema } from '../../backend/src/validators/cms.validator.js';
import { DEFAULT_TOP_LINE, TOP_LINE_MAX_LENGTH, TOP_LINE_FONT_FAMILIES, TOP_LINE_LETTER_SPACINGS, topLineFor, topLineInks, topLineSettings } from '../../shared/topLine.js';
import { contrastRatio } from '../../shared/seasonalThemes.js';
import { canAdmin, sectionForAdminPath } from '../../shared/adminAccess.js';
import { visibleAdminNavigation } from '../../shared/adminNavigation.js';

test('a plain top line is off by default and messages are trimmed', () => {
  expect(DEFAULT_TOP_LINE).toEqual({ enabled: false, text: '', animation: 'static', textSpeed: 'normal', textColor: '', textIntensity: 100, fontSize: 16, fontWeight: 'regular', fontStyle: 'normal', fontFamily: 'theme', underline: false, uppercase: false, letterSpacing: 'normal', lottie: { enabled: false, animations: [], height: 24, layout: 'repeat', speed: 'normal' } });
  expect(topLineSchema.body.parse({ ...DEFAULT_TOP_LINE, enabled: true, text: '  Welcome to VI Nexus ₹  ' }).text).toBe('Welcome to VI Nexus ₹');
});
test('settings from the dot-grid line lose their dot fields and tiny sizes but keep the message', () => {
  const old = { enabled: true, text: 'Sale', fontSize: 12, fontFamily: 'script', effect: 'rain', motionPreset: 'wave', graphic: { width: 1 }, graphicLabel: 'Art' };
  expect(topLineSettings(old)).toEqual({ ...DEFAULT_TOP_LINE, enabled: true, text: 'Sale', fontFamily: 'script' });
  expect(topLineSettings({ ...old, fontSize: 24 }).fontSize).toBe(24);
  expect(topLineSettings(undefined)).toEqual(DEFAULT_TOP_LINE);
  for (const key of ['effect', 'motionPreset', 'graphic']) expect(topLineSchema.body.safeParse({ ...DEFAULT_TOP_LINE, [key]: old[key] }).success).toBe(false);
});
test('custom colors stay readable on the light and dark bars', () => {
  for (const color of ['#000000', '#ffffff', '#ffc36a', '#800020', '#808080']) {
    const { light, dark } = topLineInks(color);
    expect(contrastRatio(light, '#ffffff')).toBeGreaterThanOrEqual(4.5); expect(contrastRatio(dark, '#1c2230')).toBeGreaterThanOrEqual(4.5);
  }
  expect(topLineInks('#800020').light).toBe('#800020'); expect(topLineInks('')).toBeNull(); expect(topLineInks('red')).toBeNull();
});
test('enabled text is required and movement and length are validated', () => {
  for (const input of [ { ...DEFAULT_TOP_LINE, enabled: true }, { ...DEFAULT_TOP_LINE, animation: 'flash' }, { ...DEFAULT_TOP_LINE, enabled: 'true' }, { ...DEFAULT_TOP_LINE, text: 'x'.repeat(TOP_LINE_MAX_LENGTH + 1) }, { ...DEFAULT_TOP_LINE, websiteName: 'Forged name' } ]) expect(topLineSchema.body.safeParse(input).success).toBe(false);
});
test('top-line permissions and sidebar access are independent of website settings', () => {
  const employee = { role: 'admin', isEmployee: true, accessRoleActive: true, permissions: { 'top-line': { read: true, write: false } } };
  expect(sectionForAdminPath('/api/admin/cms/top-line')).toBe('top-line');
  expect(canAdmin(employee, 'top-line')).toBe(true); expect(canAdmin(employee, 'top-line', 'write')).toBe(false);
  expect(canAdmin(employee, 'website-settings')).toBe(false);
  expect(visibleAdminNavigation(employee).flatMap(group => group.items.map(item => item.path))).toContain('/admin/cms/top-line');
  expect(visibleAdminNavigation({ ...employee, permissions: {} }).flatMap(group => group.items.map(item => item.path))).not.toContain('/admin/cms/top-line');
});


test('capital letters, letter spacing and text speed are validated', () => {
  for (const spacing of TOP_LINE_LETTER_SPACINGS) expect(topLineSchema.body.parse({ ...DEFAULT_TOP_LINE, uppercase: true, letterSpacing: spacing.value })).toMatchObject({ uppercase: true, letterSpacing: spacing.value });
  for (const input of [{ uppercase: 'yes' }, { letterSpacing: '9em' }, { textSpeed: -1 }, { color: '#ff0000' }]) expect(topLineSchema.body.safeParse({ ...DEFAULT_TOP_LINE, ...input }).success).toBe(false);
  expect(new Set(TOP_LINE_FONT_FAMILIES.map(font => font.value)).size).toBe(TOP_LINE_FONT_FAMILIES.length); expect(new Set(TOP_LINE_FONT_FAMILIES.map(font => font.label)).size).toBe(TOP_LINE_FONT_FAMILIES.length);
});


test('custom text color and intensity are validated and older settings retain full intensity', () => {
  expect(topLineSchema.body.parse({ enabled: true, text: 'Message', animation: 'scroll' })).toMatchObject({ textColor: '', textIntensity: 100 });
  for (const textIntensity of [0, 35, 100]) expect(topLineSchema.body.parse({ ...DEFAULT_TOP_LINE, textColor: '#224466', textIntensity }).textIntensity).toBe(textIntensity);
  for (const input of [{ textColor: 'red' }, { textColor: '#zz0000' }, { textIntensity: -1 }, { textIntensity: 101 }, { textIntensity: 50.5 }, { textIntensity: '50' }]) expect(topLineSchema.body.safeParse({ ...DEFAULT_TOP_LINE, ...input }).success).toBe(false);
});


test('announcement font size defaults to 16px and accepts only supported whole-pixel sizes', () => {
  expect(topLineSchema.body.parse({ enabled: true, text: 'Message', animation: 'scroll' }).fontSize).toBe(16);
  for (const fontSize of [14, 18, 32]) expect(topLineSchema.body.parse({ ...DEFAULT_TOP_LINE, fontSize }).fontSize).toBe(fontSize);
  for (const fontSize of [13, 33, 16.5, '18']) expect(topLineSchema.body.safeParse({ ...DEFAULT_TOP_LINE, fontSize }).success).toBe(false);
});


test('font weight, italic, underline and local font families are validated with legacy defaults', () => {
  expect(topLineSchema.body.parse({ enabled: true, text: 'Announcement', animation: 'scroll' })).toMatchObject({ fontWeight: 'regular', fontStyle: 'normal', fontFamily: 'theme', underline: false });
  for (const font of TOP_LINE_FONT_FAMILIES) expect(topLineSchema.body.parse({ ...DEFAULT_TOP_LINE, fontWeight: 'bold', fontStyle: 'italic', fontFamily: font.value, underline: true })).toMatchObject({ fontFamily: font.value, fontWeight: 'bold', fontStyle: 'italic', underline: true });
  for (const input of [{ fontWeight: 700 }, { fontWeight: 'heavy' }, { fontStyle: 'blink' }, { fontFamily: 'url(https://example.test/font)' }, { underline: 'true' }]) expect(topLineSchema.body.safeParse({ ...DEFAULT_TOP_LINE, ...input }).success).toBe(false);
});

describe('default greeting', () => {
  const off = { ...DEFAULT_TOP_LINE, text: 'Old offer' };
  test.each([
    [{ role: 'customer', fullName: 'Asha Rao', companyName: 'Ignored' }, 'Welcome Asha Rao'],
    [{ role: 'installer', name: 'Ravi' }, 'Welcome Ravi'],
    [{ role: 'dealer', fullName: 'Meera Shah', companyName: 'Shah Traders' }, 'Welcome Shah Traders - Meera Shah'],
    [{ role: 'dealer', fullName: 'Meera Shah' }, 'Welcome Meera Shah'],
  ])('%j', (user, text) => expect(topLineFor(off, user)).toMatchObject({ enabled: true, text, personal: true }));
  test('visitors without a customer name are welcomed to the store, and a saved message always wins', () => {
    expect(topLineFor(off, null)).toMatchObject({ enabled: true, text: 'Welcome to VI Nexus', personal: false });
    expect(topLineFor(off, null, 'My Shop').text).toBe('Welcome to My Shop');
    expect(topLineFor(off, { role: 'admin', name: 'Owner' }).text).toBe('Welcome to VI Nexus');
    expect(topLineFor({ enabled: true, text: 'Sale' }, { role: 'customer', name: 'Asha' }).text).toBe('Sale');
    expect(topLineFor({ enabled: true, text: '  ' }, { role: 'customer', name: 'Asha' }).text).toBe('Welcome Asha');
  });
});
