import { DEFAULT_LOTTIE } from './topLineAnimation.js';

export const TOP_LINE_EFFECTS = Object.freeze([
  { value: 'none', label: 'No dots' },
  { value: 'floating-dots', label: 'Floating dots' },
  { value: 'water-drops', label: 'Water drops' },
  { value: 'rain', label: 'Dot rain' },
  { value: 'snow', label: 'Snowfall dots' },
  { value: 'bubbles', label: 'Rising bubbles' },
  { value: 'ripples', label: 'Water ripples' },
  { value: 'orbit', label: 'Orbiting dots' },
  { value: 'drift', label: 'Drifting dots' },
]);
export const TOP_LINE_SPEEDS = Object.freeze(['slow', 'normal', 'fast']);
export const TOP_LINE_DENSITIES = Object.freeze(['light', 'medium', 'dense']);
export const TOP_LINE_FONT_WEIGHTS = Object.freeze(['regular', 'bold']);
export const TOP_LINE_FONT_STYLES = Object.freeze(['normal', 'italic']);
// Bundled with the site, so every phone and computer shows the same letters.
export const TOP_LINE_FONT_FAMILIES = Object.freeze([
  { value: 'theme', label: 'Website font', css: 'inherit' },
  { value: 'sans', label: 'Modern', css: '"Montserrat", Arial, sans-serif', regular: 500, bold: 800 },
  { value: 'condensed', label: 'Condensed', css: '"Oswald", "Arial Narrow", sans-serif', regular: 400, bold: 700 },
  { value: 'serif', label: 'Classic serif', css: '"Roboto Slab", Georgia, serif', regular: 500, bold: 800 },
  { value: 'rounded', label: 'Rounded', css: '"Fredoka", "Trebuchet MS", sans-serif', regular: 500, bold: 700 },
  { value: 'monospace', label: 'Monospace', css: '"Space Mono", "Courier New", monospace', regular: 400, bold: 700 },
  { value: 'pixel', label: 'Pixel', css: '"Press Start 2P", monospace', regular: 400, bold: 700 },
  { value: 'display', label: 'Poster', css: '"Bungee", Impact, sans-serif', regular: 400, bold: 700 },
  { value: 'script', label: 'Handwritten', css: '"Pacifico", cursive', regular: 400, bold: 700 },
  { value: 'festive', label: 'Christmas', css: '"Mountains of Christmas", cursive', regular: 700, bold: 900 },
]);
export const DEFAULT_TOP_LINE = Object.freeze({ enabled: false, text: '', animation: 'static',
  textSpeed: 'normal', textColor: '', textIntensity: 100, fontSize: 12, fontWeight: 'regular', fontStyle: 'normal', fontFamily: 'theme', underline: false, effect: 'floating-dots', effectSpeed: 'normal', effectDensity: 'medium', motionPreset: 'none', graphic: null, graphicLabel: '', lottie: DEFAULT_LOTTIE });
export const TOP_LINE_MAX_LENGTH = 500;

export const TOP_LINE_MOTION_PRESETS = Object.freeze([
  { value: 'none', label: 'Steady dots' }, { value: 'wave', label: 'Gentle wave' },
  { value: 'assemble', label: 'Gather & form' }, { value: 'ripple', label: 'Ripple reveal' },
  { value: 'shimmer', label: 'Soft shimmer' },
]);

/** Shown to signed-in shoppers while the admin has no custom message. */
export function topLineGreeting(user) {
  if (!['customer', 'installer', 'dealer'].includes(user?.role)) return '';
  const name = String(user.fullName || user.name || '').trim();
  const firm = user.role === 'dealer' ? String(user.companyName || '').trim() : '';
  const who = [firm, name].filter((part, index, parts) => part && parts.indexOf(part) === index).join(' - ');
  return who ? `Welcome ${who}` : '';
}
export function topLineFor(topLine, user) {
  const settings = { ...DEFAULT_TOP_LINE, ...topLine };
  if (settings.enabled && String(settings.text || '').trim()) return settings;
  const greeting = topLineGreeting(user);
  return greeting ? { ...settings, enabled: true, text: greeting, graphic: settings.enabled ? settings.graphic : null, personal: true } : settings;
}
