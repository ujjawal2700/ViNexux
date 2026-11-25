import { responsiveImage } from '../../utils/responsiveImage';
import React, { useState } from 'react';
import { ImageOff } from 'lucide-react';
import Skeleton from './Skeleton';

const ImageContent = ({
  src,
  alt = '',
  className = '',
  aspectRatio = 'aspect-auto',
  objectFit = 'object-cover',
  imgClassName = '',
  fallbackSrc = null,
  responsiveWidths,
  ...props
}) => {
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  const handleLoad = () => {
    setIsLoading(false);
  };

  const handleError = () => {
    setIsLoading(false);
    setHasError(true);
  };

  return (
    <div className={`relative overflow-hidden rounded-xl bg-muted ${aspectRatio} ${className}`}>
      {isLoading && (src || fallbackSrc) && !hasError && (
        <Skeleton className="absolute inset-0 w-full h-full" />
      )}

      {hasError || !(src || fallbackSrc) ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-muted text-[#9a6870] p-4 text-center">
          <ImageOff className="w-6 h-6 mb-1 opacity-60" />
          <span className="text-[10px] uppercase font-bold tracking-wider opacity-60">No Preview Available</span>
        </div>
      ) : (
        <img
          {...responsiveImage(src || fallbackSrc, { ...(responsiveWidths ? { widths: responsiveWidths } : {}), sizes: props.sizes })} width={640} height={640}
          ref={node => {
            // Cached images can finish before React attaches the load handler.
            if (node?.complete && node.naturalWidth > 0) setIsLoading(false);
          }}
          alt={alt}
          loading="lazy"
          decoding="async"
          onLoad={handleLoad}
          onError={handleError}
          className={`w-full h-full ${objectFit} transition-opacity duration-300 ${imgClassName} ${
            isLoading ? 'opacity-0' : 'opacity-100'
          }`}
          {...props}
        />
      )}
    </div>
  );
};

export const Image = (props) => <ImageContent key={props.src || props.fallbackSrc || 'empty'} {...props} />;
export default Image;
