import { describe, expect, test } from '@jest/globals';
import { topLineSchema } from '../../backend/src/validators/cms.validator.js';
import { DEFAULT_TOP_LINE, TOP_LINE_MAX_LENGTH, TOP_LINE_EFFECTS, TOP_LINE_FONT_FAMILIES, topLineFor } from '../../shared/topLine.js';
import { canAdmin, sectionForAdminPath } from '../../shared/adminAccess.js';
import { visibleAdminNavigation } from '../../shared/adminNavigation.js';

test('existing top-line settings stay compatible with the billboard and require enabling a message', () => {
  expect(DEFAULT_TOP_LINE).toEqual({ enabled: false, text: '', animation: 'static', textSpeed: 'normal', textColor: '', textIntensity: 100, fontSize: 12, fontWeight: 'regular', fontStyle: 'normal', fontFamily: 'theme', underline: false, effect: 'floating-dots', effectSpeed: 'normal', effectDensity: 'medium', motionPreset: 'none', graphic: null, graphicLabel: '', lottie: { enabled: false, animations: [], height: 24, layout: 'repeat', speed: 'normal' } });
  expect(topLineSchema.body.parse({ ...DEFAULT_TOP_LINE, enabled: true, text: '  Welcome to VI Nexus ₹  ' }).text).toBe('Welcome to VI Nexus ₹');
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


test('every monochrome preset and its speed/density settings is validated', () => {
  for (const preset of TOP_LINE_EFFECTS) expect(topLineSchema.body.parse({ ...DEFAULT_TOP_LINE, enabled: true, text: 'Dot effects', effect: preset.value, effectSpeed: 'fast', effectDensity: 'dense' }).effect).toBe(preset.value);
  for (const input of [{ effect: 'rainbow' }, { effectSpeed: 'unlimited' }, { effectDensity: 'huge' }, { textSpeed: -1 }, { color: '#ff0000' }]) expect(topLineSchema.body.safeParse({ ...DEFAULT_TOP_LINE, ...input }).success).toBe(false);
});


test('custom text color and intensity are validated and older settings retain full intensity', () => {
  expect(topLineSchema.body.parse({ enabled: true, text: 'Message', animation: 'scroll' })).toMatchObject({ textColor: '', textIntensity: 100 });
  for (const textIntensity of [0, 35, 100]) expect(topLineSchema.body.parse({ ...DEFAULT_TOP_LINE, textColor: '#224466', textIntensity }).textIntensity).toBe(textIntensity);
  for (const input of [{ textColor: 'red' }, { textColor: '#zz0000' }, { textIntensity: -1 }, { textIntensity: 101 }, { textIntensity: 50.5 }, { textIntensity: '50' }]) expect(topLineSchema.body.safeParse({ ...DEFAULT_TOP_LINE, ...input }).success).toBe(false);
});


test('announcement font size defaults to 12px and accepts only supported whole-pixel sizes', () => {
  expect(topLineSchema.body.parse({ enabled: true, text: 'Message', animation: 'scroll' }).fontSize).toBe(12);
  for (const fontSize of [10, 18, 32]) expect(topLineSchema.body.parse({ ...DEFAULT_TOP_LINE, fontSize }).fontSize).toBe(fontSize);
  for (const fontSize of [9, 33, 12.5, '18']) expect(topLineSchema.body.safeParse({ ...DEFAULT_TOP_LINE, fontSize }).success).toBe(false);
});


test('font weight, italic, underline and local font families are validated with legacy defaults', () => {
  expect(topLineSchema.body.parse({ enabled: true, text: 'Announcement', animation: 'scroll' })).toMatchObject({ fontWeight: 'regular', fontStyle: 'normal', fontFamily: 'theme', underline: false });
  for (const font of TOP_LINE_FONT_FAMILIES) expect(topLineSchema.body.parse({ ...DEFAULT_TOP_LINE, fontWeight: 'bold', fontStyle: 'italic', fontFamily: font.value, underline: true })).toMatchObject({ fontFamily: font.value, fontWeight: 'bold', fontStyle: 'italic', underline: true });
  for (const input of [{ fontWeight: 700 }, { fontWeight: 'heavy' }, { fontStyle: 'blink' }, { fontFamily: 'url(https://example.test/font)' }, { underline: 'true' }]) expect(topLineSchema.body.safeParse({ ...DEFAULT_TOP_LINE, ...input }).success).toBe(false);
});

describe('default greeting', () => {
  const off = { ...DEFAULT_TOP_LINE, text: 'Old offer', graphic: { rows: 16 } };
  test.each([
    [{ role: 'customer', fullName: 'Asha Rao', companyName: 'Ignored' }, 'Welcome Asha Rao'],
    [{ role: 'installer', name: 'Ravi' }, 'Welcome Ravi'],
    [{ role: 'dealer', fullName: 'Meera Shah', companyName: 'Shah Traders' }, 'Welcome Shah Traders - Meera Shah'],
    [{ role: 'dealer', fullName: 'Meera Shah' }, 'Welcome Meera Shah'],
  ])('%j', (user, text) => expect(topLineFor(off, user)).toMatchObject({ enabled: true, text, graphic: null, personal: true }));
  test('guests and admins keep the dots, and a saved message always wins', () => {
    expect(topLineFor(off, null).enabled).toBe(false);
    expect(topLineFor(off, { role: 'admin', name: 'Owner' }).enabled).toBe(false);
    expect(topLineFor({ enabled: true, text: 'Sale' }, { role: 'customer', name: 'Asha' }).text).toBe('Sale');
    expect(topLineFor({ enabled: true, text: '  ' }, { role: 'customer', name: 'Asha' }).text).toBe('Welcome Asha');
  });
});
