export interface Hole {
  n: number;
  par: number;
  yards: number;
}

export interface Course {
  name: string;
  location: string;
  par: number;
  yards: number;
  holes: Hole[];
}

export interface HoleScore {
  hole: number;
  strokes: number;
}

export interface Round {
  n: number;
  /** Score to par for the round (so far, while it's being played). */
  toPar: number | null;
  /** Strokes, once the round is complete. */
  strokes: number | null;
  teeTime: string | null;
  /** Position at the end of the round. */
  position: number | null;
  startHole: number;
  /** In the order played. */
  holes: HoleScore[];
}

/** Where a player is in the event. */
export enum PlayerState {
  NOT_STARTED = 'NOT_STARTED', // hasn't teed off in the current round
  PLAYING = 'PLAYING',
  FINISHED = 'FINISHED',       // finished the current round (or the event)
  CUT = 'CUT',
  WITHDRAWN = 'WITHDRAWN',
  DISQUALIFIED = 'DISQUALIFIED',
}

export interface Player {
  id: string;
  name: string;
  short: string;
  last: string;
  country: string;
  flag: string;
  headshot: string;
  amateur: boolean;
  sortOrder: number;
  /** "T6", "1", "CUT", "WD" … */
  position: string;
  toPar: number | null;
  strokes: number | null;
  /** Holes played in the current round. */
  thru: number;
  /** Score to par in the current round, once started. */
  today: number | null;
  teeTime: string | null;
  startHole: number;
  state: PlayerState;
  playoff: boolean;
  /** Places gained (+) or lost (−) this round. */
  movement: number;
  earnings: number;
  rounds: Round[];
  playoffHoles: HoleScore[];
}

export interface StatLeader {
  stat: string;
  name: string;
  value: string;
}

export interface Tournament {
  id: string;
  name: string;
  /** ISO dates; ESPN stamps them at the start of the calendar day. */
  start: string;
  end: string;
  purse: string;
  state: 'pre' | 'in' | 'post';
  /** ESPN's own wording, e.g. "Round 2 - In Progress", "Round 1 - Suspended". */
  detail: string;
  /** Current round (5 = playoff, as ESPN numbers it). */
  round: number;
  rounds: number;
  cutRound: number;
  /** The cut, once it's been made. */
  cutScore: number | null;
  cutCount: number | null;
  defending: string;
  winner: string;
  tv: string[];
  course: Course | null;
  leaders: StatLeader[];
  players: Player[];
  /** Team match play (Ryder Cup, Presidents Cup): the matches instead of a field. `players` is empty then. */
  cup: Cup | null;
}

// ---------------------------------------------------------------------------
// Team match play (V4, approved from the mockup).

export interface CupTeam {
  /** ESPN's abbreviation: USA, EUR, INTL. */
  abbr: string;
  name: string;
  logo: string;
}

export interface CupPlayer {
  id: string;
  name: string;
  last: string;
  country: string;
  flag: string;
  headshot: string;
}

export interface CupSide {
  team: string;
  players: CupPlayer[];
}

export interface CupMatch {
  id: string;
  teeTime: string | null;
  state: 'pre' | 'in' | 'post';
  /** Always in the cup's team order: sides[0] is teams[0]. */
  sides: [CupSide, CupSide];
  /** One letter per hole played: 'a' won by sides[0], 'b' by sides[1], '=' halved. */
  holes: string;
  /** ESPN's result for a finished match: "3 & 2", "1 Up". Empty when halved. */
  result: string;
  /** Team that won a finished match; null while playing, or when halved. */
  winner: string | null;
  halved: boolean;
  /** Halved without being played (a withdrawal). */
  notPlayed: boolean;
}

export interface CupSession {
  name: string;
  /** ESPN's: foursome, fourball, singles. */
  format: string;
  start: string;
  matches: CupMatch[];
}

export interface Cup {
  teams: [CupTeam, CupTeam];
  sessions: CupSession[];
  /** Points in the whole event (28 Ryder Cup, 30 Presidents Cup), even before every session's pairings are out. */
  total: number;
  /** Team that holds the cup and keeps it on a tie, or null. */
  holder: string | null;
}

export interface ScheduleEntry {
  id: string;
  name: string;
  start: string;
  end: string;
}

export interface PastWinner extends ScheduleEntry {
  winner: string;
  toPar: number | null;
}

export type NoticeKind = 'ace' | 'eagle' | 'streak' | 'hot' | 'lead' | 'cut' | 'round' | 'playoff' | 'win' | 'fav'
  | 'match' | 'session' | 'cup';

export interface Notice {
  id: string;
  /** When the app saw it (ms); null for things already done when the page opened. */
  t: number | null;
  kind: NoticeKind;
  playerId?: string;
  /** Short label shown on the player's leaderboard row for a while. */
  chip?: string;
  /** Cup notices: the team it's about, for its color. */
  team?: string;
  text: string;
  /** For hole scores (eagles, aces, My Players' birdies): where, and strokes to par on the hole. */
  round?: number;
  hole?: number;
  diff?: number;
}

/**
 * A score worth celebrating, seen between two refreshes: an ace or albatross
 * (anyone, a card over the board), an eagle (anyone, a banner), or a birdie
 * by one of My Players (the row flashes). `from`/`to` are the player's total
 * to par before and after, for the score that counts down on the row.
 */
export interface Celebration {
  id: string;
  kind: 'ace' | 'albatross' | 'eagle' | 'birdie';
  playerId: string;
  round: number;
  hole: number;
  from: number | null;
  to: number | null;
  fromPos: string;
  toPos: string;
  /** When the app saw it (ms). */
  at: number;
}

export interface Board {
  tournament: Tournament;
  /** Other events ESPN lists for this week (opposite-field events), by id and name. */
  others: { id: string; name: string }[];
  /** The season ESPN calls current. */
  schedule: ScheduleEntry[];
  /** The seasons either side, fetched only when the event shown is near that end of its season; else empty. */
  lastSeason: ScheduleEntry[];
  nextSeason: ScheduleEntry[];
}
