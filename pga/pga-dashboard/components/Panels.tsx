import React from 'react';
import { Notice, PastWinner, Player, ScheduleEntry, Tournament } from '../types';
import { fmtToPar, holeKind, holeStats, ordinal, parMap } from '../utils/golf';
import { SCHEDULE_SPAN } from '../services/espnService';
import { formatDateRange, formatShortDate, formatTime } from '../utils/date';

/** Notices newer than this are marked and put a chip on the player's row. */
export const RECENT_MS = 20 * 60_000;

export const FeedPanel: React.FC<{ notices: Notice[]; now: number; live: boolean; cup?: boolean }> = ({ notices, now, live, cup }) => {
  const dated = notices.filter(n => n.t != null).sort((a, b) => (b.t as number) - (a.t as number)).slice(0, 30);
  const earlier = notices.filter(n => n.t == null);
  return (
    <section className="panel" data-pane-id="feed">
      <div className="panel-h"><h3>Live</h3><small className="muted-sm">Newest first</small></div>
      <ul className="feed">
        {dated.map(n => (
          <li key={n.id} className={now - (n.t as number) < RECENT_MS ? 'new' : ''}>
            <time>{formatTime(n.t as number)}</time>
            <span className={n.team ? `t-${n.team}` : undefined}><i className={`k ${n.kind}`} />{n.text}</span>
          </li>
        ))}
        {earlier.length > 0 && <li className="feed-sub"><span>{cup ? 'Earlier results' : 'Earlier this round'}</span></li>}
        {(cup ? [...earlier].reverse() : earlier).map(n => (
          <li key={n.id}><time>—</time><span className={n.team ? `t-${n.team}` : undefined}><i className={`k ${n.kind}`} />{n.text}</span></li>
        ))}
        {!dated.length && !earlier.length && (
          <li><time /><span>{cup
            ? 'Match results, session winners and the cup result show up here as they happen.'
            : live
            ? 'Watching for eagles, birdie runs, lead changes and cut-line moves. They appear here as they happen.'
            : 'Eagles, birdie runs, lead changes and the cut line show up here once play starts.'}</span></li>
        )}
      </ul>
      <p className="panel-note">{cup
        ? 'Red times are from the last 20 minutes. Results from before you opened the page are listed newest session first, without times.'
        : 'Red times are from the last 20 minutes. ★ lines are your players’ birdies and bogeys. The list starts when you open the page.'}</p>
    </section>
  );
};

export const CoursePanel: React.FC<{ tournament: Tournament }> = ({ tournament: t }) => {
  const c = t.course;
  if (!c) return null;
  const stats = holeStats(t);
  const ranked = stats.filter(s => s.rank != null).sort((a, b) => (a.rank as number) - (b.rank as number));
  const maxAbs = Math.max(0.3, ...ranked.map(s => Math.abs(s.avg as number)));
  const out = c.holes.filter(h => h.n <= 9).reduce((s, h) => s + h.par, 0);
  return (
    <section className="panel" data-pane-id="course">
      <div className="panel-h"><h3>Course</h3></div>
      <div className="course-sum">
        <span><b>{c.name}</b></span>
        <span>Par {c.par} (out {out}, in {c.par - out})</span>
        {c.yards > 0 && <span>{c.yards.toLocaleString('en-US')} yds</span>}
        {ranked.length > 0 && <span>Hardest: <b>{ranked[0].n}</b> · Easiest: <b>{ranked[ranked.length - 1].n}</b></span>}
      </div>
      <table className="course">
        <thead><tr><th>Hole</th><th>Par</th><th>Yds</th><th title="Field scoring average">Avg</th><th>Rank</th><th>vs par</th></tr></thead>
        <tbody>
          {stats.map(s => (
            <tr key={s.n}>
              <td>{s.n}</td><td>{s.par}</td><td>{s.yards || ''}</td>
              <td>{s.avg == null ? '—' : (s.par + s.avg).toFixed(2)}</td><td>{s.rank ?? '—'}</td>
              <td>{s.avg != null && (
                <div className="diff" title={`${s.avg >= 0 ? '+' : ''}${s.avg.toFixed(2)} vs par`}>
                  <i className={s.avg >= 0 ? 'hard' : 'easy'} style={{ width: `${(Math.abs(s.avg) / maxAbs * 50).toFixed(1)}%` }} />
                </div>
              )}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {t.leaders.length > 0 && (
        <>
          <div className="panel-h" style={{ paddingTop: 14 }}><h3 style={{ fontSize: 16 }}>Field leaders</h3></div>
          <ul className="leaders">{t.leaders.map(L => <li key={L.stat}><span>{L.stat}</span><b>{L.name} · {L.value}</b></li>)}</ul>
        </>
      )}
    </section>
  );
};

const DAY_MS = 24 * 60 * 60_000;
// ESPN can stay on a finished event for weeks between seasons. `end` is the
// start of the last day, so this is the Wednesday after a Sunday finish.
const LAST_EVENT_AFTER_MS = 3 * DAY_MS;

/** The first event after `t` that isn't over yet, for the line above a finished leaderboard. */
export const nextEvent = (t: Tournament, schedule: ScheduleEntry[], nextSeason: ScheduleEntry[], now: number): ScheduleEntry | null => {
  const all = [...schedule, ...nextSeason];
  const i = all.findIndex(s => s.id === t.id);
  return i < 0 ? null : all.slice(i + 1).find(s => Date.parse(s.end) + DAY_MS > now) ?? null;
};

/** Opens an event through the address (`#event-<id>`); App listens for the change. */
const EventLink: React.FC<{ id: string; children: React.ReactNode }> = ({ id, children }) =>
  <a className="ev-link" href={`#event-${id}`}>{children}</a>;

/**
 * Past events and this week's link to their leaderboards (`#event-<id>`);
 * events not yet started don't (their fields are empty). `pastView` = an
 * event other than ESPN's current one is open: offer the way back.
 * "Coming up" runs on into next season at the end of a season, with the year
 * on dates that aren't in this one.
 */
export const SchedulePanel: React.FC<{ tournament: Tournament; schedule: ScheduleEntry[]; lastSeason: ScheduleEntry[]; nextSeason: ScheduleEntry[]; winners: PastWinner[]; pastView: boolean }> =
  ({ tournament: t, schedule, lastSeason, nextSeason, winners, pastView }) => {
  const all = [...lastSeason, ...schedule, ...nextSeason];
  const i = all.findIndex(s => s.id === t.id);
  const next = i >= 0 ? all.slice(i + 1, i + 1 + SCHEDULE_SPAN) : [];
  const recent = [...winners].sort((a, b) => b.start.localeCompare(a.start));
  const now = Date.now();
  const thisYear = new Date(now).getFullYear();
  const over = t.state === 'post' && now > Date.parse(t.end) + LAST_EVENT_AFTER_MS;
  const started = schedule.filter(s => Date.parse(s.start) <= now).reverse(); // newest first
  return (
    <section className="panel" data-pane-id="sched">
      <div className="panel-h"><h3>Schedule</h3>{pastView && <a className="ev-back" href="#">Back to this week</a>}</div>
      <div className="sched">
        <h4>{pastView ? 'Showing' : over ? 'Last event' : 'This week'}</h4>
        <ul><li className="now"><span>{t.name}</span><span className="d">{formatShortDate(t.start)}–{formatShortDate(t.end)}</span></li></ul>
        {next.length > 0 && <>
          <h4>Coming up</h4>
          <ul>{next.map(s => <li key={s.id}><span>{s.name}</span><span className="d">{formatDateRange(s.start, s.end, new Date(s.start).getUTCFullYear() !== thisYear)}</span></li>)}</ul>
        </>}
        <h4>Recent winners</h4>
        <ul>
          {t.state === 'post' && t.winner && <li className="now"><span>{t.name}</span><span className="d">{t.winner}{t.cup ? '' : ` ${fmtToPar(t.players[0]?.toPar)}`}</span></li>}
          {recent.map(w => <li key={w.id}><EventLink id={w.id}>{w.name}</EventLink><span className="d">{w.winner}{w.toPar == null ? '' : ` ${fmtToPar(w.toPar)}`}</span></li>)}
          {!recent.length && !(t.state === 'post' && t.winner) && <li><span className="d">Loading…</span></li>}
        </ul>
        {started.length > 0 && (
          <details className="season">
            <summary>All events this season ({started.length})</summary>
            <ul>{started.map(s => (
              <li key={s.id} className={s.id === t.id ? 'now' : ''}>
                {s.id === t.id ? <span>{s.name}</span> : <EventLink id={s.id}>{s.name}</EventLink>}
                <span className="d">{formatShortDate(s.start)}</span>
              </li>
            ))}</ul>
          </details>
        )}
      </div>
    </section>
  );
};

export const PlayoffBanner: React.FC<{ tournament: Tournament }> = ({ tournament: t }) => {
  const po = t.players.filter(p => p.playoff);
  if (po.length < 2) return null;
  const par = parMap(t.course);
  const holes = Math.max(0, ...po.map(p => p.playoffHoles.length));
  const done = t.state === 'post';
  const names = (ps: Player[]) => ps.length === 2 ? `${ps[0].short} and ${ps[1].short}` : `${ps.length} players`;
  return (
    <div className="po-banner">
      <b>{done && t.winner ? `${t.winner} wins the playoff` : `Playoff · ${names(po)} at ${fmtToPar(po[0].toPar)}`}</b>
      <div className="po-holes">
        {Array.from({ length: holes }, (_, i) => {
          const h = po.find(p => p.playoffHoles[i])!.playoffHoles[i].hole;
          return (
            <span key={i}><b className="po-n">Hole {i + 1}</b> · {ordinal(h)}, par {par[h]}:{' '}
              {po.map((p, j) => {
                const x = p.playoffHoles[i];
                return <React.Fragment key={p.id}>{j > 0 && ' · '}{p.last}{' '}
                  {x ? <span className={`sc sm ${holeKind(x.strokes - (par[x.hole] ?? x.strokes))}`}>{x.strokes}</span> : <span title="ESPN has no score for this hole yet">–</span>}
                </React.Fragment>;
              })}
            </span>
          );
        })}
        {!done && <span>{holes ? `Playing hole ${holes + 1}` : 'Heading to the first playoff hole'}</span>}
      </div>
    </div>
  );
};

