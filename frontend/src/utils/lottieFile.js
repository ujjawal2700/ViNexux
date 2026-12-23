import { LOTTIE_MAX_BYTES, sanitizeLottie } from '../../../shared/topLineAnimation.js';

const IMAGE_TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
const UNPACKED_LIMIT = 12 * 1024 * 1024;
const base64 = bytes => { let text = ''; for (let at = 0; at < bytes.length; at += 32768) text += String.fromCharCode(...bytes.subarray(at, at + 32768)); return btoa(text); };

// Reads Lottie JSON and .lottie archives, with archive images embedded.
export async function readLottieFile(file) {
  if (file.size > LOTTIE_MAX_BYTES) throw new Error('Choose an animation under 2 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let source;
  try {
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
      const { unzipSync, strFromU8 } = await import('fflate');
      let total = 0;
      const files = unzipSync(bytes, { filter: entry => {
        if (!/^(?:a|animations|i|images)\//.test(entry.name)) return false;
        total += entry.originalSize; if (total > UNPACKED_LIMIT) throw new Error('too large');
        return true;
      } });
      const name = Object.keys(files).filter(key => /^(?:a|animations)\/.+\.json$/.test(key)).sort()[0];
      source = JSON.parse(strFromU8(files[name]));
      for (const asset of source.assets || []) {
        if (Array.isArray(asset.layers) || typeof asset.p !== 'string' || asset.p.startsWith('data:')) continue;
        const image = files[`i/${asset.p}`] || files[`images/${asset.p}`], type = IMAGE_TYPES[asset.p.split('.').pop().toLowerCase()];
        if (image && type) Object.assign(asset, { p: `data:${type};base64,${base64(image)}`, u: '', e: 1 });
      }
    } else source = JSON.parse(new TextDecoder().decode(bytes));
  } catch { throw new Error('This file could not be read. Choose a Lottie .json or .lottie file.'); }
  const animation = sanitizeLottie(source);
  if (new Blob([JSON.stringify(animation)]).size > LOTTIE_MAX_BYTES) throw new Error('This animation is over 2 MB after unpacking. Choose a simpler one.');
  return animation;
}
