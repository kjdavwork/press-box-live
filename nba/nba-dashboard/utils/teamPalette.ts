// Hand-made primary/secondary per team (the approved mockup's table), in the
// spirit of Gridiron Live's teamPalette.ts. ESPN's own `team.color` is
// sometimes a muddy or off shade, so this wins where present. Keyed by ESPN
// abbreviation. Not yet checked against each team's official brand sheet;
// Utah's is ESPN's, after the 2025 rebrand.
const PALETTE: Record<string, [string, string]> = {
  ATL: ['#C8102E', '#FDB927'], BOS: ['#007A33', '#BA9653'], BKN: ['#000000', '#FFFFFF'], CHA: ['#1D1160', '#00788C'],
  CHI: ['#CE1141', '#000000'], CLE: ['#860038', '#FDBB30'], DAL: ['#00538C', '#B8C4CA'], DEN: ['#0E2240', '#FEC524'],
  DET: ['#C8102E', '#1D42BA'], GS: ['#1D428A', '#FFC72C'], HOU: ['#CE1141', '#C4CED4'], IND: ['#002D62', '#FDBB30'],
  LAC: ['#C8102E', '#1D428A'], LAL: ['#552583', '#FDB927'], MEM: ['#5D76A9', '#12173F'], MIA: ['#98002E', '#F9A01B'],
  MIL: ['#00471B', '#EEE1C6'], MIN: ['#0C2340', '#78BE20'], NO: ['#0C2340', '#C8102E'], NY: ['#006BB6', '#F58426'],
  OKC: ['#007AC1', '#EF3B24'], ORL: ['#0077C0', '#C4CED4'], PHI: ['#006BB6', '#ED174C'], PHX: ['#1D1160', '#E56020'],
  POR: ['#E03A3E', '#000000'], SAC: ['#5A2D81', '#63727A'], SA: ['#C4CED4', '#000000'], TOR: ['#CE1141', '#000000'],
  UTAH: ['#4E008E', '#79A3DC'], WSH: ['#002B5C', '#E31837'],
};

export const teamColors = (abbreviation: string, fallback = '#5b6270'): [string, string] =>
  PALETTE[abbreviation] || [fallback, '#999999'];

/** Black or white text, whichever reads on this background. */
export const textOn = (hex: string): string => {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#111' : '#fff';
};
