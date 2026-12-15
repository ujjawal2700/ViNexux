import React, { useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';

export default function OfferPoster({ src, alt, className = '' }) {
  const [failedSrc, setFailedSrc] = useState(null);
  return <div className={`offer-art ${className}`}>
    {src && failedSrc !== src ? <img src={src} alt={alt} onError={() => setFailedSrc(src)} /> : <div className="offer-art-placeholder"><ImageIcon size={28} strokeWidth={1.3} /><span>{src ? 'Poster unavailable' : 'Your campaign poster'}</span></div>}
  </div>;
}
