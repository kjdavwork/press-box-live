import { Cup, CupMatch, Notice, Tournament } from '../types';

// Team match play: the Ryder Cup and the Presidents Cup (V4).

export const TEAM_NAME: Record<string, string> = { USA: 'United States', EUR: 'Europe', INTL: 'International' };
export const teamName = (abbr: string, fallback = abbr) => TEAM_NAME[abbr] || fallback;

/** Points in each event, so "to win" is right before later sessions' pairings are out. */
export const CUP_POINTS: Record<string, number> = { 'Ryder Cup': 28, 'Presidents Cup': 30 };

/**
 * Who holds the Ryder Cup going into each edition, by year. The holder keeps
 * it on a 14–14 tie. Add the next year after each Ryder Cup (Europe won in
 * 2025, so it holds the cup for 2027). The Presidents Cup has no such rule
 * here: a tie is shown as a tie.
 */
export const RYDER_HOLDER: Record<number, string> = { 2025: 'EUR', 2027: 'EUR' };

export const FORMAT_NAME: Record<string, string> = { foursome: 'Foursomes', fourball: 'Four-Balls', singles: 'Singles' };
export const formatName = (f: string) => FORMAT_NAME[f] || f;

/** "Friday Morning Foursomes" → "Fri AM"; "Sunday Singles" → "Sun". */
export const sessionShort = (name: string): string => {
  const w = name.split(' ');
  return w[0].slice(0, 3) + (w[1] === 'Morning' ? ' AM' : w[1] === 'Afternoon' ? ' PM' : '');
};

/** 14.5 → "14½", 0.5 → "½". */
export const fmtPts = (x: number): string => (x === 0 ? '0' : `${Math.floor(x) || ''}${x % 1 ? '½' : ''}`);

export const toWin = (cup: Cup) => cup.total / 2 + 0.5;

export interface MatchStatus {
  state: 'pre' | 'in' | 'post';
  /** Holes played. */
  thru: number;
  /** Holes up for sides[0] (negative = sides[1] ahead). */
  margin: number;
  /** Team ahead, or that won; null when level or halved. */
  leader: string | null;
  /** "2 UP", "AS", "3 & 2", "Halved". */
  text: string;
  dormie: boolean;
}

export const matchStatus = (m: CupMatch): MatchStatus => {
  let margin = 0;
  for (const h of m.holes) margin += h === 'a' ? 1 : h === 'b' ? -1 : 0;
  const thru = m.holes.length;
  if (m.state === 'post') {
    const leader = m.halved ? null : m.winner;
    return { state: 'post', thru, margin, leader, text: m.halved ? 'Halved' : m.result || 'Final', dormie: false };
  }
  if (m.state === 'pre' || thru === 0) {
    return { state: m.state, thru, margin: 0, leader: null, text: 'AS', dormie: false };
  }
  const leader = margin > 0 ? m.sides[0].team : margin < 0 ? m.sides[1].team : null;
  return { state: 'in', thru, margin, leader, text: margin ? `${Math.abs(margin)} UP` : 'AS', dormie: margin !== 0 && Math.abs(margin) === 18 - thru };
};

export interface CupScore {
  /** Points from finished matches, by team. */
  done: Record<string, number>;
  /** Points the matches on the course would add if they ended as they stand. */
  proj: Record<string, number>;
  live: number;
  pre: number;
}

/** Points so far, for the whole event or one session. */
export const cupScore = (cup: Cup, session?: number): CupScore => {
  const [A, B] = cup.teams.map(t => t.abbr);
  const r: CupScore = { done: { [A]: 0, [B]: 0 }, proj: { [A]: 0, [B]: 0 }, live: 0, pre: 0 };
  cup.sessions.forEach((s, i) => {
    if (session != null && i !== session) return;
    for (const m of s.matches) {
      const st = matchStatus(m);
      const into = st.state === 'post' ? r.done : st.state === 'in' ? r.proj : null;
      if (st.state === 'in') r.live++;
      if (st.state === 'pre') r.pre++;
      if (!into) continue;
      if (st.leader) into[st.leader] += 1; else { into[A] += 0.5; into[B] += 0.5; }
    }
  });
  return r;
};

/** The session being played or next up; the last one once everything is over. */
export const currentSession = (cup: Cup): number => {
  const i = cup.sessions.findIndex(s => s.matches.some(m => m.state !== 'post'));
  return i < 0 ? Math.max(0, cup.sessions.length - 1) : i;
};

/** "Europe retains" (holder reaches half) or "wins" (more than half); null while undecided. */
export const cupDecided = (cup: Cup): { team: string; won: boolean; points: number } | null => {
  const s = cupScore(cup);
  for (const t of cup.teams) {
    const p = s.done[t.abbr];
    if (p >= toWin(cup)) return { team: t.abbr, won: true, points: p };
  }
  if (cup.holder && s.done[cup.holder] >= cup.total / 2) return { team: cup.holder, won: false, points: s.done[cup.holder] };
  return null;
};

const sideNames = (m: CupMatch, i: 0 | 1) => m.sides[i].players.map(p => p.last).join(' / ');

const matchNotice = (cup: Cup, s: number, m: CupMatch, t: number | null): Notice => {
  const sess = cup.sessions[s];
  if (m.halved) {
    return { id: `match:${m.id}`, t, kind: 'match',
      text: `Halved: ${sideNames(m, 0)} and ${sideNames(m, 1)}${m.notPlayed ? ' (not played)' : ''} · ${sessionShort(sess.name)} ${formatName(sess.format)}` };
  }
  const w = m.sides[0].team === m.winner ? 0 : 1;
  return { id: `match:${m.id}`, t, kind: 'match', team: m.winner || undefined,
    text: `${m.winner} ${sideNames(m, w as 0 | 1)} beat ${sideNames(m, (1 - w) as 0 | 1)}, ${m.result} · ${sessionShort(sess.name)} ${formatName(sess.format)}` };
};

const sessionNotice = (cup: Cup, s: number, t: number | null): Notice | null => {
  const sess = cup.sessions[s];
  if (!sess.matches.length || sess.matches.some(m => m.state !== 'post')) return null;
  const sc = cupScore(cup, s).done;
  const [A, B] = cup.teams.map(x => x.abbr);
  const lead = sc[A] === sc[B] ? null : sc[A] > sc[B] ? A : B;
  return { id: `session:${s}`, t, kind: 'session', team: lead || undefined,
    text: lead ? `${teamName(lead)} takes ${sess.name}, ${fmtPts(sc[lead])}–${fmtPts(sc[lead === A ? B : A])}`
      : `${sess.name} halved, ${fmtPts(sc[A])}–${fmtPts(sc[B])}` };
};

const decidedNotice = (cup: Cup, name: string, t: number | null): Notice | null => {
  const d = cupDecided(cup);
  if (!d) return null;
  return { id: `cup:${d.won ? 'won' : 'kept'}`, t, kind: 'cup', team: d.team,
    text: `${teamName(d.team)} ${d.won ? 'wins' : 'retains'} the ${name} with ${fmtPts(d.points)} points` };
};

/** On first load: every finished match, finished session and a decided cup, undated. */
export const seedCupNotices = (t: Tournament): Notice[] => {
  const cup = t.cup;
  if (!cup) return [];
  const out: Notice[] = [];
  cup.sessions.forEach((s, i) => {
    s.matches.forEach(m => { if (m.state === 'post') out.push(matchNotice(cup, i, m, null)); });
    const sn = sessionNotice(cup, i, null);
    if (sn) out.push(sn);
  });
  const d = decidedNotice(cup, t.name, null);
  if (d) out.push(d);
  return out;
};

/** Between two refreshes: matches that finished, sessions completed, the cup won or retained. */
export const detectCupNotices = (prev: Tournament, next: Tournament, now: number): Notice[] => {
  const a = prev.cup, b = next.cup;
  if (!a || !b) return [];
  const was = new Map(a.sessions.flatMap(s => s.matches).map(m => [m.id, m.state]));
  const out: Notice[] = [];
  b.sessions.forEach((s, i) => {
    let finished = false;
    s.matches.forEach(m => {
      if (m.state === 'post' && was.get(m.id) !== 'post') { out.push(matchNotice(b, i, m, now)); finished = true; }
    });
    if (finished) { const sn = sessionNotice(b, i, now); if (sn) out.push(sn); }
  });
  const d0 = cupDecided(a), d1 = cupDecided(b);
  if (d1 && (!d0 || d0.won !== d1.won)) { const d = decidedNotice(b, next.name, now); if (d) out.push(d); }
  return out;
};
