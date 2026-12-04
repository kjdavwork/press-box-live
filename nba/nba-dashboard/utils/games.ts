import { Game, GameDetailData, GameStatus, LiveState, Notice, Play, SideLive, TeamLive } from '../types';
import { clockSeconds } from './date';

/** In progress, at a break, or at halftime: the board polls faster and live data is fetched. */
export const isLive = (g: Game): boolean =>
  g.status === GameStatus.LIVE || g.status === GameStatus.END_PERIOD || g.status === GameStatus.HALFTIME;

/** Board order: live, then upcoming, then final. */
export const stateOrder = (g: Game): number =>
  isLive(g) ? 0 : g.status === GameStatus.SCHEDULED ? 1 : 2;

/* ---------------------------------------------------------------------------
 * In-game notices, ported from the NHL app's rules (gameUtils.js:
 * getMeaningfulStoppage / getPenaltyDisplay, timing in useGameDetail.js) to
 * ESPN's NBA play-by-play. Approved in the 2026-11-08 mockup.
 * ------------------------------------------------------------------------- */

type PlayKind = 'eject' | 'chal-result' | 'chal' | 'review' | 'timeout' | 'tech' | 'flagrant'
  | 'end-period' | 'end-game' | 'sub' | 'foul' | 'action';

export const playKind = (p: Play): PlayKind => {
  const t = p.type || '', x = p.text || '';
  if (/eject/i.test(x)) return 'eject';
  if (/coach'?s challenge \(/i.test(t)) return 'chal-result';  // "Coach's Challenge (Overturned)" / "(Stands)"
  if (/challenge/i.test(t)) return 'chal';                      // pending
  if (/review/i.test(t)) return 'review';                       // "Ref-Initiated Review (Supported)"
  if (/timeout/i.test(t)) return 'timeout';
  if (/free throw/i.test(t)) return 'action';                   // "Free Throw - Technical" is play, not a foul
  if (/technical/i.test(t)) return 'tech';
  if (/flagrant/i.test(t)) return 'flagrant';
  if (t === 'End Period') return 'end-period';
  if (t === 'End Game') return 'end-game';
  if (t === 'Substitution') return 'sub';
  if (/foul/i.test(t)) return 'foul';
  return 'action';
};

/** Plays that mean the ball is live again (hockey's equivalent was the faceoff). */
const RESUMES = new Set<PlayKind>(['action', 'foul']);
/** Kinds shown in the "Stoppages & fouls" play-by-play filter. */
export const EVENT_KINDS = new Set<PlayKind>(['timeout', 'chal', 'chal-result', 'review', 'tech', 'flagrant', 'eject']);

const STOPPAGE_CAP_MS = 180_000; // safety cap: a stoppage never shows longer than 3 minutes
const RESULT_WINDOW_MS = 45_000; // results and fouls: 45 seconds, like the NHL penalty banner

const bracketTeam = (text: string): string | null => /\[([^\]]+)\]/.exec(text)?.[1] ?? null;

/**
 * Notices active after play `i`, as of `now` (ms). Ages come from each play's
 * `wallclock`. `teamName`/`teamAbbr` resolve play team ids.
 */
export const noticesAt = (
  plays: Play[], i: number, now: number,
  teamName: (id: string) => string, teamAbbr: (id: string) => string,
): Notice[] => {
  if (i < 0 || !plays[i]) return [];
  const age = (k: number) => now - (Date.parse(plays[k].wallclock) || now);
  const out: Notice[] = [];
  const k0 = playKind(plays[i]);
  if (k0 === 'end-period' || k0 === 'end-game') return out;

  // 1. A stoppage in progress (timeout, pending challenge): shown until play
  //    resumes. Substitutions during a timeout don't count as play.
  let resolved = false;
  for (let k = i; k >= Math.max(0, i - 30); k--) {
    const kd = playKind(plays[k]);
    if (RESUMES.has(kd) || kd === 'end-period') break;
    if (kd === 'chal-result') resolved = true;
    if (kd === 'timeout') {
      if (age(k) < STOPPAGE_CAP_MS) {
        out.push({ kind: 'info', label: 'TIMEOUT', text: plays[k].teamId ? `${teamName(plays[k].teamId)} timeout` : 'Official timeout' });
      }
      break;
    }
    if (kd === 'chal' && !resolved) {
      if (age(k) < STOPPAGE_CAP_MS) {
        out.push({ kind: 'info', label: 'CHALLENGE', text: `${teamName(plays[k].teamId)} challenge the call · under review` });
      }
      break;
    }
  }

  // 2. Results and fouls worth a banner, each kind once, for 45 seconds.
  const seen = new Set<PlayKind>();
  for (let k = i; k >= Math.max(0, i - 25) && age(k) < RESULT_WINDOW_MS; k--) {
    const p = plays[k], kd = playKind(p), x = p.text;
    if (seen.has(kd)) continue;
    const who = p.teamId ? ` (${teamAbbr(p.teamId)})` : '';
    if (kd === 'chal-result') {
      const team = bracketTeam(x) || teamName(p.teamId);
      out.push({ kind: 'info', label: 'CHALLENGE', text: /OVERTURNED/i.test(x)
        ? `${team} challenge succeeds: call overturned, timeout kept`
        : `${team} challenge fails: call stands, timeout charged` });
    } else if (kd === 'review') {
      out.push({ kind: 'info', label: 'REVIEW', text: `Replay review: ${/OVERTURNED/i.test(x) ? 'call overturned' : 'call stands'}` });
    } else if (kd === 'tech') {
      out.push({ kind: 'warn', label: /double/i.test(p.type) ? 'DOUBLE TECHNICAL' : 'TECHNICAL',
        text: `${x.replace(/\s*(double )?technical.*$/i, '').trim() || 'Bench'}${who}` });
    } else if (kd === 'flagrant') {
      const two = /type 2/i.test(p.type);
      out.push({ kind: two ? 'bad' : 'warn', label: two ? 'FLAGRANT 2' : 'FLAGRANT 1',
        text: `${x.replace(/\s*flagrant.*$/i, '').trim()}${who}` });
    } else if (kd === 'eject') {
      out.push({ kind: 'bad', label: 'EJECTED', text: x });
    } else continue;
    seen.add(kd);
  }
  return out;
};

/**
 * Team fouls in the last 2:00 of the current period, from the plays. ESPN's
 * `foulsToGive` looked like a flat 4 − fouls even inside the last two minutes
 * (MIL: 0 fouls, 4 to give at 1:55 Q2, 2026-11-08), where the rule allows one.
 */
const lastTwoMinuteFouls = (plays: Play[], teamId: string): number => {
  const last = plays[plays.length - 1];
  if (!last) return 0;
  let n = 0;
  for (let k = plays.length - 1; k >= 0 && plays[k].period === last.period; k--) {
    const p = plays[k];
    if (p.teamId !== teamId || clockSeconds(p.clock) > 120) continue;
    const kd = playKind(p);
    if ((kd === 'foul' || kd === 'flagrant') && !/offensive|technical/i.test(p.type)) n++;
  }
  return n;
};

/**
 * One team's counters as shown. Fouls and timeouts are ESPN's. Penalty: ESPN's
 * bonusState (anything but NONE), or one team foul already in the last 2:00
 * (the NBA rule: the 2nd foul there is a penalty foul). Fouls to give is
 * capped at 1 inside the last 2:00.
 */
const sideLive = (t: TeamLive | undefined, plays: Play[], teamId: string, clock: string): SideLive | null => {
  if (!t || (t.fouls == null && t.timeoutsLeft == null)) return null;
  const last2 = clockSeconds(clock) <= 120;
  const inPenalty = (!!t.bonusState && t.bonusState !== 'NONE') || (last2 && lastTwoMinuteFouls(plays, teamId) >= 1);
  let toGive = t.foulsToGive;
  if (inPenalty) toGive = 0;
  else if (last2 && toGive != null) toGive = Math.min(1, toGive);
  return { timeoutsLeft: t.timeoutsLeft, fouls: t.fouls, foulsToGive: toGive, inPenalty };
};

/** Everything live the card and detail view show beyond the score. */
export const liveState = (g: Game, d: GameDetailData | undefined, now: number): LiveState => {
  const live = isLive(g);
  const plays = d?.plays ?? [];
  const tn = (id: string) => (id === g.home.id ? g.home.nickname : id === g.away.id ? g.away.nickname : 'Official');
  const ta = (id: string) => (id === g.home.id ? g.home.abbreviation : id === g.away.id ? g.away.abbreviation : '');
  const running = g.status === GameStatus.LIVE;
  const notices = running && plays.length
    ? noticesAt(plays, plays.length - 1, Math.max(now, Date.parse(plays[plays.length - 1].wallclock) || 0), tn, ta)
    : [];
  const margin = Math.abs(g.home.score - g.away.score);
  return {
    home: live && d ? sideLive(d.home, plays, g.home.id, g.clock) : null,
    away: live && d ? sideLive(d.away, plays, g.away.id, g.clock) : null,
    notices,
    // The NBA's own clutch definition: 4th quarter or OT, 5:00 or less, within 5.
    clutch: running && g.period >= 4 && clockSeconds(g.clock) <= 300 && margin <= 5,
  };
};
