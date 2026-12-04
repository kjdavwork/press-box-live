import { Team } from '../types';

export interface TeamColors {
  primary: string;
  secondary: string;
  tertiary?: string;
}

// Official brand colors, researched independently of ESPN's API — ESPN's own
// Team.color/alternateColor fields are sometimes a muddy or auto-derived
// shade rather than the team's actual current brand color, which matters for
// a themed visual component like the halftime show. Keyed by ESPN's own
// abbreviation format (confirmed against this app's live data), since that's
// what every Team object already carries.
export const TEAM_PALETTE: Record<string, TeamColors> = {
  ARI: { primary: '#97233F', secondary: '#000000' },
  ATL: { primary: '#A71930', secondary: '#000000', tertiary: '#A5ACAF' },
  BAL: { primary: '#241773', secondary: '#000000', tertiary: '#9E7C0C' },
  BUF: { primary: '#00338D', secondary: '#C60C30' },
  CAR: { primary: '#0085CA', secondary: '#101820', tertiary: '#BFC0BF' },
  CHI: { primary: '#0B162A', secondary: '#C83803' },
  CIN: { primary: '#FB4F14', secondary: '#000000' },
  CLE: { primary: '#311D00', secondary: '#FF3C00' },
  DAL: { primary: '#041E42', secondary: '#869397' },
  DEN: { primary: '#FB4F14', secondary: '#002244' },
  DET: { primary: '#0076B6', secondary: '#B0B7BC' },
  GB: { primary: '#203731', secondary: '#FFB612' },
  HOU: { primary: '#03202F', secondary: '#A71930' },
  IND: { primary: '#002C5F', secondary: '#A2AAAD' },
  JAX: { primary: '#006778', secondary: '#101820', tertiary: '#D7A22A' },
  KC: { primary: '#E31837', secondary: '#FFB81C' },
  LAC: { primary: '#0080C6', secondary: '#FFC20E' },
  LAR: { primary: '#003594', secondary: '#FFA300' },
  LV: { primary: '#000000', secondary: '#A5ACAF' },
  MIA: { primary: '#008E97', secondary: '#FC4C02', tertiary: '#005778' },
  MIN: { primary: '#4F2683', secondary: '#FFC62F' },
  NE: { primary: '#002244', secondary: '#C60C30', tertiary: '#B0B7BC' },
  NO: { primary: '#D3BC8D', secondary: '#101820' },
  NYG: { primary: '#0B2265', secondary: '#A71930', tertiary: '#A5ACAF' },
  NYJ: { primary: '#125740', secondary: '#000000' },
  PHI: { primary: '#004C54', secondary: '#A5ACAF', tertiary: '#000000' },
  PIT: { primary: '#FFB612', secondary: '#101820', tertiary: '#C60C30' },
  SEA: { primary: '#69BE28', secondary: '#002244', tertiary: '#A5ACAF' },
  SF: { primary: '#AA0000', secondary: '#B3995D' },
  TB: { primary: '#D50A0A', secondary: '#34302B', tertiary: '#FF7900' },
  TEN: { primary: '#0C2340', secondary: '#4B92DB', tertiary: '#C8102E' },
  WSH: { primary: '#5A1414', secondary: '#FFB612' },
};

export const getTeamColors = (team: Team): TeamColors => {
  const official = TEAM_PALETTE[team.abbreviation];
  if (official) return official;
  // Fallback for any abbreviation not in the table above (shouldn't happen
  // for the 32 real NFL teams) — use whatever ESPN gave us instead.
  return { primary: team.color, secondary: team.alternateColor };
};
