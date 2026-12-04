// App-side shapes. espnService.ts maps ESPN's JSON into these; nothing else
// in the app reads raw ESPN responses.

export enum GameStatus {
  SCHEDULED = 'SCHEDULED',
  DELAYED = 'DELAYED',       // rain delay, before or during the game
  LIVE = 'LIVE',
  FINAL = 'FINAL',
  POSTPONED = 'POSTPONED',
  SUSPENDED = 'SUSPENDED',
  CANCELED = 'CANCELED',
}

export interface Team {
  id: string;
  abbreviation: string;     // ESPN's: NYM, ATH, CHW, WSH …
  name: string;             // "New York Mets"
  short: string;            // "Mets"
  logo: string;
  logoDark: string;
  color: string;            // hex without '#'
  alt: string;
}

export interface Probable {
  id: string;
  name: string;
  short: string;
  /** "18-7" */
  record: string;
  era: string;
}

export interface Side {
  team: Team;
  score: number | null;
  hits: number | null;
  errors: number | null;
  /** Runs per inning; null for an inning not batted (the home team's 9th when leading). */
  innings: (number | null)[];
  record: string;
  probable: Probable | null;
  winner: boolean;
}

/** The scoreboard's live `situation` (count, outs, runners). Not yet seen live (built 2026-11-11, offseason). */
export interface Situation {
  balls: number;
  strikes: number;
  outs: number;
  onFirst: boolean;
  onSecond: boolean;
  onThird: boolean;
  batter: string;
  pitcher: string;
  lastPlay: string;
}

export interface Decision {
  id: string;
  name: string;
  short: string;
  /** "W 18-7, 2.91 ERA" style pieces: W, L, SV, ERA. */
  stats: Record<string, string>;
}

export interface Game {
  id: string;
  startTime: string;
  status: GameStatus;
  /** ESPN's own wording: "Top 7th", "Mid 7th", "Final", "Rain Delay". */
  detail: string;
  /** Inning, and which part of it, parsed from `detail` while live. */
  inning: number;
  half: 'top' | 'bottom' | 'mid' | 'end' | null;
  away: Side;
  home: Side;
  venue: string;
  city: string;
  tv: string[];
  situation: Situation | null;
  decisions: { win?: Decision; loss?: Decision; save?: Decision };
  /** "Game 2 of doubleheader", postseason series notes. */
  note: string;
}

// ---- game detail (summary) ----

export interface Play {
  id: string;
  /** ms; made non-decreasing (substitution notes can carry earlier stamps). */
  t: number;
  /** T top, B bottom, M middle (end of top half), E end (end of bottom half). */
  half: 'T' | 'B' | 'M' | 'E' | '';
  inning: number;
  kind: string;             // ESPN type.type: ball, strike-looking, single, play-result, start-inning …
  text: string;
  /** For a pitch: the count after it. */
  balls: number | null;
  strikes: number | null;
  /** The at-bat's outs once it's over (ESPN repeats it on every entry of the at-bat). */
  outs: number | null;
  away: number;
  home: number;
  scoring: boolean;
  runs: number;
  pitcherId: string;
  batterId: string;
  onFirst: string;
  onSecond: string;
  onThird: string;
  /** P pitch, A start of at-bat, N result, I inning. */
  summary: string;
  pitchType: string;
  pitchName: string;
  mph: number | null;
  px: number | null;
  py: number | null;
  hx: number | null;
  hy: number | null;
}

export interface Athlete {
  name: string;
  short: string;
  last: string;
  pos: string;
}

export interface BoxTable {
  labels: string[];
  rows: { id: string; starter: boolean; sub: boolean; stats: string[] }[];
  totals: string[] | null;
}

export interface BoxTeam {
  teamId: string;
  batting: BoxTable | null;
  pitching: BoxTable | null;
}

export interface Odds {
  provider: string;
  details: string;          // run line: "PHI -1.5" or moneyline text
  overUnder: number | null;
  awayML: number | null;
  homeML: number | null;
}

export interface GameDetailData {
  plays: Play[];
  athletes: Record<string, Athlete>;
  box: BoxTeam[];
  /** Home win probability (0–1) by play id. */
  wp: Record<string, number>;
  odds: Odds | null;
  attendance: number | null;
  fetchedAt: number;
}

// ---- standings & schedule ----

export interface StandingRow {
  teamId: string;
  w: number;
  l: number;
  pct: number;
  /** Games behind the division leader, as ESPN shows it ("-", "4.5"). */
  gb: string;
  l10: string;
  streak: string;
  home: string;
  road: string;
  diff: string;
  /** ESPN's clinch mark, as seen in the final 2026 standings: * bye, x division, y wild card, e eliminated. */
  clincher: string;
}

export interface Division {
  name: string;             // "AL East"
  league: 'AL' | 'NL';
  rows: StandingRow[];
}

export interface Standings {
  divisions: Division[];
  teams: Record<string, Team>;
}

export interface ScheduleEntry {
  id: string;
  date: string;
  opp: Team;
  home: boolean;
  state: 'pre' | 'in' | 'post';
  rf: number | null;
  ra: number | null;
  postponed: boolean;
}
