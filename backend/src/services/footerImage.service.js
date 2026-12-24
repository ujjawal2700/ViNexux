import { createHash } from 'node:crypto';
import { getPublicFooterContent } from './cms.service.js';

// Footer images are served from the store's own address, so shoppers never see
// where the files are stored. Only our image host is ever fetched.
const MAX_BYTES = 5 * 1024 * 1024, KEEP = 20;
const cached = new Map();
const hosted = url => { try { const parsed = new URL(url); return parsed.protocol === 'https:' && parsed.hostname === 'res.cloudinary.com' && !parsed.port && !parsed.username; } catch { return false; } };
const imageId = url => createHash('sha256').update(url).digest('hex');
const maskUrl = url => hosted(url) ? `/content/footer-image/${imageId(url)}` : url;
const maskLinks = links => links?.map(link => link.iconUrl ? { ...link, iconUrl: maskUrl(link.iconUrl) } : link);

export const maskFooterImages = footer => footer && ({
  ...footer,
  bankAccounts: footer.bankAccounts?.map(bank => bank.qrCodeUrl ? { ...bank, qrCodeUrl: maskUrl(bank.qrCodeUrl) } : bank),
  socialLinks: maskLinks(footer.socialLinks), quickLinks: maskLinks(footer.quickLinks), legalLinks: maskLinks(footer.legalLinks),
});

export async function getFooterImage(id, { fetcher = fetch } = {}) {
  if (!/^[a-f0-9]{64}$/.test(id)) return null;
  const footer = await getPublicFooterContent();
  const urls = [...(footer?.bankAccounts || []).map(bank => bank.qrCodeUrl), ...[footer?.socialLinks, footer?.quickLinks, footer?.legalLinks].flatMap(links => (links || []).map(link => link.iconUrl))];
  const url = urls.find(value => value && hosted(value) && imageId(value) === id);
  if (!url) return null;
  if (cached.has(id)) return cached.get(id);
  let image = null;
  try {
    const response = await fetcher(url, { redirect: 'error', signal: AbortSignal.timeout(10000) });
    const type = response.headers.get('content-type')?.split(';')[0].trim() || '';
    if (response.ok && /^image\/[a-z0-9.+-]+$/.test(type) && Number(response.headers.get('content-length') || 0) <= MAX_BYTES) {
      const data = Buffer.from(await response.arrayBuffer());
      if (data.length && data.length <= MAX_BYTES) image = { type, data };
    }
  } catch { return null; }
  if (image) { if (cached.size >= KEEP) cached.delete(cached.keys().next().value); cached.set(id, image); }
  return image;
}
