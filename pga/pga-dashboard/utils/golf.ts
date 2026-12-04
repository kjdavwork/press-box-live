import { Celebration, Course, Notice, Player, PlayerState, Round, Tournament } from '../types';

/** Out of the event: missed the cut, withdrew or was disqualified. */
export const isOut = (p: Player) =>
  p.state === PlayerState.CUT || p.state === PlayerState.WITHDRAWN || p.state === PlayerState.DISQUALIFIED;

/** −5 → "−5" (a real minus sign), 0 → "E", 3 → "+3". */
export const fmtToPar = (n: number | null | undefined): string =>
  n == null ? '—' : n === 0 ? 'E' : n < 0 ? `−${-n}` : `+${n}`;

/** CSS class for a score to par: under par is red, as on every golf scoreboard. */
export const toParClass = (n: number | null | undefined): string =>
  n == null ? '' : n < 0 ? 'u' : n === 0 ? 'e' : 'o';

export const ordinal = (n: number): string => {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

export type HoleKind = 'eagle' | 'birdie' | 'par' | 'bogey' | 'double';
/** Scorecard marking for a hole, from strokes relative to par. */
export const holeKind = (diff: number): HoleKind =>
  diff <= -2 ? 'eagle' : diff === -1 ? 'birdie' : diff === 0 ? 'par' : diff === 1 ? 'bogey' : 'double';

export const parMap = (course: Course | null): Record<number, number> => {
  const m: Record<number, number> = {};
  (course?.holes || []).forEach(h => { m[h.n] = h.par; });
  return m;
};

/** Score to par over the holes of a round played so far. */
export const roundToPar = (r: Round, par: Record<number, number>, upTo = r.holes.length): number =>
  r.holes.slice(0, upTo).reduce((s, h) => s + h.strokes - (par[h.hole] ?? h.strokes), 0);

// ---------------------------------------------------------------------------
// The cut. PGA Tour full-field events cut to the top 65 and ties after
// round 2 (this reproduced the real cut exactly for the 2026 WWT: −5, 75
// players). Small invitationals have no cut; ESPN's tournament data says
// so with no cut round, and fields that small never reach 65 anyway.
const CUT_PLACES = 65;

export interface CutLine { line: number; inside: number }

/** The projected cut while it's still moving: from the end of round 1 until ESPN posts the real one. */
export const projectedCut = (t: Tournament): CutLine | null => {
  if (t.cutScore != null || !t.cutRound || t.round > t.cutRound || t.state !== 'in') return null;
  const active = t.players.filter(p => !isOut(p) && p.toPar != null);
  if (active.length <= CUT_PLACES) return null;
  // Only once round 1 is done: Thursday-morning projections mean nothing.
  if (t.round < 2 && active.some(p => p.state !== PlayerState.FINISHED)) return null;
  const scores = active.map(p => p.toPar as number).sort((a, b) => a - b);
  const line = scores[CUT_PLACES - 1];
  return { line, inside: scores.filter(s => s <= line).length };
};

// ---------------------------------------------------------------------------
// Course stats: field scoring average on each hole, from every score so far.
export interface HoleStat { n: number; par: number; yards: number; avg: number | null; rank: number | null }

export const holeStats = (t: Tournament): HoleStat[] => {
  const sum: Record<number, number> = {}, count: Record<number, number> = {};
  const par = parMap(t.course);
  for (const p of t.players) for (const r of p.rounds) for (const h of r.holes) {
    if (par[h.hole] == null) continue;
    sum[h.hole] = (sum[h.hole] || 0) + h.strokes - par[h.hole];
    count[h.hole] = (count[h.hole] || 0) + 1;
  }
  const stats: HoleStat[] = (t.course?.holes || []).map(h => ({ n: h.n, par: h.par, yards: h.yards, avg: count[h.n] ? sum[h.n] / count[h.n] : null, rank: null }));
  [...stats].filter(s => s.avg != null).sort((a, b) => (b.avg as number) - (a.avg as number)).forEach((s, i) => { s.rank = i + 1; });
  return stats;
};

// ---------------------------------------------------------------------------
// Live notices. ESPN has no event feed and no per-hole times, so the app
// compares each refresh with the one before and reports what changed, as
// the mockup showed (pga/mockup/template.html): eagles and aces; 4+
// birdies or better in a row; −7 or better for the day (and each new low);
// lead changes (quiet on Thursday until someone reaches −4); projected cut
// moves; the cut; a new round under way; playoff; winner. My Players also
// get their own birdie and bogey lines.
const STREAK = 4;
const HOT_DAY = -7;
const QUIET_LEAD = -4;

const names = (ps: Player[]): string =>
  ps.length === 1 ? ps[0].short : ps.length === 2 ? `${ps[0].short} and ${ps[1].short}` : `${ps.length} players`;

const leaders = (t: Tournament): { v: number; ps: Player[] } | null => {
  const active = t.players.filter(p => !isOut(p) && p.toPar != null);
  if (!active.length) return null;
  const v = Math.min(...active.map(p => p.toPar as number));
  return { v, ps: active.filter(p => p.toPar === v) };
};

const trailingRun = (r: Round, par: Record<number, number>, upTo: number): number => {
  let n = 0;
  for (let i = upTo - 1; i >= 0; i--) { if (r.holes[i].strokes < (par[r.holes[i].hole] ?? 0)) n++; else break; }
  return n;
};

const holeText = (p: Player, verb: string, hole: number) => `${p.short} ${verb} the ${ordinal(hole)} (${fmtToPar(p.toPar)})`;

/**
 * What changed between two refreshes of the same event. `favorites` get
 * their own birdie/bogey lines. Returns nothing when the event changed.
 */
export const detectNotices = (prev: Tournament, next: Tournament, now: number, favorites: Set<string>): Notice[] => {
  if (prev.id !== next.id) return [];
  const out: Notice[] = [];
  const par = parMap(next.course);
  const before = new Map(prev.players.map(p => [p.id, p]));

  for (const p of next.players) {
    const old = before.get(p.id);
    if (!old) continue;
    for (const r of p.rounds) {
      const oldRound = old.rounds.find(x => x.n === r.n);
      const from = oldRound ? oldRound.holes.length : 0;
      if (r.holes.length <= from) continue; // nothing new (or ESPN briefly sent less)
      for (let i = from; i < r.holes.length; i++) {
        const h = r.holes[i], diff = h.strokes - (par[h.hole] ?? h.strokes);
        const id = `${p.id}:${r.n}:${h.hole}`;
        if (diff <= -2) {
          const ace = h.strokes === 1;
          out.push({ id: `eagle:${id}`, t: now, kind: ace ? 'ace' : 'eagle', playerId: p.id, chip: ace ? 'Ace' : diff === -2 ? 'Eagle' : 'Albatross', round: r.n, hole: h.hole, diff,
            text: ace ? holeText(p, 'makes a hole-in-one on', h.hole) : holeText(p, diff === -2 ? 'eagles' : 'makes an albatross on', h.hole) });
        } else if (favorites.has(p.id) && diff !== 0) {
          const verb = diff === -1 ? 'birdies' : diff === 1 ? 'bogeys' : `makes ${diff} over on`;
          out.push({ id: `fav:${id}`, t: now, kind: 'fav', playerId: p.id, round: r.n, hole: h.hole, diff, text: `★ ${holeText(p, verb, h.hole)}` });
        }
      }
      const run = trailingRun(r, par, r.holes.length), oldRun = oldRound ? trailingRun(oldRound, par, from) : 0;
      if (run >= STREAK && run > oldRun) {
        out.push({ id: `streak:${p.id}:${r.n}:${r.holes.length}`, t: now, kind: 'streak', playerId: p.id, chip: `${run} in a row`,
          text: `${p.short}: ${run} birdies or better in a row (${fmtToPar(p.toPar)})` });
      }
      const day = roundToPar(r, par), oldLow = oldRound ? Math.min(0, ...oldRound.holes.map((_, i) => roundToPar(oldRound, par, i + 1))) : 0;
      if (day <= HOT_DAY && day < Math.min(oldLow, HOT_DAY + 1)) {
        out.push({ id: `hot:${p.id}:${r.n}:${day}`, t: now, kind: 'hot', playerId: p.id, chip: `${fmtToPar(day)} today`,
          text: `${p.short} is ${fmtToPar(day)} today through ${r.holes.length} holes` });
      }
    }
  }

  const L0 = leaders(prev), L1 = leaders(next);
  if (L1 && L0) {
    const key = (L: { v: number; ps: Player[] }) => `${L.v}|${L.ps.map(p => p.id).sort().join(',')}`;
    if (key(L0) !== key(L1) && (next.round > 1 || L1.v <= QUIET_LEAD)) {
      const text = L1.ps.length === 1 ? `${L1.ps[0].short} leads alone at ${fmtToPar(L1.v)}`
        : L1.ps.length <= 3 ? `${names(L1.ps)} share the lead at ${fmtToPar(L1.v)}`
        : `${L1.ps.length} players share the lead at ${fmtToPar(L1.v)}`;
      out.push({ id: `lead:${key(L1)}`, t: now, kind: 'lead', playerId: L1.ps.length === 1 ? L1.ps[0].id : undefined, text });
    }
  }

  const c0 = projectedCut(prev), c1 = projectedCut(next);
  if (c0 && c1 && c0.line !== c1.line) out.push({ id: `cut:${c1.line}:${now}`, t: now, kind: 'cut', text: `Projected cut moves to ${fmtToPar(c1.line)}` });
  if (prev.cutScore == null && next.cutScore != null) {
    out.push({ id: `cutmade:${next.id}`, t: now, kind: 'cut',
      text: `Cut falls at ${fmtToPar(next.cutScore)}${next.cutCount ? `: ${next.cutCount} players make it to the weekend` : ''}` });
  }
  if (next.round > prev.round && next.round <= next.rounds && L1) {
    out.push({ id: `round:${next.id}:${next.round}`, t: now, kind: 'round',
      text: `Round ${next.round} under way: ${names(L1.ps)} ${L1.ps.length === 1 ? 'leads' : 'lead'} at ${fmtToPar(L1.v)}` });
  }
  const po0 = prev.players.filter(p => p.playoff), po1 = next.players.filter(p => p.playoff);
  if (!po0.length && po1.length >= 2) {
    out.push({ id: `playoff:${next.id}`, t: now, kind: 'playoff', text: `${names(po1)} finish tied at ${fmtToPar(po1[0].toPar)}: playoff` });
  }
  for (let i = 0; po1.length && i < Math.max(...po1.map(p => p.playoffHoles.length)); i++) {
    const was = Math.max(0, ...po0.map(p => p.playoffHoles.length));
    if (i < was) continue;
    const scored = po1.filter(p => p.playoffHoles[i]);
    const h = scored[0].playoffHoles[i].hole;
    out.push({ id: `pohole:${next.id}:${i}`, t: now, kind: 'playoff',
      text: `Playoff hole ${i + 1} (${ordinal(h)}): ${scored.map(p => `${p.last} ${p.playoffHoles[i].strokes}`).join(', ')}` });
  }
  if (prev.state !== 'post' && next.state === 'post' && next.winner) {
    out.push({ id: `win:${next.id}`, t: now, kind: 'win', text: `${next.winner} wins${po1.length ? ' in a playoff' : ''} at ${fmtToPar(next.players[0]?.toPar)}` });
  }
  return out;
};

/** On first load there's nothing to compare with: list the current round's eagles and aces, undated. */
export const seedNotices = (t: Tournament): Notice[] => {
  const par = parMap(t.course), out: Notice[] = [];
  for (const p of t.players) {
    const r = p.rounds.find(x => x.n === Math.min(t.round, t.rounds)); // round 5 = playoff
    if (!r) continue;
    r.holes.forEach(h => {
      const diff = h.strokes - (par[h.hole] ?? h.strokes);
      if (diff > -2) return;
      const ace = h.strokes === 1;
      out.push({ id: `eagle:${p.id}:${r.n}:${h.hole}`, t: null, kind: ace ? 'ace' : 'eagle', playerId: p.id,
        // No total in brackets: the current one isn't what it was at the time.
        text: `${p.short} ${ace ? 'made a hole-in-one on' : diff === -2 ? 'eagled' : 'made an albatross on'} the ${ordinal(h.hole)}` });
    });
  }
  return out;
};

// ---------------------------------------------------------------------------
// Celebrations (approved 2026-11-10 from the mockup). Built from a refresh's
// fresh notices, so they never fire on first load: aces and albatrosses for
// anyone, eagles for anyone, birdies only for My Players (the only birdies
// that get notices).
export const celebrationsFrom = (prev: Tournament, next: Tournament, fresh: Notice[]): Celebration[] => {
  const before = new Map(prev.players.map(p => [p.id, p]));
  const after = new Map(next.players.map(p => [p.id, p]));
  const out: Celebration[] = [];
  for (const n of fresh) {
    if (!n.playerId || n.hole == null || n.diff == null || n.t == null) continue;
    const kind: Celebration['kind'] | null = n.kind === 'ace' ? 'ace' : n.diff <= -3 ? 'albatross' : n.diff === -2 ? 'eagle'
      : n.kind === 'fav' && n.diff === -1 ? 'birdie' : null;
    const a = after.get(n.playerId), b = before.get(n.playerId);
    if (!kind || !a) continue;
    out.push({ id: n.id, kind, playerId: a.id, round: n.round ?? next.round, hole: n.hole,
      from: b?.toPar ?? null, to: a.toPar, fromPos: b?.position ?? '', toPos: a.position, at: n.t });
  }
  return out;
};
