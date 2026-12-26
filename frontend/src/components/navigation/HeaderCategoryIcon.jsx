import React, { useEffect, useState } from 'react';
import BrowseIcon, { browseIconKind } from './BrowseIcon';
import { cachedIcon, loadIcon } from '../../utils/iconCutout';

// Bold category pictograms, based on the supplied router, CCTV, cable and drive references.
const drawings = {
  router: <><path d="M3 14V5m18 9V5M7 5q5-5 10 0M9 8q3-3 6 0"/><rect x="2" y="14" width="20" height="7" rx="2"/><path d="M15 17.5h4"/><circle cx="6" cy="17.5" r=".7"/><circle cx="10" cy="17.5" r=".7"/><circle cx="12" cy="11" r=".7"/></>,
  cable: <><path d="M16 5H7a5 5 0 0 0 0 10h10a3 3 0 0 1 0 6H8"/><path d="M16 3h5v4h-5zM3 19h5v4H3z"/></>,
  network: <><path d="m3 13 4-7h10l4 7"/><rect x="2" y="13" width="20" height="7" rx="1"/><path d="M5 16h2v2H5zm6 0h2v2h-2zm6 0h2v2h-2z"/></>,
  storage: <><path d="m3 14 3-10h12l3 10"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M6 17.5h3"/><circle cx="16" cy="17.5" r=".7"/><circle cx="19" cy="17.5" r=".7"/></>,
  recorder: <><path d="m3 14 3-10h12l3 10"/><rect x="3" y="14" width="18" height="7" rx="2"/><circle cx="16" cy="17.5" r=".7"/><circle cx="19" cy="17.5" r=".7"/></>,
  power: <><path d="m9 9 6 6-3 3a4.2 4.2 0 0 1-6-6zm3 3 4-4m-1 7 4-4M6 18q-4 4-4-2V12a10 10 0 1 1 10 10"/></>,
  camera: <><path d="M2 5h20v5H2zM4 10v3a8 8 0 0 0 16 0v-3"/><circle cx="12" cy="15" r="4"/><circle cx="12" cy="15" r=".8"/></>,
  wireless: <><path d="M2 7h13v4H2zM4 11v3a7 7 0 0 0 14 0v-1"/><circle cx="11" cy="15" r="3"/><circle cx="18" cy="6" r="5"/><path d="M15.5 5q2.5-2.5 5 0m-3.8 2q1.3-1.3 2.6 0"/><circle cx="18" cy="8.6" r=".4"/></>,
  accessories: <><ellipse cx="9" cy="5" rx="7" ry="3"/><path d="M2 5v13c0 3 7 4 10 2M2 11q5 4 10 1"/><circle cx="17" cy="16" r="4"/><path d="M17 10v2m0 8v2m-6-6h2m8 0h2m-10-4 1.5 1.5m5 5L22 21m0-10-2.5 2.5m-5 5L12 21"/></>,
  all: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
};

// Uploaded icons sit directly on the page like the drawings above, with no tile.
// `tint` gives even multi-colour artwork the text colour, for the themed category bar.
function UploadedIcon({ icon, size, tint, onError }) {
  const [loaded, setLoaded] = useState(null);
  useEffect(() => { let current = true; loadIcon(icon).then(art => { if (current) setLoaded({ icon, art }); }); return () => { current = false; }; }, [icon]);
  const art = cachedIcon(icon) || (loaded?.icon === icon ? loaded.art : null);
  const masked = Boolean(art?.mask && (art.mono || tint));
  const state = !art ? 'is-loading' : masked ? 'is-mono' : '';
  const mask = masked ? { WebkitMaskImage: `url("${art.mask}")`, maskImage: `url("${art.mask}")` } : undefined;
  return <img className={`header-category-icon header-category-icon-upload ${state}`} src={art?.src && !masked ? art.src : icon} data-icon={icon} style={mask} alt="" width={size} height={size} onError={onError} />;
}

export default function HeaderCategoryIcon({ name, icon, size = 21, fallback, tint = false }) {
  const [failedUrl, setFailedUrl] = useState(null);
  if (icon && failedUrl !== icon) return <UploadedIcon icon={icon} size={size} tint={tint} onError={() => setFailedUrl(icon)} />;
  // Main and sub categories pass their own default artwork.
  if (fallback !== undefined) return fallback;
  const kind = browseIconKind(name);
  if (!drawings[kind]) return <BrowseIcon name={name} size={size}/>;
  return <svg className="header-category-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{drawings[kind] || drawings.all}</svg>;
}
