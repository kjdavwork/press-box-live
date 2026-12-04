import React, { useState } from 'react';
import { Cup, CupMatch, CupSide, Tournament } from '../types';
import { cupDecided, cupScore, fmtPts, formatName, matchStatus, sessionShort, teamName, toWin } from '../utils/cup';
import { formatTime, formatTimeZone, formatWeekday } from '../utils/date';

// Team match play (V4), from the approved mockup: the cup score, session
// tabs, match rows with an 18-hole strip, points by session, and a short
// guide to how match play scores. Team colors come from `.t-<ABBR>` classes.

const clamp = (x: number) => Math.max(0, Math.min(1, x));

export const CupScoreCard: React.FC<{ tournament: Tournament; cup: Cup }> = ({ tournament: t, cup }) => {
  const [A, B] = cup.teams;
  const r = cupScore(cup);
  const dA = r.done[A.abbr], dB = r.done[B.abbr], pA = r.proj[A.abbr], pB = r.proj[B.abbr];
  const decided = cupDecided(cup);
  const c = (T: string) => `var(--${T.toLowerCase()}, var(--ink))`;
  const s = (T: string) => `var(--${T.toLowerCase()}-soft, var(--surface-2))`;
  const blocks = Array.from({ length: cup.total }, (_, i) => {
    // One block per point: the first team fills from the left, the second
    // from the right; points from matches they lead now are the light shade.
    const j = cup.total - 1 - i;
    const a1 = clamp(dA - i) * 100, a2 = clamp(dA + pA - i) * 100;
    const b1 = 100 - clamp(dB - j) * 100, b2 = 100 - clamp(dB + pB - j) * 100;
    return <div key={i} className="blk" style={{ background:
      `linear-gradient(90deg, ${c(A.abbr)} 0 ${a1}%, ${s(A.abbr)} ${a1}% ${a2}%, transparent ${a2}% ${b2}%, ${s(B.abbr)} ${b2}% ${b1}%, ${c(B.abbr)} ${b1}% 100%)` }} />;
  });
  const team = (T: typeof A, right: boolean) => (
    <div className={`team t-${T.abbr}${right ? ' right' : ''}`}>
      {T.logo ? <img src={T.logo} alt="" /> : <span className="logo-x" />}
      <div className="cup-who">
        <div className="tn"><span className="tn-l">{T.name}</span><span className="tn-s">{T.abbr}</span></div>
        <div className="tsub">{cup.holder ? (cup.holder === T.abbr ? 'Holds the cup' : 'Challenger') : ''}</div>
      </div>
      <div className="big num">{fmtPts(T === A ? dA : dB)}</div>
    </div>
  );
  return (
    <section className="cup-card" aria-label="Cup score">
      {decided && (
        <div className="cup-banner">🏆 {teamName(decided.team)} {decided.won ? 'wins' : 'retains'} the {t.name}
          <small>{decided.won ? `${fmtPts(decided.points)} points` : `${fmtPts(decided.points)} points: the holder keeps the cup on a tie`}</small>
        </div>
      )}
      <div className="cup-row">
        {team(A, false)}
        <div className="mid"><b>{fmtPts(toWin(cup))}</b><span>to win</span></div>
        {team(B, true)}
      </div>
      <div className="track">
        <div className="blocks" style={{ gridTemplateColumns: `repeat(${cup.total}, minmax(0, 1fr))` }}>{blocks}</div>
        <span className="half" title="Halfway" />
      </div>
      <div className="proj">
        {r.live
          ? <span>Projected if every match on the course ended as it stands: <b>{A.abbr} {fmtPts(dA + pA)} – {B.abbr} {fmtPts(dB + pB)}</b></span>
          : <span>{r.pre ? `${r.pre} ${r.pre === 1 ? 'match' : 'matches'} still to play` : 'All matches complete'}</span>}
        <span className="key"><i style={{ background: c(A.abbr) }} />Won <i style={{ background: s(A.abbr) }} />Leading now</span>
      </div>
    </section>
  );
};

const SideCell: React.FC<{ side: CupSide; right: boolean; lost: boolean }> = ({ side, right, lost }) => (
  <div className={`side${right ? ' b' : ''}${lost ? ' lost' : ''} t-${side.team}`}>
    <div className="heads">{side.players.map(p => p.headshot
      ? <img key={p.id} src={p.headshot} alt="" loading="lazy" />
      : <span key={p.id} className="hx" />)}</div>
    <div className="names">{side.players.map(p => (
      <span className="nm" key={p.id}>
        {p.flag && <img src={p.flag} alt={p.country} title={p.country} />}
        <span>{p.last}</span>
      </span>
    ))}</div>
  </div>
);

const MatchDetail: React.FC<{ m: CupMatch; tournament: Tournament; session: string; format: string }> = ({ m, tournament: t, session, format }) => {
  if (m.notPlayed) return <div className="detail"><p className="note">Halved without being played: each team gets half a point.</p></div>;
  const holes = t.course?.holes.length ? t.course.holes : Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 0, yards: 0 }));
  const [a, b] = m.sides;
  let d = 0;
  const won: React.ReactNode[] = [], run: React.ReactNode[] = [];
  holes.forEach((h, i) => {
    const x = m.holes[i];
    if (x == null) { won.push(<td key={h.n} />); run.push(<td key={h.n} />); return; }
    d += x === 'a' ? 1 : x === 'b' ? -1 : 0;
    const T = x === 'a' ? a.team : x === 'b' ? b.team : null;
    won.push(T ? <td key={h.n} className={`won t-${T}`}>{T}</td> : <td key={h.n} className="as">½</td>);
    const L = d > 0 ? a.team : d < 0 ? b.team : null;
    run.push(L ? <td key={h.n} className={`run t-${L}`}>{Math.abs(d)} UP</td> : <td key={h.n} className="as">AS</td>);
  });
  return (
    <div className="detail">
      <div className="cup-sc"><table>
        <thead><tr><th>Hole</th>{holes.map(h => <th key={h.n}>{h.n}</th>)}</tr></thead>
        <tbody>
          {holes.some(h => h.par) && <tr><td>Par</td>{holes.map(h => <td key={h.n}>{h.par}</td>)}</tr>}
          <tr><td>Hole won</td>{won}</tr>
          <tr><td>Match</td>{run}</tr>
        </tbody>
      </table></div>
      <p className="note">{m.teeTime ? `Tee time ${formatWeekday(m.teeTime)} ${formatTimeZone(m.teeTime)} · ` : ''}{format} · {session}</p>
    </div>
  );
};

const MatchRow: React.FC<{ m: CupMatch; tournament: Tournament; session: string; format: string; open: boolean; onToggle: () => void }> =
  ({ m, tournament, session, format, open, onToggle }) => {
  const st = matchStatus(m);
  const [a, b] = m.sides;
  const chip = st.state === 'pre' ? 'pre' : st.state === 'post' ? (st.leader ? 'won' : '') : st.leader ? 'lead' : '';
  const text = st.state === 'pre' ? (m.teeTime ? formatTime(m.teeTime) : 'TBD') : st.text;
  const sub = st.state === 'pre' ? 'Tee time'
    : st.state === 'post' ? (m.notPlayed ? 'Not played' : st.leader ? `${st.leader} wins` : 'Final')
    : st.dormie ? 'Dormie' : st.thru ? `Thru ${st.thru}` : 'On the 1st';
  const subCls = st.dormie ? 'dormie' : st.state === 'in' ? 'live' : '';
  const strip = Array.from({ length: 18 }, (_, i) => {
    const x = m.holes[i];
    if (m.notPlayed || (x == null && st.state === 'post')) return <i key={i} className="x" />;
    if (x == null) return <i key={i} />;
    return x === '=' ? <i key={i} className="h" /> : <i key={i} className={`w t-${x === 'a' ? a.team : b.team}`} />;
  });
  const lost = (T: string) => st.state === 'post' && !!st.leader && st.leader !== T;
  return (
    <div className="match">
      <button className="mrow" type="button" aria-expanded={open} onClick={onToggle}>
        <SideCell side={a} right={false} lost={lost(a.team)} />
        <div className={`st${st.leader ? ` t-${st.leader}` : ''}`}>
          <span className={`chip-st ${chip}`}>{text}</span>
          <small className={subCls}>{sub}</small>
        </div>
        <SideCell side={b} right lost={lost(b.team)} />
      </button>
      <div className="strip" aria-label="Who won each hole">{strip}</div>
      {open && <MatchDetail m={m} tournament={tournament} session={session} format={format} />}
    </div>
  );
};

export const CupMatches: React.FC<{ tournament: Tournament; cup: Cup; session: number; onSession: (i: number) => void; pill: React.ReactNode }> =
  ({ tournament, cup, session, onSession, pill }) => {
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const [A, B] = cup.teams;
  const s = cup.sessions[session];
  if (!s) return null;
  const r = cupScore(cup, session);
  const score = `${A.abbr} ${fmtPts(r.done[A.abbr])} – ${fmtPts(r.done[B.abbr])} ${B.abbr}`;
  const first = s.matches.map(m => m.teeTime).filter((x): x is string => !!x).sort()[0] || s.start;
  const toggle = (id: string) => setOpen(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  return (
    <section className="panel">
      <div className="panel-h">
        <h2>{s.name}</h2>
        <div className="panel-h-r">
          <span className="num sess-score">{r.live ? `${score} · ${r.live} on the course` : r.pre === s.matches.length ? (first ? `First tee ${formatWeekday(first)} ${formatTimeZone(first)}` : '') : score}</span>
          {pill}
        </div>
      </div>
      <nav className="tabs" aria-label="Sessions">
        {cup.sessions.map((x, i) => {
          const q = cupScore(cup, i);
          const started = q.pre < x.matches.length;
          const t0 = x.matches.map(m => m.teeTime).filter((y): y is string => !!y).sort()[0] || x.start;
          return (
            <button type="button" key={i} aria-pressed={i === session} onClick={() => onSession(i)}>
              <span className="d">{sessionShort(x.name)}</span>
              <span className="f">{formatName(x.format)}</span>
              <span className={`s${started ? '' : ' pre'}`}>{q.live > 0 && <i className="lv" />}
                {started ? `${A.abbr} ${fmtPts(q.done[A.abbr])} – ${fmtPts(q.done[B.abbr])} ${B.abbr}` : t0 ? formatTime(t0) : ''}</span>
            </button>
          );
        })}
      </nav>
      <div className="mhead"><span>{A.name}</span><span>Match</span><span>{B.name}</span></div>
      {s.matches.length === 0 && <p className="panel-note" style={{ paddingTop: 12 }}>Pairings for this session aren’t out yet.</p>}
      {s.matches.map(m => (
        <MatchRow key={m.id} m={m} tournament={tournament} session={s.name} format={formatName(s.format)}
          open={open.has(m.id)} onToggle={() => toggle(m.id)} />
      ))}
      <p className="panel-note" style={{ paddingTop: 10 }}>Tap a match for its hole-by-hole card. The strip shows which team won each hole; gray holes were halved.</p>
    </section>
  );
};

export const LedgerPanel: React.FC<{ cup: Cup }> = ({ cup }) => {
  const [A, B] = cup.teams.map(t => t.abbr);
  const tot = cupScore(cup);
  return (
    <section className="panel" data-pane-id="feed">
      <div className="panel-h"><h3>Points by session</h3></div>
      <table className="ledger">
        <thead><tr><th>Session</th><th>{A}</th><th>{B}</th></tr></thead>
        <tbody>{cup.sessions.map((s, i) => {
          const r = cupScore(cup, i);
          const label = `${sessionShort(s.name)} ${formatName(s.format)}`;
          if (r.pre === s.matches.length) return <tr key={i}><td>{label}</td><td className="pend">–</td><td className="pend">–</td></tr>;
          const a = r.done[A], b = r.done[B], done = !r.live && !r.pre;
          return (
            <tr key={i}>
              <td>{label}{!done && <small className="live-sm"> live</small>}</td>
              <td className={done && a > b ? `w t-${A}` : ''}>{fmtPts(a)}</td>
              <td className={done && b > a ? `w t-${B}` : ''}>{fmtPts(b)}</td>
            </tr>
          );
        })}</tbody>
        <tfoot><tr><td>Total</td><td className={`w t-${A}`}>{fmtPts(tot.done[A])}</td><td className={`w t-${B}`}>{fmtPts(tot.done[B])}</td></tr></tfoot>
      </table>
    </section>
  );
};

export const GlossaryPanel: React.FC = () => (
  <section className="panel" data-pane-id="course">
    <div className="panel-h"><h3>How match play scores</h3></div>
    <dl className="gloss">
      <dt>2 UP</dt><dd>Ahead by two holes. A hole goes to the lower score; a tie halves it.</dd>
      <dt>AS</dt><dd>All square: level.</dd>
      <dt>Dormie</dt><dd>Ahead by as many holes as are left. The other side can only halve.</dd>
      <dt>3 &amp; 2</dt><dd>Won three up with two holes left to play.</dd>
      <dt>Points</dt><dd>A match won is one point; a halved match is half a point each.</dd>
      <dt>Foursomes</dt><dd>Two-player teams, one ball, alternate shots.</dd>
      <dt>Four-Balls</dt><dd>Two-player teams, each plays their own ball; the better score counts.</dd>
    </dl>
  </section>
);
