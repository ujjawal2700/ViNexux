// Hand-drawn two-tone icons for the catalogue. Lines follow the text color;
// one filled detail per icon carries its own accent so categories differ at a glance.
const ICONS = {
  all: ['#800020', <><rect className="tone" x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect className="tone" x="13.5" y="13.5" width="7" height="7" rx="2"/></>],
  wireless: ['#e08a00', <><circle className="tone" cx="18" cy="6" r="2.6"/><path d="M18 1.6v.6M22.4 6h-.6M21.1 2.9l-.4.4"/><rect x="2.5" y="10" width="12.5" height="7" rx="2.5"/><circle cx="6.8" cy="13.5" r="1.5"/><path d="M15 12.2l4-1.5v5.6l-4-1.5M8.5 17v3.5M5 20.5h7M5 6.6a6 6 0 0 1 7 0"/></>],
  recorder: ['#2563eb', <><rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M2.5 13.5h19M6 18v1.7M18 18v1.7"/><circle className="tone" cx="6.7" cy="9.8" r="1.7"/><path d="M11 9.8h7M15.5 15.8h2.5"/></>],
  camera: ['#0891b2', <><path d="M3.5 5h17v3.5h-17z"/><path d="M5 8.5a7 7 0 0 0 14 0"/><circle className="tone" cx="12" cy="11" r="2.7"/><path d="M9 19.5h6"/></>],
  network: ['#7c3aed', <><rect className="tone" x="9" y="3" width="6" height="5" rx="1.5"/><rect x="2.5" y="16" width="6" height="5" rx="1.5"/><rect x="15.5" y="16" width="6" height="5" rx="1.5"/><path d="M12 8v4M5.5 16v-2.5A1.5 1.5 0 0 1 7 12h10a1.5 1.5 0 0 1 1.5 1.5V16"/></>],
  storage: ['#059669', <><path d="M7 2.8h8.2L19.5 7v12.2a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4.8a2 2 0 0 1 2-2z"/><path d="M8.5 6v3M11.5 6v3M14.5 6v3"/><rect className="tone" x="8" y="13" width="8.5" height="5" rx="1.2"/></>],
  power: ['#ca8a04', <><rect x="4" y="3" width="16" height="18" rx="3"/><path className="tone" d="M13 6.2l-4.2 6h3l-.8 5.6 4.4-6.6h-3.2z"/></>],
  cable: ['#dc2626', <><rect className="tone" x="3" y="3" width="6" height="7" rx="1.5"/><path d="M6 10v4.5a4 4 0 0 0 8 0v-5a3.5 3.5 0 0 1 7 0V14"/><rect x="18" y="14" width="6" height="7" rx="1.5" transform="translate(-1 0)"/></>],
  router: ['#4f46e5', <><rect x="2.5" y="13" width="19" height="7" rx="2.2"/><path d="M6.5 13V7M17.5 13V7M10 7.2a3 3 0 0 1 4 0M8.7 4.6a6 6 0 0 1 6.6 0M14 16.5h3.5"/><circle className="tone" cx="7" cy="16.5" r="1.6"/></>],
  accessories: ['#db2777', <><circle className="tone" cx="8" cy="8" r="2.4"/><path d="M8 2.8v1.6M8 11.6v1.6M2.8 8h1.6M11.6 8h1.6M4.3 4.3l1.1 1.1M10.6 10.6l1.1 1.1M11.7 4.3l-1.1 1.1M5.4 10.6l-1.1 1.1"/><path d="M14 13.5l6.2 6.2M20.5 12.8a3.3 3.3 0 0 0-4.6 4.2l-4 4"/></>],
  display: ['#0284c7', <><rect x="2.5" y="4" width="19" height="13" rx="2.5"/><path className="tone" d="M6 13.5l3.5-4 2.6 2.6L15 8.500l3 5z"/><path d="M12 17v3.500M8 20.500h8"/></>],
  computer: ['#0f766e', <><rect x="4" y="4.500" width="16" height="11" rx="2"/><rect className="tone" x="7" y="7.500" width="6" height="5" rx="1"/><path d="M2 19.500h20l-2-4H4z"/></>],
  ethernet: ['#dc2626', <><path d="M5 9h14v9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path className="tone" d="M9 3.500h6V9H9z"/><path d="M8.500 13v3.500M12 13v3.500M15.500 13v3.500"/></>],
  hdmi: ['#2563eb', <><path d="M3 7.500h18v5l-3 4H6l-3-4z"/><rect className="tone" x="7" y="10" width="10" height="3" rx="1"/></>],
  coax: ['#ca8a04', <><circle cx="12" cy="12" r="8.500"/><circle className="tone" cx="12" cy="12" r="3"/><path d="M12 3.500v2.300M12 18.200v2.300M3.500 12h2.300M18.200 12h2.300"/></>],
  plug: ['#ea580c', <><path d="M9 3v4.500M15 3v4.500M12 16v5"/><path className="tone" d="M6 7.500h12v3a6 6 0 0 1-12 0z"/></>],
  collection: ['#64748b', <><path className="tone" d="M12 3l8.500 4.500L12 12 3.500 7.500z"/><path d="M3.500 12l8.500 4.500 8.500-4.500M3.500 16.300l8.500 4.500 8.500-4.500"/></>],
};
const RULES = [
  [/^all\b/, 'all'], [/hdmi|vga|display ?port/, 'hdmi'], [/\bbnc\b|\bdc\b|coax|3\s*\+\s*1/, 'coax'], [/\bcat[\s-]?\d|rj-?45|patch|ethernet|\blan\b/, 'ethernet'],
  [/power (?:cable|cord)|adapt[eo]r|plug|connector/, 'plug'], [/(?:4g|wi-?fi|solar|wireless).*|sim cam/, 'wireless'], [/nvr|dvr|recorder/, 'recorder'],
  [/display|monitor|screen|\btv\b|projector/, 'display'], [/camera|cctv|dome|bullet|ptz|security/, 'camera'], [/router|modem/, 'router'],
  [/network|switch|poe|access point|fib(?:er|re)/, 'network'], [/storage|hdd|ssd|hard|memory|sd card|pen ?drive/, 'storage'], [/power|ups|smps|batter/, 'power'],
  [/cable|wire/, 'cable'], [/laptop|desktop|computer|software/, 'computer'], [/accessor|bracket|mount|rack|tool/, 'accessories'],
];
export const browseIconKind = (name = '', fallback = 'collection') => {
  const text = String(name).toLowerCase().trim();
  // "Wi-Fi router" is a router; "4G/Wi-Fi/Solar camera" is a wireless camera.
  if (/router|modem/.test(text)) return 'router';
  return RULES.find(([pattern]) => pattern.test(text))?.[1] || fallback;
};
export default function BrowseIcon({ name, fallback, size = 20 }) {
  const [accent, drawing] = ICONS[browseIconKind(name, fallback)];
  return <svg className="browse-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.700" strokeLinecap="round" strokeLinejoin="round" style={{ '--tone': accent }} aria-hidden="true" focusable="false">{drawing}</svg>;
}
