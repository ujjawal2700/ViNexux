export const LOTTIE_MAX_BYTES = 2 * 1024 * 1024;
export const LOTTIE_MAX_ANIMATIONS = 6;
export const LOTTIE_CONTENT_TYPE = 'application/vnd.lottie+json';
export const LOTTIE_HEIGHTS = Object.freeze([24, 32, 40]);
export const LOTTIE_LAYOUTS = Object.freeze([
  { value: 'repeat', label: 'Repeat across' }, { value: 'center', label: 'Center' },
  { value: 'travel-right', label: 'Move right' }, { value: 'travel-left', label: 'Move left' },
]);
export const DEFAULT_LOTTIE = Object.freeze({ enabled: false, animations: Object.freeze([]), height: 24, layout: 'repeat', speed: 'normal' });

const TOP_LEVEL = ['v', 'fr', 'ip', 'op', 'w', 'h', 'nm', 'ddd', 'assets', 'layers', 'markers', 'fonts', 'chars'];
const EMBEDDED_IMAGE = /^data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i;
const fail = message => { throw new Error(message); };
const number = (value, low, high) => typeof value === 'number' && Number.isFinite(value) && value >= low && value <= high;

// Keep drawing data only: no expressions (code), remote fonts or remote images.
// The storefront therefore never runs or requests anything named by an upload.
export function sanitizeLottie(source) {
  const invalid = 'This is not a valid Lottie animation. Export it as Lottie JSON or .lottie and try again.';
  if (!source || typeof source !== 'object' || Array.isArray(source) || !Array.isArray(source.layers) || !source.layers.length) fail(invalid);
  if (!number(source.w, 1, 8192) || !number(source.h, 1, 8192) || !number(source.fr, 1, 240) || !number(source.ip, -1e5, 1e6) || !number(source.op, source.ip + 1, 1e6)) fail(invalid);
  if ((source.op - source.ip) / source.fr > 120) fail('Choose an animation shorter than two minutes.');
  const copy = (value, depth) => {
    if (depth > 80) fail('This animation is nested too deeply. Simplify it and try again.');
    if (Array.isArray(value)) return value.map(item => copy(item, depth + 1));
    if (!value || typeof value !== 'object') return value;
    const result = {};
    for (const [key, item] of Object.entries(value)) {
      if (['__proto__', 'constructor', 'prototype', 'fPath', 'fOrigin', 'origin'].includes(key) || (key === 'x' && typeof item === 'string')) continue;
      result[key] = copy(item, depth + 1);
    }
    return result;
  };
  const clean = copy(Object.fromEntries(TOP_LEVEL.filter(key => source[key] !== undefined).map(key => [key, source[key]])), 0);
  clean.v = typeof clean.v === 'string' ? clean.v : '5.7.0';
  if (clean.assets !== undefined && !Array.isArray(clean.assets)) fail(invalid);
  clean.assets = (clean.assets || []).filter(asset => asset && typeof asset === 'object' && (Array.isArray(asset.layers) || asset.w !== undefined || String(asset.p || '').startsWith('data:image')));
  for (const asset of clean.assets) if (!Array.isArray(asset.layers)) {
    if (!EMBEDDED_IMAGE.test(String(asset.p || ''))) fail('This animation links to separate image files. Export it with images embedded, or use the .lottie file.');
    asset.u = ''; asset.e = 1;
  }
  return clean;
}
