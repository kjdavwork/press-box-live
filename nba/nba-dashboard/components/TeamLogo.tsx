import React, { useState } from 'react';
import { teamColors, textOn } from '../utils/teamPalette';

interface Props {
  abbreviation: string;
  logo: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
}

// ESPN serves a dark-background logo (`/500-dark/`) for only four NBA teams
// (checked 2026-11-08). The all-black Nets and Spurs marks would vanish on a
// dark page, so they sit on a light disc in dark mode instead (CSS `.back`).
const HAS_DARK = new Set(['TOR', 'PHI', 'UTAH', 'OKC']);
const NEEDS_BACK = new Set(['BKN', 'SA']);

const TeamLogo: React.FC<Props> = ({ abbreviation, logo, size = 'md' }) => {
  const [failed, setFailed] = useState(false);
  const cls = `logo logo-${size}`;
  if (!logo || failed) {
    const [bg] = teamColors(abbreviation);
    return <span className={`${cls} logo-tile`} style={{ background: bg, color: textOn(bg) }} aria-hidden="true">{abbreviation}</span>;
  }
  return (
    <picture className={`${cls}${NEEDS_BACK.has(abbreviation) ? ' back' : ''}`} aria-hidden="true">
      {HAS_DARK.has(abbreviation) && (
        <source media="(prefers-color-scheme: dark)" srcSet={logo.replace('/teamlogos/nba/500/', '/teamlogos/nba/500-dark/')} />
      )}
      <img src={logo} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
    </picture>
  );
};

export default TeamLogo;
