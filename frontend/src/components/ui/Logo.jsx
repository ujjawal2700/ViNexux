import React from 'react';
import useTheme from '../../hooks/useTheme';
import useWebsiteSettings from '../../hooks/useWebsiteSettings';
import { responsiveImage } from '../../utils/responsiveImage';

export const isCustomLogo = url => Boolean(url) && !['/logo.png', '/logo-dark.png'].includes(url);

/** The logo saved by the admin, or the bundled one when none is saved or it cannot load. */
const Logo = ({ className = 'h-10 w-auto max-w-[220px] object-contain', alt, sizes = '240px', ...props }) => {
  const { isDark } = useTheme();
  const { settings } = useWebsiteSettings();
  const url = settings.logo?.url;
  const [failedUrl, setFailedUrl] = React.useState('');
  const custom = isCustomLogo(url) && failedUrl !== url;
  const source = custom ? responsiveImage(url, { widths: [160, 320, 560], sizes }) : { src: url && !isCustomLogo(url) ? url : isDark ? '/logo-dark.png' : '/logo.png' };

  return <img key={source.src} {...source} {...props} decoding="async" className={className}
    alt={alt || settings.websiteName || 'Website logo'} onError={() => { if (custom) setFailedUrl(url); }} />;
};

export default Logo;
