import React, { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import useTheme from '../../hooks/useTheme';

const appearance = dark => dark
  ? { colors: ['#f8fbff', '#cee4ff'], opacity: [.58, .92], size: [5, 16] }
  : { colors: ['#728ca9', '#8da8c6'], opacity: [.38, .72], size: [4, 15] };

// One permanent storefront canvas; changing appearance recolours existing flakes.
export default function StorefrontSnowfall({ amount = 1 }) {
  const host = useRef(null), engine = useRef(null);
  const { pathname } = useLocation();
  const { isDark } = useTheme();
  const latestDark = useRef(isDark);
  const allowed = !pathname.startsWith('/admin');
  useEffect(() => {
    latestDark.current = isDark;
    engine.current?.update(appearance(isDark));
  }, [isDark]);
  useEffect(() => {
    if (!allowed || !host.current) return undefined;
    let cancelled = false;
    const viewport = window.matchMedia('(max-width: 767px)');
    const resize = () => engine.current?.update({ count: Math.round((viewport.matches ? 10 : 24) * amount) });
    import('falling-snow').then(({ Snowfall }) => {
      if (cancelled || !host.current) return;
      engine.current = new Snowfall({ container: host.current, flake: 'mixed', count: Math.round((viewport.matches ? 10 : 24) * amount),
        speed: .7, wind: .18, depth: .45, ...appearance(latestDark.current),
        zIndex: 1, respectReducedMotion: true });
    }).catch(() => { /* A failed decorative chunk must not block shopping. */ });
    viewport.addEventListener('change', resize);
    return () => { cancelled = true; engine.current?.destroy(); engine.current = null; viewport.removeEventListener('change', resize); };
  }, [allowed, amount]);
  if (!allowed) return null;
  return <div ref={host} data-storefront-snowfall aria-hidden="true" style={{ position: 'fixed', inset: 0, zIndex: 60, pointerEvents: 'none', overflow: 'hidden' }} />;
}
