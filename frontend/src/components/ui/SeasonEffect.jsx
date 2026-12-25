import React, { useMemo } from 'react';
import StorefrontSnowfall from './StorefrontSnowfall';
import { useSeasonalTheme } from '../../hooks/useSeasonalTheme';

const AMOUNT = { light: .55, normal: 1, rich: 1.7 };
const COUNT = { sparks: 18, petals: 14, confetti: 18, stars: 18, powder: 8, lanterns: 7 };
// Evenly spread but irregular, and identical on every render.
const spread = (index, factor) => (index * factor) % 1;

// Without a seasonal theme the store keeps its usual snowfall. A theme replaces
// it with its own effect, or with nothing when the admin chose no movement.
export default function SeasonEffect() {
  const { theme } = useSeasonalTheme();
  const { effect, effectAmount } = theme.config?.design || {};
  const pieces = useMemo(() => Array.from({ length: Math.round((COUNT[effect] || 0) * (AMOUNT[effectAmount] || 1)) }, (_, i) => ({
    '--x': `${(spread(i + 1, .618034) * 100).toFixed(1)}%`, '--y': `${(spread(i + 1, .754878) * 92).toFixed(1)}%`,
    '--delay': `${(-spread(i + 1, .569840) * 22).toFixed(1)}s`, '--time': `${(13 + spread(i + 1, .414214) * 10).toFixed(1)}s`,
    '--scale': (.6 + spread(i + 1, .732051) * .7).toFixed(2), '--drift': `${((spread(i + 1, .236068) - .5) * 18).toFixed(1)}vw`,
  })), [effect, effectAmount]);
  if (!theme.config || effect === 'snow') return <StorefrontSnowfall amount={theme.config ? AMOUNT[effectAmount] : 1} />;
  if (!pieces.length) return null;
  return <div className={`season-effect is-${effect}`} data-season-effect={effect} aria-hidden="true">{pieces.map((style, index) => <i key={index} style={style} />)}</div>;
}
