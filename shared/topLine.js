import { DEFAULT_LOTTIE } from './topLineAnimation.js';
import { readable } from './seasonalThemes.js';

export const TOP_LINE_SPEEDS = Object.freeze(['slow', 'normal', 'fast']);
export const TOP_LINE_FONT_WEIGHTS = Object.freeze(['regular', 'bold']);
export const TOP_LINE_FONT_STYLES = Object.freeze(['normal', 'italic']);
export const TOP_LINE_LETTER_SPACINGS = Object.freeze([
  { value: 'normal', label: 'Normal', css: 'normal' }, { value: 'wide', label: 'Wide', css: '.06em' }, { value: 'wider', label: 'Extra wide', css: '.14em' },
]);
export const TOP_LINE_FONT_SIZES = Object.freeze({ min: 14, max: 32 });
// Bundled with the site, so every phone and computer shows the same letters.
export const TOP_LINE_FONT_GROUPS = Object.freeze([
  { label: 'Simple', fonts: [
    { value: 'theme', label: 'Website font', css: 'inherit', regular: 500, bold: 700 },
    { value: 'sans', label: 'Modern', css: '"Montserrat", Arial, sans-serif', regular: 500, bold: 800 },
    { value: 'poppins', label: 'Clean', css: '"Poppins", Arial, sans-serif', regular: 500, bold: 700 },
    { value: 'rounded', label: 'Rounded', css: '"Fredoka", "Trebuchet MS", sans-serif', regular: 500, bold: 700 },
    { value: 'condensed', label: 'Condensed', css: '"Oswald", "Arial Narrow", sans-serif', regular: 400, bold: 700 },
  ] },
  { label: 'Elegant', fonts: [
    { value: 'serif', label: 'Classic serif', css: '"Roboto Slab", Georgia, serif', regular: 500, bold: 800 },
    { value: 'playfair', label: 'Elegant', css: '"Playfair Display", Georgia, serif', regular: 500, bold: 800 },
    { value: 'cinzel', label: 'Royal', css: '"Cinzel", Georgia, serif', regular: 500, bold: 800 },
    { value: 'abril', label: 'Magazine', css: '"Abril Fatface", Georgia, serif', regular: 400, bold: 700 },
  ] },
  { label: 'Bold & fun', fonts: [
    { value: 'anton', label: 'Headline', css: '"Anton", Impact, sans-serif', regular: 400, bold: 700 },
    { value: 'bebas', label: 'Tall', css: '"Bebas Neue", Impact, sans-serif', regular: 400, bold: 700 },
    { value: 'display', label: 'Poster', css: '"Bungee", Impact, sans-serif', regular: 400, bold: 700 },
    { value: 'righteous', label: 'Retro', css: '"Righteous", sans-serif', regular: 400, bold: 700 },
    { value: 'orbitron', label: 'Futuristic', css: '"Orbitron", sans-serif', regular: 500, bold: 800 },
    { value: 'monospace', label: 'Monospace', css: '"Space Mono", "Courier New", monospace', regular: 400, bold: 700 },
    { value: 'pixel', label: 'Pixel', css: '"Press Start 2P", monospace', regular: 400, bold: 700, sample: 'Sale' },
    { value: 'festive', label: 'Christmas', css: '"Mountains of Christmas", cursive', regular: 700, bold: 900 },
  ] },
  { label: 'Handwritten', fonts: [
    { value: 'script', label: 'Handwritten', css: '"Pacifico", cursive', regular: 400, bold: 700 },
    { value: 'lobster', label: 'Signboard', css: '"Lobster", cursive', regular: 400, bold: 700 },
    { value: 'dancing', label: 'Flowing', css: '"Dancing Script", cursive', regular: 500, bold: 700 },
    { value: 'vibes', label: 'Calligraphy', css: '"Great Vibes", cursive', regular: 400, bold: 700 },
    { value: 'caveat', label: 'Notebook', css: '"Caveat", cursive', regular: 500, bold: 700 },
    { value: 'marker', label: 'Marker', css: '"Permanent Marker", cursive', regular: 400, bold: 700 },
  ] },
  { label: 'Hindi & English', fonts: [
    { value: 'baloo', label: 'Friendly Hindi', css: '"Baloo 2", sans-serif', regular: 500, bold: 800, sample: 'सेल Sale' },
    { value: 'tiro', label: 'Classic Hindi', css: '"Tiro Devanagari Hindi", serif', regular: 400, bold: 700, sample: 'सेल Sale' },
  ] },
]);
export const TOP_LINE_FONT_FAMILIES = Object.freeze(TOP_LINE_FONT_GROUPS.flatMap(group => group.fonts));
export const DEFAULT_TOP_LINE = Object.freeze({ enabled: false, text: '', animation: 'static', textSpeed: 'normal', textColor: '', textIntensity: 100,
  fontSize: 16, fontWeight: 'regular', fontStyle: 'normal', fontFamily: 'theme', underline: false, uppercase: false, letterSpacing: 'normal', lottie: DEFAULT_LOTTIE });
export const TOP_LINE_MAX_LENGTH = 500;

/** Saved settings in today's shape. Fields from the old dot-grid line are dropped, and its tiny sizes (12 was the default) become the normal size. */
export function topLineSettings(saved) {
  const settings = Object.fromEntries(Object.entries(DEFAULT_TOP_LINE).map(([key, value]) => [key, saved?.[key] ?? value]));
  return settings.fontSize < TOP_LINE_FONT_SIZES.min ? { ...settings, fontSize: DEFAULT_TOP_LINE.fontSize } : settings;
}

/** The admin's colour, shifted only as far as the light and dark bars need to stay readable. */
export const topLineInks = color => /^#[\da-f]{6}$/i.test(color || '') ? { light: readable(color, ['#f3f4f6'], '#000000', 4.5), dark: readable(color, ['#272e3d'], '#ffffff', 4.5) } : null;

export const hasTopLineMessage = topLine => Boolean(topLine?.enabled && String(topLine.text || '').trim());
function greetingFor(user) {
  if (!['customer', 'installer', 'dealer'].includes(user?.role)) return '';
  const name = String(user.fullName || user.name || '').trim();
  const firm = user.role === 'dealer' ? String(user.companyName || '').trim() : '';
  const who = [firm, name].filter((part, index, parts) => part && parts.indexOf(part) === index).join(' - ');
  return who ? `Welcome ${who}` : '';
}
/** The admin's message, or a welcome while none is set. Visitors without a name are welcomed to the store. */
export function topLineFor(topLine, user, websiteName) {
  const settings = topLineSettings(topLine);
  if (hasTopLineMessage(settings)) return settings;
  const greeting = greetingFor(user);
  return { ...settings, enabled: true, text: greeting || `Welcome to ${websiteName || 'VI Nexus'}`, personal: Boolean(greeting) };
}
