// App-side shapes. espnService.ts maps ESPN's JSON into these; nothing else
// in the app reads raw ESPN responses.

export enum GameStatus {
  SCHEDULED = 'SCHEDULED',
  LIVE = 'LIVE',             // clock running or stopped mid-quarter
  END_PERIOD = 'END_PERIOD', // break after Q1, Q3, or an overtime
  HALFTIME = 'HALFTIME',
  FINAL = 'FINAL',
  OFF = 'OFF',               // postponed, canceled, suspended
}

export interface Team {
  id: string;
  abbreviation: string;   // ESPN's: GS, NO, NY, SA, UTAH, WSH
  location: string;       // "Dallas"
  nickname: string;       // "Mavericks"
  shortName: string;      // "Mavericks"
  color: string;          // ESPN's primary, "#rrggbb"
  logo: string;
  record: string;
  score: number;
  linescores: string[];
}

export interface Leader {
  category: string;       // PTS, REB, AST
  athlete: string;
  value: string;
  teamId: string;
}

export interface Game {
  id: string;
  startTime: string;      // ISO
  status: GameStatus;
  statusLabel: string;    // only for FINAL / OFF
  period: number;
  clock: string;
  venue: string;
  city: string;
  broadcasts: string[];
  note: string;           // NBA Cup, play-in, etc. when ESPN sends one
  home: Team;
  away: Team;
  lastPlay: string;
  homeWinPct: number | null; // 0–100, live only
  leaders: Leader[];
}

export interface Scoreboard {
  games: Game[];
  /** YYYYMMDD of the day this board is for (ESPN's own day when none was asked for). */
  dayKey: string;
}

/** One play from the summary feed's play-by-play. */
export interface Play {
  id: string;
  period: number;
  clock: string;
  type: string;           // ESPN type.text, e.g. "Full Timeout", "Technical Foul"
  text: string;
  teamId: string;
  awayScore: number;
  homeScore: number;
  scoring: boolean;
  wallclock: string;      // ISO, when it happened
}

/** Per-team live counters from the summary header (not on the scoreboard). */
export interface TeamLive {
  timeoutsLeft: number | null;
  fouls: number | null;       // team fouls this period
  foulsToGive: number | null;
  bonusState: string | null;  // NONE / DOUBLE seen; anything but NONE = over the limit
}

export interface BoxPlayer {
  id: string;
  name: string;
  position: string;
  starter: boolean;
  dnp: boolean;
  reason: string;
  ejected: boolean;
  stats: string[];        // in BoxTeam.labels order
}

export interface BoxTeam {
  teamId: string;
  labels: string[];       // MIN PTS FG 3PT FT REB AST TO STL BLK OREB DREB PF +/-
  players: BoxPlayer[];
  totals: string[];
}

export interface GameOdds {
  provider: string;
  details: string;        // "DAL -7.5"
  overUnder: number | null;
  homeWinProbability: number | null; // moneyline, vig removed, 0–100
}

export interface Injury {
  teamId: string;
  name: string;
  status: string;         // Out, Day-To-Day
  detail: string;
}

export interface GameDetailData {
  home: TeamLive;
  away: TeamLive;
  plays: Play[];
  box: BoxTeam[];
  odds: GameOdds | null;
  injuries: Injury[];
  fetchedAt: number;
}

export type Conference = 'East' | 'West';

export interface TeamInfo {
  id: string;
  abbreviation: string;
  location: string;
  nickname: string;
  displayName: string;
  logo: string;
  conference: Conference;
}

export interface StandingRow {
  teamId: string;
  seed: number;
  wins: string;
  losses: string;
  gamesBehind: string;
  lastTen: string;
  streak: string;
  home: string;
  road: string;
}

export interface Standings {
  East: StandingRow[];
  West: StandingRow[];
  teams: Record<string, TeamInfo>;
}

export interface ScheduleEntry {
  id: string;
  date: string;
  homeAway: 'home' | 'away';
  opponentId: string;
  state: 'pre' | 'in' | 'post';
  myScore: string;
  theirScore: string;
  won: boolean | null;
  tv: string;
}

export type NoticeKind = 'info' | 'warn' | 'bad';
export interface Notice {
  kind: NoticeKind;
  label: string;          // TIMEOUT, CHALLENGE, REVIEW, TECHNICAL, FLAGRANT 1, FLAGRANT 2, EJECTED
  text: string;
}

/** One team's live state as the UI shows it. */
export interface SideLive {
  timeoutsLeft: number | null;
  fouls: number | null;
  foulsToGive: number | null;
  inPenalty: boolean;     // over the foul limit: the OTHER team is in the bonus
}

export interface LiveState {
  away: SideLive | null;
  home: SideLive | null;
  notices: Notice[];
  clutch: boolean;
}
