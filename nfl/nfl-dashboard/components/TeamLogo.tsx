import React, { useState } from 'react';

// V36 (the family look): ESPN serves a dark-background logo (`/500-dark/`) for
// eight NFL teams (checked 2026-11-29: DAL, DEN, GB, LV, LAR, MIN, NYG, NYJ);
// in dark mode those use it. Any other team keeps its normal logo. If the image
// fails, a tile in the team's colour with its abbreviation stands in.
const HAS_DARK = new Set(['DAL', 'DEN', 'GB', 'LV', 'LAR', 'MIN', 'NYG', 'NYJ']);

interface Props {
  logo?: string;
  abbreviation: string;
  color?: string; // "#rrggbb" or "rrggbb"
  className?: string;
}

const TeamLogo: React.FC<Props> = ({ logo, abbreviation, color, className = '' }) => {
  const [failed, setFailed] = useState(false);
  const cls = `logo ${className}`.trim();
  if (!logo || failed) {
    const bg = color ? (color.startsWith('#') ? color : `#${color}`) : '#555';
    return <span className={`${cls} logo-tile`} style={{ background: bg }} aria-hidden="true">{abbreviation}</span>;
  }
  const dark = HAS_DARK.has(abbreviation) && logo.includes('/teamlogos/nfl/500/')
    ? logo.replace('/teamlogos/nfl/500/', '/teamlogos/nfl/500-dark/') : null;
  return (
    <picture className={cls} aria-hidden="true">
      {dark && <source media="(prefers-color-scheme: dark)" srcSet={dark} />}
      <img src={logo} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
    </picture>
  );
};

export default TeamLogo;
