import React, { useState } from 'react';

interface Props {
  teamId: string;
  logo: string;
  abbreviation: string;
  color: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

// ESPN serves a dark-background variant of every school's logo under
// `/500-dark/` (checked 2026-11-07: present for all FBS teams, identical to
// the normal one where a school has no separate dark artwork). <picture>
// picks it from the viewer's colour scheme. If the image fails to load, the
// team's colour tile with its abbreviation stands in.
const darkVariant = (url: string): string => url.replace('/teamlogos/ncaa/500/', '/teamlogos/ncaa/500-dark/');

const TeamLogo: React.FC<Props> = ({ logo, abbreviation, color, size = 'md' }) => {
  const [failed, setFailed] = useState(false);
  const cls = `logo logo-${size}`;
  if (!logo || failed) {
    return (
      <span className={`${cls} logo-tile`} style={{ background: color, color: textOn(color) }} aria-hidden="true">
        {abbreviation}
      </span>
    );
  }
  return (
    <picture className={cls} aria-hidden="true">
      <source media="(prefers-color-scheme: dark)" srcSet={darkVariant(logo)} />
      <img src={logo} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
    </picture>
  );
};

const textOn = (hex: string): string => {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? '#111' : '#fff';
};

export default TeamLogo;
