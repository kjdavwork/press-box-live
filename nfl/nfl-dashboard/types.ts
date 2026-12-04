
export enum GameStatus {
  SCHEDULED = 'SCHEDULED',
  LIVE = 'LIVE',
  HALFTIME = 'HALFTIME',
  FINAL = 'FINAL'
}

export interface PlayerStats {
  id: string;
  name: string;
  position: string;
  // Passing
  completionsAttempts?: string; // e.g. "20/30"
  passingYards?: number;
  passingTDs?: number;
  interceptions?: number;
  // Rushing
  rushingAttempts?: number;
  rushingYards?: number;
  rushingTDs?: number;
  // Receiving
  receptions?: number;
  receivingYards?: number;
  receivingTDs?: number;
  // Defensive
  totalTackles?: number;
  soloTackles?: number;
  sacks?: number;
  tfl?: number;
  pd?: number; // Passes Defended
  qbHits?: number;
  defensiveInterceptions?: number;
  forcedFumbles?: number;
  fumblesRecovered?: number;
  defensiveTDs?: number;
}

export interface Team {
  id: string;
  name: string;
  nickname: string; // e.g. "Bears" (no city) — used to build NFL.com game-page slugs
  abbreviation: string;
  score: number;
  timeoutsLeft: number;
  turnovers: number;
  possession: boolean;
  color: string;
  alternateColor: string;
  logo: string;
  players: PlayerStats[];
  shortName?: string;  // "Colts" (ESPN's shortDisplayName), from the scoreboard (V36)
  record?: string;     // "7-5", from the scoreboard (V36)
}

export interface Game {
  id: string;
  homeTeam: Team;
  awayTeam: Team;
  status: GameStatus;
  startTime: string; // ISO string
  quarter: number;
  clock: string;
  down: number;
  distance: number;
  yardLine: string;
  lastPlay: string;
  seasonYear: number | null;
  seasonType: number | null; // ESPN's season.type: 1=preseason, 2=regular, 3=postseason
  week: number | null; // ESPN's own week number — NOT the same numbering NFL.com uses, see buildNflComGameUrl
  tv?: string[];       // US broadcast networks, from the scoreboard (V36)
  venue?: string;      // stadium, from the scoreboard (V36)
}

export interface ScoringPlay {
  id: string;
  teamId: string;
  teamAbbreviation: string;
  scoringTypeDisplay: string; // e.g. "Touchdown", "Field Goal", "Safety"
  text: string; // ESPN's human-readable play description
  quarter: number;
  clockDisplay: string; // e.g. "3:42"
  awayScore: number;
  homeScore: number;
}

export interface GameOdds {
  provider: string; // e.g. "DraftKings"
  spread: number; // magnitude, e.g. 1.5
  favoriteTeamId: string; // matches Team.id
  overUnder: number;
  homeMoneyline: number;
  awayMoneyline: number;
  homeWinProbability: number; // 0-100, de-vigged implied probability
  awayWinProbability: number; // 0-100, de-vigged implied probability
}

// ---- My Team (V34, 2026-11-11) ----

export interface StandingRow {
  teamId: string;
  abbreviation: string;
  name: string;
  logo: string;
  color: string;
  record: string;      // "7-1" (ties included when any: "6-2-1")
  pct: number;
  streak: string;      // "W4"
  home: string;
  road: string;
  division: string;    // "AFC West"
  divRecord: string;
  diff: string;        // point differential "+69"
  pointsFor: string;
  pointsAgainst: string;
  seed: number | null; // conference playoff seed (1–7 in), from ESPN
}

export interface Division {
  name: string;        // "AFC West"
  conference: 'AFC' | 'NFC';
  rows: StandingRow[];
}

export interface ScheduleEntry {
  id: string;
  date: string;
  week: string;        // "Week 10"
  home: boolean;
  opponent: { id: string; abbreviation: string; name: string; logo: string };
  state: 'pre' | 'in' | 'post';
  pointsFor: number | null;
  pointsAgainst: number | null;
}

export interface TeamSchedule {
  record: string;      // "6-2"
  standing: string;    // "2nd in AFC West"
  color: string;
  events: ScheduleEntry[];
}
