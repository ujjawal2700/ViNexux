import { z } from 'zod';
import { THEME_CHOICES, THEME_COLORS, THEME_ITEM_LIMIT, THEME_MOMENT_CHOICES, THEME_MOMENT_RANGES, THEME_MOTIONS, THEME_PLACE, THEME_PRESETS, THEME_RANGES, THEME_SPOTS, THEME_STICKERS, THEME_VERSION, sceneMoment } from '../../../shared/seasonalThemes.js';
const fromEntries = (source, make) => Object.fromEntries(Object.entries(source).map(([key, value]) => [key, make(value)]));
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const asset = z.object({ url: z.string().max(2000).refine(v => /^https?:\/\//.test(v) || /^\/(?!\/)/.test(v)), publicId: z.string().max(500).optional() });
const preset = z.enum(Object.keys(THEME_PRESETS));
const range = ([min, max]) => z.number().min(min).max(max);
const place = z.object({ spot: z.enum(Object.keys(THEME_SPOTS)), ...fromEntries(THEME_PLACE, range) });
const emoji = z.string().trim().min(1).max(32), animation = z.string().regex(/^[a-f0-9]{64}$/);
const itemBase = {
  id: z.string().regex(/^[\w-]{1,40}$/), name: z.string().max(60), area: z.enum(['page', 'screen']), pages: z.enum(['home', 'all']),
  motion: z.enum(Object.keys(THEME_MOTIONS)), desktop: place, phone: place.nullable().default(null), showOnPhone: z.boolean(),
};
const item = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('emoji'), value: emoji, ...itemBase }), z.object({ kind: z.literal('sticker'), value: z.enum(Object.keys(THEME_STICKERS)), ...itemBase }),
  z.object({ kind: z.literal('lottie'), value: animation, ...itemBase }), z.object({ kind: z.literal('image'), asset, ...itemBase }),
]);
const moment = z.object({
  ...fromEntries(THEME_MOMENT_CHOICES, choices => z.enum(choices)), ...fromEntries(THEME_MOMENT_RANGES, range),
  source: z.discriminatedUnion('kind', [z.object({ kind: z.literal('emoji'), value: emoji }), z.object({ kind: z.literal('lottie'), value: animation }), z.object({ kind: z.literal('image'), asset })]).nullable().default(null),
});
export const themeConfigSchema = z.object({
  version: z.literal(THEME_VERSION), preset,
  colors: z.object(fromEntries(THEME_COLORS, () => color)),
  design: z.object({ ...fromEntries(THEME_CHOICES, choices => z.enum(choices)), ...fromEntries(THEME_RANGES, ([min, max]) => z.number().int().min(min).max(max)) }),
  showBackground: z.boolean(), showBottom: z.boolean(),
  // Mongoose drops empty objects, so a saved draft without uploads has no assets.
  assets: z.object({ background: asset.optional(), footer: asset.optional() }).default({}),
  items: z.array(item).max(THEME_ITEM_LIMIT, `Place up to ${THEME_ITEM_LIMIT} decorations`).refine(list => new Set(list.map(entry => entry.id)).size === list.length, 'Each decoration needs its own id').default([]),
  moment: moment.default(() => sceneMoment()),
});
export const themeScheduleSchema = z.object({ enabled: z.boolean(), startAt: z.string().datetime().nullable(), endAt: z.string().datetime().nullable(), priority: z.number().int().min(0).max(100) }).refine(v => !v.enabled || (v.startAt && v.endAt && +new Date(v.endAt) > +new Date(v.startAt)), 'Schedule requires an end after its start');
export const themeInputSchema = z.object({ name: z.string().trim().min(1).max(100), draft: themeConfigSchema, schedule: themeScheduleSchema, revision: z.number().int().min(0).optional() });
