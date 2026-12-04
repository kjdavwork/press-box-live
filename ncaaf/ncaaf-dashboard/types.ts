export enum GameStatus {
  SCHEDULED = 'SCHEDULED',
  LIVE = 'LIVE',
  HALFTIME = 'HALFTIME',
  FINAL = 'FINAL',
  /** Postponed, canceled, suspended, delayed — not being played right now and not a result. */
  OFF = 'OFF',
}

export interface Conference {
  /** ESPN group id, as used by `groups=` and `team.conferenceId`. */
  id: string;
  name: string;
  short: string;
}

export interface Team {
  id: string;
  abbreviation: string;
  /** School name, e.g. "Notre Dame". */
  location: string;
  /** Mascot, e.g. "Fighting Irish". */
  nickname: string;
  /** Short display name, e.g. "Notre Dame" / "Ole Miss". */
  shortName: string;
  color: string; // "#rrggbb"
  logo: string; // light-background logo URL; dark variant derived in TeamLogo
  /** Ranking as ESPN shows it on the game (CFP once released, else AP); null when unranked. */
  rank: number | null;
  record: string; // overall, e.g. "7-1"
  confRecord: string; // vs. conference, e.g. "4-1"
  conferenceId: string;
  score: number;
  linescores: string[];
}

export interface Situation {
  downDistance: string; // pre-formatted by ESPN, e.g. "1st & Goal at ND 8"
  possessionTeamId: string;
  isRedZone: boolean;
  lastPlay: string;
  /** 0–100, from the last play's ESPN win-probability model; null when not given. */
  homeWinPct: number | null;
}

export interface Leader {
  category: string; // "PASS" / "RUSH" / "REC"
  athlete: string;
  value: string; // e.g. "27/37, 304 YDS, 3 TD"
}

export interface Game {
  id: string;
  startTime: string; // ISO
  status: GameStatus;
  /** Final label ("Final", "Final/2OT"), or the off-state description ("Postponed"). */
  statusLabel: string;
  period: number;
  clock: string;
  conferenceGame: boolean;
  neutralSite: boolean;
  venue: string;
  city: string;
  broadcasts: string[];
  note: string;
  home: Team;
  away: Team;
  situation: Situation | null;
  leaders: Leader[];
}

export interface WeekEntry {
  seasonType: number; // 2 = regular season
  week: number;
  label: string; // "Week 10"
  start: string; // ISO
  end: string; // ISO
}

export interface Scoreboard {
  games: Game[];
  season: number;
  seasonType: number;
  week: number;
  /** Regular-season weeks of this season, from ESPN's own calendar. */
  weeks: WeekEntry[];
}

export interface ScoringPlay {
  id: string;
  teamId: string;
  type: string; // "TD" / "FG" / "Safety" …
  text: string;
  quarter: number;
  clock: string;
  awayScore: number;
  homeScore: number;
}

export interface PlayerStats {
  id: string;
  name: string;
  position: string;
  completionsAttempts?: string;
  passingYards?: number;
  passingTDs?: number;
  interceptions?: number;
  rushingAttempts?: number;
  rushingYards?: number;
  rushingTDs?: number;
  receptions?: number;
  receivingYards?: number;
  receivingTDs?: number;
  totalTackles?: number;
  sacks?: number;
  tfl?: number;
  defensiveInterceptions?: number;
}

export interface TeamStat {
  label: string;
  away: string;
  home: string;
}

export interface GameOdds {
  provider: string;
  details: string; // e.g. "ND -3.5"
  overUnder: number | null;
  /** De-vigged implied win probability from the moneylines; null when no moneyline is posted. */
  homeWinProbability: number | null;
}

export interface GameDetailData {
  scoringPlays: ScoringPlay[]; // newest first
  homePlayers: PlayerStats[];
  awayPlayers: PlayerStats[];
  teamStats: TeamStat[];
  odds: GameOdds | null;
}

export interface RankEntry {
  rank: number;
  previous: number;
  teamId: string;
  name: string;
  record: string;
}

export interface Rankings {
  cfp: RankEntry[];
  ap: RankEntry[];
  /** When the committee released the CFP list shown (ISO), or null if there is none yet. */
  cfpDate: string | null;
}

export interface StandingRow {
  teamId: string;
  name: string;
  logo: string;
  confRecord: string;
  overall: string;
  streak: string;
}

// ---- My Team (V6, 2026-11-11) ----

export interface FbsTeam {
  id: string;
  name: string;          // "Texas Longhorns"
  short: string;         // "Texas"
  logo: string;
  conference: string;    // "SEC"
  overall: string;       // "7-2"
  confRecord: string;    // "4-2"
  streak: string;
}

export interface TeamScheduleEntry {
  id: string;
  date: string;
  week: string;          // "Week 13"
  home: boolean;
  opponent: { id: string; abbreviation: string; short: string; logo: string; rank: number | null };
  state: 'pre' | 'in' | 'post';
  pointsFor: number | null;
  pointsAgainst: number | null;
}

export interface TeamSchedule {
  record: string;        // "7-2"
  standing: string;      // "4th in SEC"
  color: string;         // "#bf5700"
  events: TeamScheduleEntry[];
}
