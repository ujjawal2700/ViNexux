// Seasonal themes: one small saved design (four colours, artwork, an effect)
// expands into a complete, readable light and dark palette for the storefront.
export const THEME_VERSION = 2;
export const THEME_COLORS = {
  main: { label: 'Main colour', hint: 'Category bar, buttons, links and prices' },
  highlight: { label: 'Festive highlight', hint: 'Badges, small details and moving effects' },
  page: { label: 'Page tint', hint: 'The soft colour behind your products' },
  footer: { label: 'Footer', hint: 'Footer and the ground of the bottom line' },
};
// Local font stacks keep typography available without external font downloads.
export const THEME_FONTS = {
  store: { label: 'Store font', stack: null },
  serif: { label: 'Georgia', stack: 'Georgia, Cambria, serif' },
  rounded: { label: 'Trebuchet MS', stack: '"Trebuchet MS", Verdana, sans-serif' },
  verdana: { label: 'Verdana', stack: 'Verdana, Geneva, sans-serif' },
  palatino: { label: 'Palatino', stack: '"Palatino Linotype", "Book Antiqua", Palatino, serif' },
};
export const THEME_EFFECTS = {
  none: 'No movement', snow: 'Falling snow', sparks: 'Rising sparks', petals: 'Falling petals', confetti: 'Confetti',
  stars: 'Twinkling stars', powder: 'Colour clouds', lanterns: 'Floating lanterns',
};
export const THEME_CHOICES = {
  font: Object.keys(THEME_FONTS), headingFont: Object.keys(THEME_FONTS), effect: Object.keys(THEME_EFFECTS),
  effectAmount: ['light', 'normal', 'rich'], navigation: ['full', 'soft'], corners: ['store', 'square', 'soft', 'round'],
  backgroundFit: ['tile', 'wide'], bottomFit: ['repeat', 'full'],
};
export const THEME_RANGES = { backgroundStrength: [5, 100], backgroundSize: [160, 1200], bottomHeight: [48, 280] };
// --- Decorations -----------------------------------------------------------
// Anything the admin places on the storefront. A position belongs to a section
// of the page (x and y in percent of it), so it lands correctly on every screen.
export const THEME_ITEM_LIMIT = 24;
export const THEME_SPOTS = {
  header: 'Header', hero: 'Banners', brands: 'Brands', trending: 'Trending products', newest: 'New arrivals', products: 'All products', footer: 'Footer',
};
export const THEME_MOTIONS = { still: 'Still', float: 'Float', swing: 'Swing', bounce: 'Bounce', pulse: 'Pulse', twinkle: 'Twinkle', spin: 'Spin', sway: 'Drift' };
export const THEME_STICKERS = {
  diya: 'Diya', rangoli: 'Rangoli', marigold: 'Marigold', firework: 'Firework', skylantern: 'Sky lantern', santa: 'Santa’s sleigh', reindeer: 'Reindeer', pine: 'Christmas tree', snowman: 'Snowman',
  gift: 'Gift', bells: 'Bells', candycane: 'Candy cane', snowflake: 'Snowflake', crescent: 'Crescent moon', lantern: 'Lantern', star: 'Star', gulal: 'Gulal heap', splashpink: 'Pink splash', splashblue: 'Blue splash',
  kite: 'Kite', flag: 'Tricolour ribbon', lotus: 'Lotus', rakhi: 'Rakhi', balloons: 'Balloons',
};
export const THEME_PLACE = { x: [0, 100], y: [-150, 250], size: [16, 900], rotate: [-180, 180] };
// A phone without its own position keeps the same spot at a smaller size.
export const itemPlace = (item, phone) => !phone ? item.desktop : item.phone || { ...item.desktop, size: Math.max(20, Math.round(item.desktop.size * .55)) };
// --- The big festive moment ------------------------------------------------
export const THEME_SCENES = {
  none: { label: 'Nothing', hint: 'No big moment' },
  santa: { label: 'Santa’s sleigh', hint: 'Santa and his reindeer rush across the screen', type: 'cross', seconds: 3 },
  fireworks: { label: 'Fireworks', hint: 'Rockets burst over the whole store', type: 'canvas', seconds: 5 },
  gulal: { label: 'Gulal burst', hint: 'Clouds of colour thrown from both sides', type: 'canvas', seconds: 4 },
  lanterns: { label: 'Rising lanterns', hint: 'Glowing lanterns float up the screen', type: 'rise', seconds: 5 },
  kites: { label: 'Kite flight', hint: 'Three bright kites sail past', type: 'cross', seconds: 4 },
  flypast: { label: 'Tricolour flypast', hint: 'Jets leave saffron, white and green trails', type: 'cross', seconds: 3 },
  rakhi: { label: 'Rolling rakhi', hint: 'A golden rakhi rolls by on its thread', type: 'cross', seconds: 4 },
  custom: { label: 'Your own', hint: 'Send your own picture, animation or emoji across', type: 'cross', seconds: 3 },
};
export const THEME_MOMENT_CHOICES = { scene: Object.keys(THEME_SCENES), often: ['visit', 'home', 'minutes'], direction: ['right', 'left'], size: ['small', 'normal', 'large'] };
export const THEME_MOMENT_RANGES = { seconds: [2, 10], height: [5, 85] };
export const sceneMoment = (scene = 'none', current = {}) => ({ often: 'visit', direction: 'right', size: 'normal', height: 35, source: null, ...current, scene, seconds: THEME_SCENES[scene].seconds || 3 });

const DEFAULT_DESIGN = {
  font: 'store', headingFont: 'store', effect: 'none', effectAmount: 'normal', navigation: 'full', corners: 'soft',
  backgroundFit: 'tile', backgroundStrength: 35, backgroundSize: 480, bottomFit: 'repeat', bottomHeight: 170,
};
const preset = (name, tagline, colors, design = {}, scene = 'none') => ({ name, tagline, colors, scene, design: { ...DEFAULT_DESIGN, ...design } });
export const THEME_PRESETS = {
  diwali: preset('Diwali', 'Rows of glowing diyas and rangoli at dusk', { main: '#8a1c4a', highlight: '#e8a317', page: '#fff6e6', footer: '#2b0f2e' }, { effect: 'sparks', headingFont: 'palatino' }, 'fireworks'),
  holi: preset('Holi', 'Heaps of gulal and bursts of bright colour', { main: '#c2185b', highlight: '#00a7a0', page: '#fdf4ff', footer: '#3a1561' }, { effect: 'powder', corners: 'round' }, 'gulal'),
  eid: preset('Eid', 'A calm mosque skyline under a crescent moon', { main: '#0f5c4d', highlight: '#c99a2e', page: '#f0f8f4', footer: '#08332f' }, { effect: 'stars', headingFont: 'palatino' }, 'lanterns'),
  christmas: preset('Christmas', 'A snowy pine village with warm windows', { main: '#b3202c', highlight: '#1f7a4d', page: '#f2f8f7', footer: '#12382b' }, { effect: 'snow', headingFont: 'serif' }, 'santa'),
  newyear: preset('New Year', 'Fireworks over a midnight city', { main: '#343a94', highlight: '#d9a93a', page: '#f4f5fd', footer: '#11122e' }, { effect: 'confetti' }, 'fireworks'),
  independence: preset('Independence Day', 'Kites above the old fort walls', { main: '#bd4b0b', highlight: '#128047', page: '#fff9f0', footer: '#12284c' }, { effect: 'confetti' }, 'kites'),
  republic: preset('Republic Day', 'Tricolour ribbons around a grand arch', { main: '#1b3f8b', highlight: '#ef7d22', page: '#f5f8ff', footer: '#0e3b26' }, { effect: 'petals' }, 'flypast'),
  raksha: preset('Raksha Bandhan', 'Rakhi threads, beads and lotus blooms', { main: '#a8325e', highlight: '#d9952b', page: '#fff4f3', footer: '#4a1230' }, { effect: 'petals', corners: 'round', headingFont: 'serif' }, 'rakhi'),
  custom: preset('Your own theme', 'A clean start for your own colours and pictures', { main: '#800020', highlight: '#c98a1b', page: '#f8f6f7', footer: '#231a20' }),
};
const has = (object, key) => typeof key === 'string' && Object.hasOwn(object, key);
export function presetConfig(key = 'custom') {
  const name = has(THEME_PRESETS, key) ? key : 'custom';
  const { colors, design, scene } = THEME_PRESETS[name];
  return { version: THEME_VERSION, preset: name, colors: { ...colors }, design: { ...design }, showBackground: true, showBottom: true, assets: {}, items: [], moment: sceneMoment(scene) };
}
export const isCurrentTheme = config => config?.version === THEME_VERSION;
const HEX = /^#[0-9a-f]{6}$/i;
const cleanAsset = asset => typeof asset?.url === 'string' && asset.url.length <= 2000 && /^(https?:\/\/|\/(?!\/))/.test(asset.url)
  ? { url: asset.url, ...(typeof asset.publicId === 'string' ? { publicId: asset.publicId } : {}) } : null;
const clampTo = ([low, high], value) => Math.max(low, Math.min(high, value));
const ANIMATION = /^[a-f0-9]{64}$/;
const cleanValue = (kind, value) => typeof value === 'string' && (kind === 'emoji' ? value.trim().length > 0 && value.length <= 32 : kind === 'sticker' ? has(THEME_STICKERS, value) : ANIMATION.test(value));
export function cleanPlace(place) {
  if (!place || typeof place !== 'object' || !has(THEME_SPOTS, place.spot) || !Object.keys(THEME_PLACE).every(key => Number.isFinite(place[key]))) return null;
  return { spot: place.spot, ...Object.fromEntries(Object.entries(THEME_PLACE).map(([key, range]) => [key, Math.round(clampTo(range, place[key]) * 10) / 10])) };
}
function cleanItem(item) {
  const desktop = cleanPlace(item?.desktop), asset = item?.kind === 'image' ? cleanAsset(item.asset) : null;
  if (!desktop || typeof item.id !== 'string' || !/^[\w-]{1,40}$/.test(item.id) || !(asset || (['emoji', 'sticker', 'lottie'].includes(item.kind) && cleanValue(item.kind, item.value)))) return null;
  return { id: item.id, kind: item.kind, ...(asset ? { asset } : { value: item.value }), name: typeof item.name === 'string' ? item.name.slice(0, 60) : '',
    area: item.area === 'screen' ? 'screen' : 'page', pages: item.pages === 'all' ? 'all' : 'home', motion: has(THEME_MOTIONS, item.motion) ? item.motion : 'still',
    desktop, phone: cleanPlace(item.phone), showOnPhone: item.showOnPhone !== false };
}
function cleanMoment(source, fallback) {
  if (!source || typeof source !== 'object' || !has(THEME_SCENES, source.scene)) return fallback;
  const moment = sceneMoment(source.scene);
  for (const [name, choices] of Object.entries(THEME_MOMENT_CHOICES)) if (choices.includes(source[name])) moment[name] = source[name];
  for (const [name, range] of Object.entries(THEME_MOMENT_RANGES)) if (Number.isFinite(source[name])) moment[name] = clampTo(range, Math.round(source[name]));
  const own = source.source, asset = own?.kind === 'image' ? cleanAsset(own.asset) : null;
  if (asset) moment.source = { kind: 'image', asset };
  else if (['emoji', 'lottie'].includes(own?.kind) && cleanValue(own.kind, own.value)) moment.source = { kind: own.kind, value: own.value };
  return moment;
}
// Every uploaded animation a design uses, so its files are checked and kept.
export const themeAnimations = config => [...(config?.items || []), config?.moment?.source].filter(entry => entry?.kind === 'lottie').map(entry => entry.value);
// Repairs incomplete saved designs. Themes from before version 2 keep only the
// admin's own background and bottom pictures; the retired artwork is dropped.
export function normalizeThemeConfig(config, key) {
  const source = config && typeof config === 'object' && !Array.isArray(config) ? config : {};
  const current = isCurrentTheme(source);
  const base = presetConfig(current ? source.preset : key);
  const pick = slot => { const asset = cleanAsset(source.assets?.[slot]); return asset && !/^\/theme-assets\//.test(asset.url) ? asset : null; };
  base.assets = Object.fromEntries(['background', 'footer'].flatMap(slot => { const asset = pick(slot); return asset ? [[slot, asset]] : []; }));
  if (!current) return base;
  for (const name of Object.keys(base.colors)) if (typeof source.colors?.[name] === 'string' && HEX.test(source.colors[name])) base.colors[name] = source.colors[name];
  for (const name of Object.keys(base.design)) {
    const value = source.design?.[name];
    if (THEME_RANGES[name]) { if (Number.isFinite(value)) base.design[name] = Math.max(THEME_RANGES[name][0], Math.min(THEME_RANGES[name][1], Math.round(value))); }
    else if (THEME_CHOICES[name].includes(value)) base.design[name] = value;
  }
  for (const name of ['showBackground', 'showBottom']) if (typeof source[name] === 'boolean') base[name] = source[name];
  const seen = new Set();
  base.items = (Array.isArray(source.items) ? source.items : []).map(cleanItem).filter(item => item && !seen.has(item.id) && seen.add(item.id)).slice(0, THEME_ITEM_LIMIT);
  base.moment = cleanMoment(source.moment, base.moment);
  return base;
}
// Choosing another festival changes the whole look but never the admin's uploads or decorations.
export function applyThemePreset(current, key) {
  const next = presetConfig(key);
  return { ...next, assets: { ...current?.assets }, items: current?.items || [], moment: current?.moment?.source ? { ...next.moment, source: current.moment.source, ...(current.moment.scene === 'custom' ? { scene: 'custom', seconds: current.moment.seconds } : {}) } : next.moment };
}
// The pictures actually shown: an upload wins over the festival's own artwork.
export function themeArtwork(config) {
  const own = slot => config.preset === 'custom' ? null : `/season/${config.preset}/${slot}.svg`;
  return {
    background: config.showBackground ? config.assets?.background?.url || own('background') : null,
    bottom: config.showBottom ? config.assets?.footer?.url || own('bottom') : null,
    motif: own('motif'),
  };
}

// --- Schedules -------------------------------------------------------------
// All comparisons are absolute UTC instants; the end is exclusive. A manual
// choice (a theme, or "default" for switched off) stays until the next
// scheduled theme starts, so schedules never need to be resumed by hand. A theme
// that was applied early still switches off when its own schedule ends.
export function resolveTheme(campaigns, manualId, now = Date.now(), manualSince = null) {
  const eligible = campaigns.filter(c => isCurrentTheme(c.published) && !c.archived);
  const windows = eligible.filter(c => c.schedule?.enabled && c.schedule.startAt && c.schedule.endAt)
    .map(theme => ({ theme, start: +new Date(theme.schedule.startAt), end: +new Date(theme.schedule.endAt) })).filter(w => w.end > w.start);
  const picked = eligible.find(c => String(c._id) === String(manualId));
  const since = (picked || manualId === 'default') && manualSince ? +new Date(manualSince) : 0;
  const finished = windows.some(w => w.theme === picked && w.end <= now && w.end > since);
  const manual = finished ? null : picked;
  // Saving a schedule whose dates already include today counts as starting now.
  const running = windows.filter(w => w.start <= now && w.end > now && Math.max(w.start, +new Date(w.theme.publishedAt || 0)) > since)
    .sort((a, b) => (b.theme.schedule.priority || 0) - (a.theme.schedule.priority || 0) || b.start - a.start || String(a.theme._id).localeCompare(String(b.theme._id)));
  const selected = running[0]?.theme || manual || null;
  const boundaries = windows.flatMap(w => [w.start, w.end]).filter(t => t > now);
  return { id: selected ? String(selected._id) : null, name: selected?.name || 'Store default', config: selected ? normalizeThemeConfig(selected.published) : null,
    source: running[0] ? 'schedule' : manual ? 'manual' : 'default', nextChangeAt: boundaries.length ? new Date(Math.min(...boundaries)).toISOString() : null };
}

// --- Colour ----------------------------------------------------------------
const channels = hex => [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16));
export const mixColors = (a, b, amount) => { const x = channels(a), y = channels(b); return `#${x.map((v, i) => Math.round(v + (y[i] - v) * amount).toString(16).padStart(2, '0')).join('')}`; };
const luminance = hex => { const [r, g, b] = channels(hex).map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return r * .2126 + g * .7152 + b * .0722; };
export function contrastRatio(a, b) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
}
// Moves a colour towards black or white only as far as readability needs.
export const readable = (color, surfaces, target, ratio) => {
  for (let step = 0; step <= 50; step++) { const next = mixColors(color, target, step / 50); if (surfaces.every(s => contrastRatio(next, s) >= ratio)) return next; }
  return target;
};
const WHITE = '#ffffff', BLACK = '#000000', INK = '#1b2130', NIGHT = '#0d1119';
// The category bar wears the theme's own colour; its text and icons take the
// opposite tone. A literal inverse would vanish on mid tones (grey stays grey).
export function barColors(main) {
  const light = contrastRatio(WHITE, main) >= 4.5;
  return { bar: main, 'bar-text': light ? WHITE : readable(INK, [main], BLACK, 4.5), 'bar-hover': mixColors(main, light ? BLACK : WHITE, .2) };
}
export function themePalette({ main, highlight, page, footer }, dark = false) {
  const footerColor = readable(footer, [WHITE], BLACK, 9);
  const shared = { footer: footerColor, 'footer-text': mixColors(WHITE, highlight, .06), 'footer-icon': readable(highlight, [footerColor], WHITE, 4.5), action: readable(main, [WHITE], BLACK, 5), ...barColors(main) };
  if (dark) {
    const background = readable(mixColors(footerColor, NIGHT, .68), [WHITE], BLACK, 15.5);
    const surface = mixColors(background, WHITE, .06);
    const primary = readable(main, [surface, background], WHITE, 6.5);
    return { ...shared, primary, 'primary-hover': mixColors(primary, WHITE, .3), background, surface, text: '#f1f2f7', muted: readable(mixColors('#a9b1c2', main, .08), [surface, background], WHITE, 6.5), border: mixColors(surface, WHITE, .16), accent: readable(highlight, [surface], WHITE, 4.5) };
  }
  const background = readable(page, [INK], WHITE, 13.5);
  const surface = mixColors(background, WHITE, .82);
  const primary = readable(main, [surface, background], BLACK, 5);
  return { ...shared, primary, 'primary-hover': mixColors(primary, BLACK, .22), background, surface, text: mixColors(INK, main, .08), muted: readable(mixColors('#5c6473', main, .12), [surface, background], BLACK, 5), border: mixColors(background, main, .16), accent: readable(highlight, [surface], BLACK, 3) };
}
export function themeVariables(value, dark = false) {
  const config = normalizeThemeConfig(value);
  const { design, colors } = config, art = themeArtwork(config);
  const url = path => path ? `url(${JSON.stringify(path).replace(/</g, '%3C')})` : 'none';
  return {
    ...Object.fromEntries(Object.entries(themePalette(colors, dark)).map(([key, color]) => [`--store-${key}`, color])),
    ...(THEME_FONTS[design.font].stack ? { '--store-font': THEME_FONTS[design.font].stack } : {}),
    ...(THEME_FONTS[design.headingFont].stack ? { '--store-heading-font': THEME_FONTS[design.headingFont].stack } : {}),
    '--season-main': colors.main, '--season-highlight': colors.highlight,
    '--season-background': url(art.background), '--season-background-size': design.backgroundFit === 'wide' ? 'max(100%, 900px) auto' : `${design.backgroundSize}px auto`,
    '--season-background-repeat': design.backgroundFit === 'wide' ? 'repeat-y' : 'repeat',
    '--season-veil': `${100 - design.backgroundStrength}%`,
    '--season-bottom': url(art.bottom), '--season-bottom-height': `${design.bottomHeight}px`, '--season-motif': url(art.motif),
  };
}
// Values come only from validated colours, numbers, choices and escaped URLs.
export function themeStylesheet(config) {
  const block = (selector, dark) => `${selector}{${Object.entries(themeVariables(config, dark)).map(([key, value]) => `${key}:${value}`).join(';')}}`;
  return `${block('html[data-season]', false)}\n${block('html.dark[data-season]', true)}`;
}
