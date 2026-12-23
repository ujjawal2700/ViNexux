import { readFile } from 'node:fs/promises';
import mongoose from 'mongoose';
import { WebsiteSettings } from '../models/WebsiteSettings.js';

const bundled = new URL('../assets/pos/invoice-logo.jpg', import.meta.url);
const RETRY_AFTER = 60_000;
let saved = {};

/** The logo printed on PDFs: the admin's upload, or the bundled one if it is unavailable. */
export async function websiteLogo() {
  try {
    const settings = mongoose.connection.readyState === 1
      ? await WebsiteSettings.findOne({ singletonKey: 'primary' }).select('logo').lean() : null;
    const url = settings?.logo?.url || '';
    if (url.startsWith('https://')) {
      if (saved.url !== url || (!saved.image && Date.now() - saved.at > RETRY_AFTER)) {
        saved = { url, at: Date.now() };
        const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const { default: sharp } = await import('sharp');
        // PDFs cannot embed WebP, and the pages are always white.
        const image = await sharp(Buffer.from(await response.arrayBuffer()), { limitInputPixels: 40_000_000 })
          .flatten({ background: '#ffffff' }).resize({ width: 600, height: 600, fit: 'inside', withoutEnlargement: true }).png().toBuffer();
        saved = { url, image };
      }
      if (saved.image) return saved.image;
    }
  } catch (error) { console.warn(`[WebsiteLogo] Using the bundled logo: ${error.message}`); }
  return readFile(bundled);
}
