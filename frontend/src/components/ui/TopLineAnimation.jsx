import { useEffect, useRef, useState } from 'react';
import { DEFAULT_LOTTIE } from '../../../../shared/topLineAnimation.js';
import { createLottieStrip } from './lottieStrip.js';
import './TopLineAnnouncement.css';

export default function TopLineAnimation({ config }) {
  const { enabled, animations, height, layout, speed } = { ...DEFAULT_LOTTIE, ...config };
  const ids = (animations || []).map(animation => animation.id).join(',');
  return enabled && ids ? <Strip key={`${ids}|${layout}|${speed}`} ids={ids} height={height} layout={layout} speed={speed} /> : null;
}

function Strip({ ids, height, layout, speed }) {
  const canvasRef = useRef(null), [ready, setReady] = useState(null);
  useEffect(() => createLottieStrip(canvasRef.current, { ids: ids.split(','), layout, speed, onReady: setReady }), [ids, layout, speed]);
  // Space is reserved while loading; an unavailable animation leaves no gap.
  return <div className="top-line-animation" data-ready={ready ?? 'loading'} hidden={ready === 0} style={{ height }} aria-hidden="true"><canvas ref={canvasRef} /></div>;
}
