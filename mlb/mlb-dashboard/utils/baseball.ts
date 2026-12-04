import { Division, Game, GameStatus, Play, StandingRow, Standings } from '../types';

// Baseball rules worked out from ESPN's play-by-play. Ported from the
// approved mockup (mlb/mockup/template.html, `stateAt`), which was checked
// against the 09/20/2026 slate: final scores and every team's record after the
// day matched ESPN. How ESPN lists an at-bat: start-batterpitcher → one entry
// per pitch (count after the pitch, runners at that moment) → play-result
// ("Harper singled to right, Schwarber to third.") → end-batterpitcher. The
// `outs` value on every entry of an at-bat is the count *after* it, so the
// live count comes from the previous result. Half-innings open with
// start-inning (T/B) and close with end-inning (M after the top, E after the
// bottom).

export const ord = (n: number): string => {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

export const isLive = (g: Game) => g.status === GameStatus.LIVE;
/** Live first, then delayed, upcoming, final; postponed and the rest last. */
export const stateOrder = (g: Game): number =>
  ({ [GameStatus.LIVE]: 0, [GameStatus.DELAYED]: 1, [GameStatus.SCHEDULED]: 2, [GameStatus.FINAL]: 3, [GameStatus.SUSPENDED]: 4, [GameStatus.POSTPONED]: 5, [GameStatus.CANCELED]: 6 }[g.status]);

/** Card label for a live game: "▲ 7th", "Mid 7th"; ESPN's own wording if it can't be parsed. */
export const inningLabel = (g: Game): string => {
  if (!g.half) return g.detail || 'Live';
  if (g.half === 'top') return `▲ ${ord(g.inning)}`;
  if (g.half === 'bottom') return `▼ ${ord(g.inning)}`;
  return `${g.half === 'mid' ? 'Mid' : 'End'} ${ord(g.inning)}`;
};

/** The middle of the 7th, from the scoreboard (cards) — the detail view uses the plays. */
export const inStretch = (g: Game) => g.status === GameStatus.LIVE && g.half === 'mid' && g.inning === 7;

const HIT_RE = /\b(singled|doubled|tripled|homered|hit a (grand slam|home run|inside-the-park))/;
const NO_AB_RE = /\b(walked|intentionally walked|hit by pitch|sacrifice|catcher's interference)\b/;
export const pitchKind = (kind: string): 'ball' | 'strike' | 'play' => /^ball/.test(kind) ? 'ball' : /^(strike|foul)/.test(kind) ? 'strike' : 'play';
export const isHitKind = (kind: string) => /^(single|double|triple|home-run)/.test(kind);

export interface PlayState {
  started: boolean;
  inning: number;
  half: 'T' | 'B';
  /** Between halves: M (middle) or E (end). */
  mid: 'M' | 'E' | null;
  label: string;
  outs: number;
  balls: number;
  strikes: number;
  runners: [string, string, string];
  pitcherId: string;
  batterId: string;
  /** Pitches of the current (or just-finished) at-bat. */
  pitches: Play[];
  lastResult: Play | null;
  away: number;
  home: number;
  /** Pitches thrown today, by pitcher. */
  pitchCount: Record<string, number>;
  /** Today's hits and at-bats, by batter. */
  line: Record<string, { h: number; ab: number }>;
  stretch: boolean;
}

/** The game as of its latest play. */
export const playState = (plays: Play[]): PlayState => {
  let outs = 0, balls = 0, strikes = 0, inning = 1, half: 'T' | 'B' = 'T', mid: 'M' | 'E' | null = null;
  let runners: [string, string, string] = ['', '', ''], pitcherId = '', batterId = '', abStart = 0;
  let lastResult: Play | null = null, away = 0, home = 0;
  const pitchCount: Record<string, number> = {}, line: Record<string, { h: number; ab: number }> = {};
  const bl = (id: string) => (line[id] ??= { h: 0, ab: 0 });
  plays.forEach((p, i) => {
    if (p.kind === 'start-inning') { inning = p.inning; half = p.half === 'B' ? 'B' : 'T'; outs = 0; balls = strikes = 0; runners = ['', '', '']; mid = null; return; }
    if (p.kind === 'end-inning') { mid = p.half === 'E' ? 'E' : 'M'; outs = 3; runners = ['', '', '']; balls = strikes = 0; return; }
    if (p.kind === 'start-batterpitcher') { balls = strikes = 0; abStart = i; }
    if (p.pitcherId) pitcherId = p.pitcherId;
    if (p.batterId) batterId = p.batterId;
    if (p.summary === 'P') {
      balls = Math.min(p.balls ?? balls, 3); strikes = Math.min(p.strikes ?? strikes, 2);
      if (p.pitcherId) pitchCount[p.pitcherId] = (pitchCount[p.pitcherId] || 0) + 1;
    }
    if (p.kind === 'play-result') {
      const t = p.text.toLowerCase();
      if (plays[i + 1]?.kind === 'end-batterpitcher') {
        outs = p.outs ?? outs; lastResult = p;
        if (p.batterId) { if (HIT_RE.test(t)) bl(p.batterId).h++; if (!NO_AB_RE.test(t)) bl(p.batterId).ab++; }
      } else if (t.trim()) lastResult = p;
    }
    if (p.kind !== 'end-batterpitcher' || p.onFirst || p.onSecond || p.onThird) runners = [p.onFirst, p.onSecond, p.onThird];
    away = Math.max(away, p.away); home = Math.max(home, p.home);
  });
  const label = mid === 'M' ? `Mid ${ord(inning)}` : mid === 'E' ? `End ${ord(inning)}` : `${half === 'T' ? '▲' : '▼'} ${ord(inning)}`;
  return {
    started: plays.some(p => p.summary === 'P'), inning, half, mid, label, outs: Math.min(outs, 3), balls, strikes, runners, pitcherId, batterId,
    pitches: plays.slice(abStart).filter(p => p.summary === 'P'), lastResult, away, home, pitchCount, line,
    stretch: mid === 'M' && inning === 7,
  };
};

// ---- standings ----

export const pctText = (p: number) => p.toFixed(3).replace(/^0/, '');
const gamesBack = (lead: StandingRow, r: StandingRow) => ((lead.w - r.w) + (r.l - lead.l)) / 2;
export const gbText = (x: number) => x === 0 ? '—' : `${x < 0 ? '+' : ''}${Math.abs(x) % 1 ? Math.abs(x).toFixed(1) : Math.abs(x)}`;

export interface WildCard { leaders: (StandingRow & { division: string })[]; race: (StandingRow & { wcgb: number })[] }
/** Division leaders, then everyone else by record with games back of the third wild card. */
export const wildCard = (s: Standings, league: 'AL' | 'NL'): WildCard => {
  const divs = s.divisions.filter(d => d.league === league);
  const leaders = divs.map(d => ({ ...d.rows[0], division: d.name })).sort((a, b) => b.pct - a.pct);
  const lead = new Set(leaders.map(r => r.teamId));
  const rest = divs.flatMap(d => d.rows).filter(r => !lead.has(r.teamId)).sort((a, b) => b.pct - a.pct || b.w - a.w);
  const third = rest[2];
  return { leaders, race: rest.map(r => ({ ...r, wcgb: third ? gamesBack(third, r) : 0 })) };
};

export const divisionOf = (s: Standings, teamId: string): { division: Division; place: number } | null => {
  for (const d of s.divisions) { const i = d.rows.findIndex(r => r.teamId === teamId); if (i >= 0) return { division: d, place: i + 1 }; }
  return null;
};

// ---- odds ----

/** Win chances from two moneylines with the bookmaker's margin taken out. */
export const moneylineChances = (away: number, home: number): [number, number] => {
  const imp = (m: number) => m < 0 ? -m / (-m + 100) : 100 / (m + 100);
  const a = imp(away), h = imp(home);
  return [a / (a + h), h / (a + h)];
};
export const mlText = (m: number) => `${m > 0 ? '+' : ''}${m}`;

export const headshot = (id: string) => `https://a.espncdn.com/combiner/i?img=/i/headshots/mlb/players/full/${id}.png&w=96&h=70&scale=crop`;
