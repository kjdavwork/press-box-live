// App-side shapes for Press Box Live. espnService.ts maps ESPN's JSON into
// these; nothing else reads raw ESPN responses.

export type SportKey = 'nfl' | 'ncaaf' | 'nba' | 'nhl' | 'mlb' | 'soccer' | 'golf';

export interface Side {
  id: string;
  abbr: string;
  name: string;
  logo: string;
  score: number | null;
  /** AP / CFP ranking (college), 1–25. */
  rank: number | null;
  winner: boolean;
}

export interface Tile {
  id: string;
  sport: SportKey;
  /** Soccer: the league's name and ESPN slug. */
  league: string;
  slug: string;
  start: string;
  state: 'pre' | 'in' | 'post';
  /** ESPN's short status: "4:12 - 3rd", "Top 7th", "67'", "Final/OT", "Postponed". */
  status: string;
  /** True for a scheduled game, so the tile shows its start time. */
  scheduled: boolean;
  away: Side;
  home: Side;
  /** "World Series - Game 2", bowl and playoff names. */
  note: string;
}

export interface GolfRow {
  id: string;
  pos: string;
  name: string;
  toPar: string;
  thru: string;
}

export interface GolfEvent {
  id: string;
  name: string;
  state: 'pre' | 'in' | 'post';
  detail: string;
  start: string;
  rows: GolfRow[];
  /** Everyone, for My Players. */
  all: GolfRow[];
  onCourse: number;
}

export interface NextDay {
  day: string;
  count: number;
  first: string;
}
