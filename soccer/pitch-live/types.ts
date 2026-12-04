
export enum MatchStatus {
  SCHEDULED = 'SCHEDULED',
  LIVE = 'LIVE',
  HALFTIME = 'HALFTIME',
  FINAL = 'FINAL',
  // Postponed, canceled, suspended, abandoned — not going to finish today.
  OFF = 'OFF',
}

export type Side = 'home' | 'away';

export type EventKind = 'goal' | 'yellow' | 'red' | 'sub';

export interface Team {
  id: string;
  name: string;
  shortName: string;
  abbreviation: string;
  logo: string;
  /** ESPN's team colour, "#rrggbb", for the logo tile when the crest fails to load (V11). */
  color: string;
  /** ESPN's second team colour, "#rrggbb" or '', for the halftime show's kit (V12). */
  altColor: string;
  score: number;
  /** Red cards shown so far, from the scoreboard's details (V11). */
  redCards: number;
  /** Penalty-shootout score, only present when the match went to one. */
  shootoutScore: number | null;
  /** Pre-formatted scorer line for the card, e.g. "Owusu 72' (pen), 75'". */
  scorers: string;
}

/** The newest goal or card from the scoreboard feed, for a live card's footer. */
export interface LatestEvent {
  kind: EventKind;
  clock: string;
  player: string;
  teamAbbreviation: string;
}

export interface Match {
  id: string;
  startTime: string;
  venue: string;
  city: string;
  /** Broadcasters, e.g. ["Peacock"] (V11). */
  tv: string[];
  status: MatchStatus;
  /** What the status pill says: the match clock while live, else a label. */
  statusLabel: string;
  /** False before kickoff and for matches called off before they started. */
  hasScore: boolean;
  home: Team;
  away: Team;
  latestEvent: LatestEvent | null;
}

export interface League {
  /** ESPN's league slug, e.g. "usa.1" — the only thing that differs between leagues' endpoints. */
  slug: string;
  name: string;
}

export interface Scoreboard {
  matches: Match[];
  /** "2026" for a calendar-year season, "2026–27" for one that spans two; '' if ESPN didn't say. */
  seasonLabel: string;
}

export interface MatchEvent {
  id: string;
  kind: EventKind;
  variant: 'pen' | 'og' | null;
  period: number;
  clock: string;
  side: Side;
  /** Goal: [scorer, assist]. Substitution: [on, off]. Card: [player]. */
  players: string[];
}

export interface TeamStat {
  label: string;
  home: string;
  away: string;
  unit: string;
}

export interface LineupPlayer {
  id: string;
  jersey: string;
  name: string;
  position: string;
  /** Match clock when the player was substituted off, or ''. */
  subbedOffAt: string;
  /** Match clock when a substitute came on, or ''. */
  subbedOnAt: string;
  /** Goals scored (own goals excluded) and cards shown, in match order. */
  marks: ('goal' | 'yellow' | 'red')[];
}

export interface Lineup {
  formation: string;
  starters: LineupPlayer[];
  /** Substitutes: those who came on first, then the unused. */
  bench: LineupPlayer[];
}

export interface CommentaryEntry {
  id: string;
  /** Match clock, or '' for entries outside play (lineups, full time). */
  clock: string;
  text: string;
}

/** One past result, from the point of view of the team it is listed under. */
export interface FormGame {
  id: string;
  date: string;
  result: 'W' | 'D' | 'L';
  goalsFor: number;
  goalsAgainst: number;
  isHome: boolean;
  opponent: string;
}

export interface Meeting {
  id: string;
  date: string;
  homeAbbreviation: string;
  awayAbbreviation: string;
  homeScore: number;
  awayScore: number;
}

/**
 * The pre-match three-way line. Probabilities are the moneylines' implied
 * chances with the bookmaker's margin removed, as whole percents summing
 * to 100.
 */
export interface MatchOdds {
  provider: string;
  homeMoneyline: number;
  drawMoneyline: number;
  awayMoneyline: number;
  homeProbability: number;
  drawProbability: number;
  awayProbability: number;
  overUnder: number | null;
}

export interface MatchDetail {
  /** Newest first. */
  events: MatchEvent[];
  stats: TeamStat[];
  /** The second tier of team stats, behind the "more stats" toggle. */
  moreStats: TeamStat[];
  lineups: { home: Lineup; away: Lineup } | null;
  /** Newest first. */
  commentary: CommentaryEntry[];
  /** Each team's recent results, newest first. */
  form: { home: FormGame[]; away: FormGame[] };
  /** Recent meetings between the two teams, newest first. */
  meetings: Meeting[];
  odds: MatchOdds | null;
  broadcast: string;
  attendance: number | null;
}

// ---- My Team (V9, 2026-11-11): one favorite per league ----

export interface LeagueTeam {
  id: string;
  name: string;        // "Arsenal"
  short: string;       // "ARS"
  logo: string;
  color: string;       // "#ef0107"
}

export interface TableRow {
  teamId: string;
  name: string;
  /** Abbreviation, for the narrow table beside the matches (V11). */
  short: string;
  logo: string;
  rank: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: string;    // "+10"
  points: number;
  /** Qualification or relegation zone, from ESPN: "Champions League", color "#81D6AC". */
  note: { text: string; color: string } | null;
}

export interface TableGroup {
  name: string;        // "" for one-table leagues; "Eastern Conference" for MLS
  rows: TableRow[];
}

export interface TeamMatch {
  id: string;
  date: string;
  home: boolean;
  opponent: { id: string; name: string; logo: string };
  state: 'pre' | 'in' | 'post';
  goalsFor: number | null;
  goalsAgainst: number | null;
}
