import React, { useEffect, useRef, useState } from 'react';
import { createLottieStrip } from './lottieStrip.js';
// One uploaded animation, centred in a square box.
export default function LottieBox({ id, onReady }) {
  const canvas = useRef(null), done = useRef(onReady), [ready, setReady] = useState(false);
  useEffect(() => { done.current = onReady; });
  useEffect(() => createLottieStrip(canvas.current, { ids: [id], layout: 'center', speed: 'normal', onReady: count => { setReady(count > 0); done.current?.(count > 0); } }), [id]);
  return <canvas ref={canvas} className="season-lottie" data-ready={ready || undefined} />;
}
