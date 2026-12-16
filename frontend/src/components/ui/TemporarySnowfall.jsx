import React, { useEffect, useState } from 'react';
import Snowfall from 'react-snowfall';
import { useLocation } from 'react-router-dom';

// Temporary holiday trial. Set VITE_TEMPORARY_SNOWFALL=false to disable it.
const enabled = import.meta.env.VITE_TEMPORARY_SNOWFALL !== 'false';
const readConditions = () => ({
  reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  mobile: window.matchMedia('(max-width: 767px)').matches,
  visible: !document.hidden,
});

export default function TemporarySnowfall() {
  const { pathname } = useLocation();
  const [conditions, setConditions] = useState(readConditions);
  useEffect(() => {
    if (!enabled) return undefined;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const viewport = window.matchMedia('(max-width: 767px)');
    const update = () => setConditions(readConditions());
    motion.addEventListener('change', update);
    viewport.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      motion.removeEventListener('change', update);
      viewport.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  if (!enabled || pathname === '/admin' || pathname.startsWith('/admin/') || conditions.reduced || !conditions.visible) return null;
  return <div data-temporary-snowfall aria-hidden="true" style={{ position:'fixed', inset:0, pointerEvents:'none', zIndex:45 }}>
    <Snowfall color="#91a8bf" snowflakeCount={conditions.mobile ? 35 : 70} radius={[0.7,2.8]} speed={[0.5,1.5]} wind={[-0.3,0.7]} opacity={[0.35,0.75]} style={{ pointerEvents:'none' }} />
  </div>;
}
