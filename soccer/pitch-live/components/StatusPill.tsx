import React from 'react';
import { Match, MatchStatus } from '../types';
import { formatKickoffTime } from '../utils/date';

// V11: the family look's pill. Live shows the clock, halftime its own soft pill,
// full time "FT" (with AET / Pens), a called-off match its reason, and a
// scheduled one its kickoff time in the viewer's zone.
export const pillLabel = (match: Match): string => {
  switch (match.status) {
    case MatchStatus.LIVE: return match.statusLabel || 'Live';
    case MatchStatus.HALFTIME: return 'Halftime';
    case MatchStatus.FINAL: return match.statusLabel.replace(/^Full time/, 'FT');
    case MatchStatus.OFF: return match.statusLabel || 'Off';
    default: return formatKickoffTime(match.startTime);
  }
};

const CLASS: Record<MatchStatus, string> = {
  [MatchStatus.LIVE]: 'live',
  [MatchStatus.HALFTIME]: 'brk',
  [MatchStatus.FINAL]: 'final',
  [MatchStatus.OFF]: 'offp',
  [MatchStatus.SCHEDULED]: 'pre',
};

const StatusPill: React.FC<{ match: Match }> = ({ match }) => (
  <span className={`pill ${CLASS[match.status]}`}>{pillLabel(match)}</span>
);

export default StatusPill;
