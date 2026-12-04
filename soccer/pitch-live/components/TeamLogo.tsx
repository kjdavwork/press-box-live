import React, { useState } from 'react';

// V11 (the family look): ESPN serves a dark-background crest (`/500-dark/`) for
// some clubs; in dark mode those use it. The list is the 36 found across the
// eight leagues on 2026-11-30 (soccer/mockup/snap.py). Any other club keeps its
// normal crest. If the image fails, a tile in the team's colour with its
// abbreviation stands in.
const HAS_DARK = new Set([
  '104', '105', '107', '110', '111', '112', '118', '15360', '1538', '17362', '18267', '183', '18418', '185', '186', '190',
  '20232', '21300', '216', '21812', '220', '233', '331', '361', '364', '367', '393', '3997', '6077', '7318', '85', '89',
  '94', '97', '9723', '9727',
]);

interface Props {
  id: string;
  logo?: string;
  abbreviation: string;
  color?: string; // "#rrggbb" or "rrggbb"
  className?: string;
}

const TeamLogo: React.FC<Props> = ({ id, logo, abbreviation, color, className = '' }) => {
  const [failed, setFailed] = useState(false);
  const cls = `logo ${className}`.trim();
  const src = logo || (id ? `https://a.espncdn.com/i/teamlogos/soccer/500/${id}.png` : '');
  if (!src || failed) {
    const bg = color ? (color.startsWith('#') ? color : `#${color}`) : '#556655';
    return <span className={`${cls} logo-tile`} style={{ background: bg }} aria-hidden="true">{abbreviation.slice(0, 4)}</span>;
  }
  const dark = HAS_DARK.has(id) ? `https://a.espncdn.com/i/teamlogos/soccer/500-dark/${id}.png` : null;
  return (
    <picture className={cls} aria-hidden="true">
      {dark && <source media="(prefers-color-scheme: dark)" srcSet={dark} />}
      <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
    </picture>
  );
};

export default TeamLogo;
