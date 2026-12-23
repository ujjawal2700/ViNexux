// Courier URLs are snapshots on orders; changing a partner never rewrites past dispatches.
export function trackingUrl(template, trackingId) {
  if (!template || !trackingId?.trim()) return '';
  if (!template.includes('{trackingId}')) throw new Error('Tracking link must contain {trackingId}.');
  if (/[{}]/.test(new URL(template).host)) throw new Error('Tracking ID belongs in the URL path or query.');
  const url = new URL(template.replaceAll('{trackingId}', encodeURIComponent(trackingId.trim())));
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || /[{}]/.test(url.host)) throw new Error('Use an HTTP or HTTPS tracking link.');
  return url.href;
}
export function stateBasePrice(partner, state) {
  return partner?.statePrices?.find(rate => rate.state.trim().toLowerCase() === String(state || '').trim().toLowerCase())?.price ?? null;
}
