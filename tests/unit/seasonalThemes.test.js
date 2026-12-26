import { describe, expect, test } from '@jest/globals';
import { existsSync, readFileSync } from 'node:fs';
import { barColors, THEME_PRESETS, applyThemePreset, contrastRatio, normalizeThemeConfig, THEME_ITEM_LIMIT, THEME_SCENES, THEME_STICKERS, itemPlace, presetConfig, resolveTheme, sceneMoment, themeAnimations, themeArtwork, themePalette, themeStylesheet, themeVariables } from '../../shared/seasonalThemes.js';
import { themeInputSchema } from '../../backend/src/validators/theme.validator.js';
import { indiaInput, indiaUTC, themeStatus } from '../../frontend/src/utils/seasonSchedule.js';
const festivals = Object.keys(THEME_PRESETS).filter(key => key !== 'custom');
const now = Date.parse('2026-10-20T12:00:00Z'), hour = 3600000, iso = offset => new Date(now + offset * hour).toISOString();
const theme = (id, start, end, extra = {}) => ({ _id: id, name: id, published: presetConfig('diwali'), publishedAt: iso(-500), schedule: { enabled: start !== undefined, startAt: start === undefined ? null : iso(start), endAt: end === undefined ? null : iso(end), priority: extra.priority || 0 }, ...extra });

describe('designs', () => {
  test('every festival has its own new artwork, sitting on its own footer colour', () => {
    const drawings = new Set();
    for (const key of festivals) {
      const art = themeArtwork(presetConfig(key));
      for (const path of Object.values(art)) { const file = new URL(`../../frontend/public${path}`, import.meta.url); expect(existsSync(file)).toBe(true); drawings.add(readFileSync(file, 'utf8')); }
      expect(readFileSync(new URL(`../../frontend/public${art.bottom}`, import.meta.url), 'utf8')).toContain(THEME_PRESETS[key].colors.footer);
      expect(themePalette(THEME_PRESETS[key].colors).footer).toBe(THEME_PRESETS[key].colors.footer);
    }
    expect(drawings.size).toBe(festivals.length * 3);
    expect(existsSync(new URL('../../frontend/public/theme-assets', import.meta.url))).toBe(false);
  });
  test('text stays readable in light and dark for every preset and for careless colour choices', () => {
    const choices = [...Object.values(THEME_PRESETS).map(p => p.colors), ...['#ffff00', '#ffffff', '#000000', '#00ff00', '#777777'].flatMap(a => ['#ffffff', '#000000', '#ff0000'].map(b => ({ main: a, highlight: a, page: b, footer: b })))];
    for (const colors of choices) for (const dark of [false, true]) {
      const p = themePalette(colors, dark);
      for (const [front, back] of [['text', 'background'], ['text', 'surface'], ['muted', 'background'], ['muted', 'surface'], ['primary', 'surface'], ['primary', 'background'], ['footer-text', 'footer'], ['footer-icon', 'footer']]) expect(contrastRatio(p[front], p[back])).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio('#ffffff', p.action)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.background, dark ? '#000000' : '#ffffff')).toBeLessThan(2);
    }
  });
  test('switching festivals replaces the look but keeps uploaded pictures', () => {
    const mine = presetConfig('diwali'); mine.assets.footer = { url: 'https://example.com/mine.png', publicId: 'themes/mine' };
    const next = applyThemePreset(mine, 'eid');
    expect(next).toEqual({ ...presetConfig('eid'), assets: mine.assets });
    expect(themeArtwork(next)).toMatchObject({ background: '/season/eid/background.svg', bottom: 'https://example.com/mine.png' });
    expect(themeArtwork({ ...next, showBackground: false, showBottom: false })).toMatchObject({ background: null, bottom: null });
  });
  test('damaged saved values fall back, and picture addresses cannot break out of the stylesheet', () => {
    const base = presetConfig('holi');
    expect(normalizeThemeConfig({ ...base, colors: { main: 'red' }, design: { corners: 'spiky', bottomHeight: 9999, effect: null }, assets: { footer: { url: 'javascript:alert(1)' }, header: { url: '/top.png' } } })).toEqual({ ...base, design: { ...base.design, bottomHeight: 280 } });
    for (const value of [null, undefined, [], 'x']) expect(normalizeThemeConfig(value, 'eid')).toEqual(presetConfig('eid'));
    const css = themeStylesheet({ ...base, assets: { background: { url: 'https://x.test/a.png");}</style><script>' } } });
    expect(css).not.toContain('</style>'); expect(css).toContain('\\");}');
    expect(css).toMatch(/^html\[data-season\]\{/); expect(css).toContain('html.dark[data-season]{');
    expect(themeVariables(base)['--store-font']).toBeUndefined();
  });
  test('old saved themes keep only their own background and bottom pictures', () => {
    const old = { colors: { primary: '#123456' }, announcement: 'Hello', assets: { header: { url: 'https://x.test/top.png' }, background: { url: '/theme-assets/diwali/section-background.png' }, footer: { url: 'https://x.test/mine.png' } } };
    expect(normalizeThemeConfig(old, 'diwali')).toEqual({ ...presetConfig('diwali'), assets: { footer: { url: 'https://x.test/mine.png' } } });
    expect(normalizeThemeConfig(old, 'default').preset).toBe('custom');
  });
  test('the server accepts every preset and rejects unsafe or incomplete designs', () => {
    const input = draft => ({ name: 'Theme', draft, schedule: { enabled: false, startAt: null, endAt: null, priority: 0 }, revision: 0 });
    for (const key of Object.keys(THEME_PRESETS)) expect(themeInputSchema.safeParse(input(presetConfig(key))).success).toBe(true);
    const bad = change => { const draft = presetConfig('diwali'); change(draft); return themeInputSchema.safeParse(input(draft)).success; };
    expect(bad(d => { d.colors.main = 'url(x)'; })).toBe(false); expect(bad(d => { d.design.effect = 'strobe'; })).toBe(false); expect(bad(d => { d.design.bottomHeight = 2000; })).toBe(false); expect(bad(d => { d.assets.footer = { url: 'javascript:x' }; })).toBe(false); expect(bad(d => { d.version = 1; })).toBe(false);
  });
});
describe('decorations and the big moment', () => {
  const place = { spot: 'hero', x: 50, y: 40, size: 100, rotate: 10 }, hash = 'b'.repeat(64);
  const item = (extra = {}) => ({ id: 'a', kind: 'emoji', value: '🎁', name: '', area: 'page', pages: 'home', motion: 'float', desktop: place, phone: null, showOnPhone: true, ...extra });
  const input = draft => ({ name: 'Theme', draft, schedule: { enabled: false, startAt: null, endAt: null, priority: 0 }, revision: 0 });
  const accepts = changes => themeInputSchema.safeParse(input({ ...presetConfig('diwali'), ...changes })).success;
  test('every sticker and crossing scene has its drawing, and every festival has its own moment', () => {
    for (const key of Object.keys(THEME_STICKERS)) expect(existsSync(new URL(`../../frontend/public/season/stickers/${key}.svg`, import.meta.url))).toBe(true);
    for (const [key, scene] of Object.entries(THEME_SCENES)) if (scene.type === 'cross' && key !== 'custom') expect(existsSync(new URL(`../../frontend/public/season/moments/${key}.svg`, import.meta.url))).toBe(true);
    for (const key of festivals) expect(presetConfig(key).moment.scene).not.toBe('none');
    expect(presetConfig('christmas').moment).toMatchObject({ scene: 'santa', direction: 'right', seconds: 3 }); expect(presetConfig('diwali').moment.scene).toBe('fireworks');
  });
  test('saved decorations survive a round trip; damaged, unsafe, repeated or extra ones are dropped', () => {
    const items = [item(), item({ id: 'b', kind: 'image', value: undefined, asset: { url: '/uploads/a.png', publicId: 'x' }, phone: { ...place, x: 10 } }), item({ id: 'c', kind: 'lottie', value: hash })].map(entry => JSON.parse(JSON.stringify(entry)));
    expect(normalizeThemeConfig({ ...presetConfig('eid'), items }).items).toEqual(items);
    const bad = [null, item(), item({ id: 'd', kind: 'image', asset: { url: 'javascript:x' } }), item({ id: 'e', kind: 'sticker', value: '../x' }), item({ id: 'f', desktop: { ...place, spot: 'nowhere' } }), item({ id: 'g', kind: 'lottie', value: 'short' })];
    expect(normalizeThemeConfig({ ...presetConfig('eid'), items: [...items, ...bad] }).items).toEqual(items);
    expect(normalizeThemeConfig({ ...presetConfig('eid'), items: Array.from({ length: 40 }, (_, i) => item({ id: `n${i}` })) }).items).toHaveLength(THEME_ITEM_LIMIT);
    expect(normalizeThemeConfig({ ...presetConfig('eid'), items: [item({ desktop: { ...place, x: 900, size: 9999 } })] }).items[0].desktop).toMatchObject({ x: 100, size: 900 });
    expect(themeAnimations({ items, moment: { source: { kind: 'lottie', value: 'z' } } })).toEqual([hash, 'z']);
  });
  test('phones shrink a decoration until it has its own phone position', () => {
    expect(itemPlace(item(), false)).toEqual(place); expect(itemPlace(item(), true)).toEqual({ ...place, size: 55 }); expect(itemPlace(item({ phone: { ...place, x: 5 } }), true)).toMatchObject({ x: 5, size: 100 });
  });
  test('changing festival keeps decorations and an uploaded moment, but swaps the built-in moment', () => {
    const mine = { ...presetConfig('diwali'), items: [item()] };
    expect(applyThemePreset(mine, 'christmas')).toMatchObject({ items: [item()], moment: { scene: 'santa' } });
    const own = { ...mine, moment: { ...sceneMoment('custom'), source: { kind: 'emoji', value: '🚀' } } };
    expect(applyThemePreset(own, 'christmas').moment).toMatchObject({ scene: 'custom', source: { value: '🚀' } });
  });
  test('the server checks decorations and moments', () => {
    expect(accepts({ items: [item()] })).toBe(true); expect(accepts({ items: undefined, moment: undefined })).toBe(true);
    for (const items of [[item(), item()], [item({ value: '' })], [item({ kind: 'sticker', value: 'virus' })], [item({ kind: 'image', asset: { url: 'javascript:x' } })], [item({ desktop: { ...place, size: 5000 } })], Array.from({ length: 25 }, (_, i) => item({ id: `n${i}` }))]) expect(accepts({ items })).toBe(false);
    expect(accepts({ moment: { ...sceneMoment('santa'), seconds: 60 } })).toBe(false); expect(accepts({ moment: { ...sceneMoment('custom'), source: { kind: 'image', asset: { url: 'data:x' } } } })).toBe(false); expect(accepts({ moment: { ...sceneMoment('custom'), source: { kind: 'emoji', value: '🚀' } } })).toBe(true);
  });
});
describe('schedules', () => {
  test('start is inclusive, end is exclusive, and the next change is known', () => {
    const list = [theme('a', 0, 24)];
    expect(resolveTheme(list, null, now - 1)).toMatchObject({ id: null, config: null, nextChangeAt: iso(0) });
    expect(resolveTheme(list, null, now)).toMatchObject({ id: 'a', source: 'schedule', nextChangeAt: iso(24) });
    expect(resolveTheme(list, null, now + 24 * hour)).toMatchObject({ id: null, nextChangeAt: null });
  });
  test('priority, then the latest start, decides overlaps', () => {
    expect(resolveTheme([theme('a', -2, 5), theme('b', -1, 5)], null, now).id).toBe('b');
    expect(resolveTheme([theme('a', -2, 5, { priority: 3 }), theme('b', -1, 5)], null, now).id).toBe('a');
  });
  test('a manual choice wins now but later schedules still start on their own', () => {
    const list = [theme('hand'), theme('running', -5, 5), theme('later', 2, 4)];
    expect(resolveTheme(list, 'hand', now, iso(-1)).id).toBe('hand');
    expect(resolveTheme(list, 'hand', now + 3 * hour, iso(-1)).id).toBe('later');
    expect(resolveTheme(list, 'hand', now + 4 * hour, iso(-1)).id).toBe('hand');
    expect(resolveTheme(list, 'default', now, iso(-1))).toMatchObject({ id: null, source: 'default', nextChangeAt: iso(2) });
    expect(resolveTheme(list, 'default', now + 3 * hour, iso(-1)).id).toBe('later');
  });
  test('a theme applied early still ends with its own schedule, and re-saving dates that cover today restarts it', () => {
    const list = [theme('a', 1, 5)];
    expect(resolveTheme(list, 'a', now, iso(-1)).id).toBe('a');
    expect(resolveTheme(list, 'a', now + 5 * hour, iso(-1)).id).toBeNull();
    const again = [theme('a', -5, 5, { publishedAt: iso(0) })];
    expect(resolveTheme(again, 'default', now, iso(-1)).id).toBe('a');
  });
  test('old designs, archived and deleted themes never show', () => {
    expect(resolveTheme([theme('a', -1, 1, { published: { colors: {} } }), theme('b', -1, 1, { archived: true })], 'gone', now).id).toBeNull();
  });
  test('India time fields and status labels', () => {
    expect(indiaUTC('2026-11-08T00:00')).toBe('2026-11-07T18:30:00.000Z'); expect(indiaInput('2026-11-07T18:30:00.000Z')).toBe('2026-11-08T00:00');
    expect(indiaUTC('')).toBeNull(); expect(indiaInput(null)).toBe('');
    const saved = theme('a', 1, 2); saved.publishedSchedule = saved.schedule;
    expect(themeStatus(saved, null, now).key).toBe('scheduled'); expect(themeStatus(saved, { id: 'a' }, now).key).toBe('live'); expect(themeStatus(saved, null, now + 3 * hour).key).toBe('ended');
    expect(themeStatus({ _id: 'x' }, null).key).toBe('draft'); expect(themeStatus({ _id: 'x', published: {} }, null).key).toBe('old');
  });
});

test('category bar text is always the readable opposite of the bar, at rest and on hover', () => {
  const steps = ['00', '33', '66', '77', '99', 'cc', 'ff'], shades = steps.flatMap(r => steps.flatMap(g => steps.map(b => `#${r}${g}${b}`)));
  for (const main of [...shades, ...Object.values(THEME_PRESETS).map(p => p.colors.main)]) {
    const bar = barColors(main); expect(bar.bar).toBe(main);
    for (const surface of [bar.bar, bar['bar-hover']]) expect(contrastRatio(bar['bar-text'], surface)).toBeGreaterThanOrEqual(4.5);
  }
  expect(barColors('#8a1c4a')['bar-text']).toBe('#ffffff'); expect(barColors('#ffd400')['bar-text']).toBe('#1b2130');
});
