import React, { useEffect, useMemo, useState } from 'react';
import { BoxTable, Game, GameDetailData, GameStatus, Play, Side } from '../types';
import { headshot, inStretch, isLive, mlText, moneylineChances, ord, pitchKind, playState } from '../utils/baseball';
import { formatTimeZone, weekdayShort } from '../utils/date';
import { Dots, Field, LineScore, Logo, SprayChart, StrikeZone, WinProbChart } from './Charts';
import Stretch from './Stretch';

type Tab = 'game' | 'pbp' | 'box' | 'preview';

const Head: React.FC<{ id: string }> = ({ id }) => {
  const [ok, setOk] = useState(true);
  return id && ok ? <img src={headshot(id)} alt="" loading="lazy" onError={() => setOk(false)} /> : <span className="hx" />;
};

const Person: React.FC<{ id: string; label: string; name: string; note: React.ReactNode }> = ({ id, label, name, note }) => (
  <div className="person"><Head id={id} /><div><span className="lbl">{label}</span><b>{name || '—'}</b><small>{note}</small></div></div>
);

const GameDetail: React.FC<{ game: Game; detail?: GameDetailData; detailLoaded: boolean; onClose: () => void }> = ({ game: g, detail, detailLoaded, onClose }) => {
  const pre = g.status === GameStatus.SCHEDULED || g.status === GameStatus.DELAYED || g.status === GameStatus.POSTPONED || g.status === GameStatus.CANCELED;
  const tabs: [Tab, string][] = pre ? [['preview', 'Preview']] : [['game', isLive(g) ? 'Live' : 'Summary'], ['pbp', 'Play-by-play'], ['box', 'Box score'], ['preview', 'Preview']];
  const [tab, setTab] = useState<Tab>(tabs[0][0]);
  const shown: Tab = tabs.some(([k]) => k === tab) ? tab : tabs[0][0];
  const ps = useMemo(() => detail ? playState(detail.plays) : null, [detail]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [onClose]);

  const stretch = inStretch(g) || (isLive(g) && !!ps?.stretch);
  const pill = stretch ? <span className="pill stretch">7th-inning stretch</span>
    : isLive(g) ? <span className="pill live">{ps?.started ? ps.label : g.detail}</span>
    : g.status === GameStatus.FINAL ? <span className="pill">{g.detail || 'Final'}</span>
    : <span className="pill">{g.status === GameStatus.SCHEDULED ? formatTimeZone(g.startTime) : g.detail}</span>;
  const team = (s: Side, cls: string) => (
    <div className={`sh-team ${cls}`}>
      <Logo team={s.team} onDisc />
      <div><div className="tn">{s.team.short}</div><div className="tr">{s.record}</div></div>
      <div className="big">{pre ? '' : s.score ?? ''}</div>
    </div>
  );

  let body: React.ReactNode;
  if (shown === 'preview') body = <Preview g={g} detail={detail} />;
  else if (!detail) body = <p className="muted">{detailLoaded ? 'Couldn’t load this game from ESPN. It tries again on the next refresh.' : 'Loading the game…'}</p>;
  else if (shown === 'pbp') body = <PlayByPlay g={g} detail={detail} />;
  else if (shown === 'box') body = <BoxScore g={g} detail={detail} />;
  else body = <GameTab g={g} detail={detail} ps={ps!} stretch={stretch} />;

  return (
    <div className="sheet" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet-in" role="dialog" aria-modal="true" aria-label={`${g.away.team.name} at ${g.home.team.name}`}>
        <div className="sh-head">
          <button type="button" className="sh-close" onClick={onClose}>Close</button>
          <div className="sh-score">{team(g.away, 'away')}<div className="sh-mid">{pill}<span className="sh-meta">{g.venue}</span></div>{team(g.home, 'home')}</div>
          {g.note && <div className="sh-meta" style={{ textAlign: 'center' }}>{g.note}</div>}
        </div>
        <div className="sh-tabs" role="tablist">
          {tabs.map(([k, l]) => <button type="button" role="tab" key={k} aria-selected={k === shown} onClick={() => setTab(k)}>{l}</button>)}
        </div>
        <div className="sh-body">{body}</div>
      </div>
    </div>
  );
};

const GameTab: React.FC<{ g: Game; detail: GameDetailData; ps: ReturnType<typeof playState>; stretch: boolean }> = ({ g, detail, ps, stretch }) => {
  const A = detail.athletes, live = isLive(g);
  const parts: React.ReactNode[] = [];
  if (stretch) parts.push(
    <div className="box" key="stretch"><h3>Seventh-inning stretch <small>{g.home.team.name} fans on their feet</small></h3><Stretch team={g.home.team} variant="full" /></div>,
  );
  if (live && ps.started && !ps.mid) {
    const bl = ps.line[ps.batterId] || { h: 0, ab: 0 };
    parts.push(
      <div className="box" key="atbat">
        <h3>At bat <small>{ps.label} · {ps.outs} out{ps.outs === 1 ? '' : 's'}</small></h3>
        <div className="atbat">
          <div className="field"><Field st={ps} athletes={A} /></div>
          <div className="who">
            <Person id={ps.batterId} label="Batting" name={A[ps.batterId]?.name} note={`${bl.h}-for-${bl.ab} today`} />
            <Person id={ps.pitcherId} label="Pitching" name={A[ps.pitcherId]?.name} note={`${ps.pitchCount[ps.pitcherId] || 0} pitches`} />
            <div className="countbig"><span>B</span><Dots n={ps.balls} max={3} kind="b" /><span>S</span><Dots n={ps.strikes} max={2} kind="s" /><span>O</span><Dots n={ps.outs} max={3} kind="o" /></div>
            {ps.lastResult && <div className="lastplay"><b>Last play</b>{ps.lastResult.text}</div>}
          </div>
        </div>
        <div className="zone-wrap">
          <StrikeZone pitches={ps.pitches} />
          <div>
            <ol className="pitches">
              {ps.pitches.length ? ps.pitches.map((p, i) => (
                <li key={p.id}><span className={`pn k-${pitchKind(p.kind)}`}>{i + 1}</span><span>{p.text.replace(/^Pitch \d+ : /, '')}</span><span className="muted">{p.pitchName}{p.mph ? ` · ${p.mph} mph` : ''}</span></li>
              )) : <li><span /><span className="muted">No pitches yet this at-bat</span><span /></li>}
            </ol>
            <div className="legend"><span><i className="k-ball" />Ball</span><span><i className="k-strike" />Strike / foul</span><span><i className="k-play" />In play</span></div>
            <p className="fine">Catcher’s view. The zone box is approximate.</p>
          </div>
        </div>
      </div>,
    );
  } else if (live && ps.mid && !stretch) {
    parts.push(<div className="box" key="between"><h3>{ps.label}</h3><p className="muted" style={{ margin: 0 }}>Between innings.{ps.lastResult ? ` ${ps.lastResult.text}` : ''}</p></div>);
  }
  if (g.status === GameStatus.FINAL) {
    const d = g.decisions;
    const dec = (label: string, x?: typeof d.win) => x && <Person key={label} id={x.id} label={label} name={x.name} note={`${x.stats.W != null ? `${x.stats.W}-${x.stats.L}` : ''}${x.stats.ERA ? `, ${x.stats.ERA} ERA` : ''}${label === 'Save' && x.stats.SV ? ` · ${x.stats.SV} SV` : ''}`} />;
    parts.push(
      <div className="box" key="dec">
        <h3>Decisions <small>{g.venue}{detail.attendance ? ` · ${detail.attendance.toLocaleString('en-US')} fans` : ''}</small></h3>
        <div className="prob">{dec('Win', d.win)}{dec('Loss', d.loss)}{dec('Save', d.save)}</div>
      </div>,
    );
  }
  parts.push(<LineScore key="ls" game={g} current={live && !ps.mid ? { inning: ps.inning, half: ps.half } : null} />);
  parts.push(<div className="two" key="charts"><WinProbChart game={g} detail={detail} /><SprayChart game={g} detail={detail} /></div>);
  const scoring = detail.plays.filter(p => p.kind === 'play-result' && p.scoring);
  if (scoring.length) parts.push(
    <div className="box" key="scoring"><h3>Scoring plays</h3><div className="half"><ul>
      {[...scoring].reverse().map(p => <li key={p.id} className="scored"><span><b>{p.half === 'T' ? '▲' : '▼'}{p.inning}</b> {p.text}</span><span className="sc">{g.away.team.abbreviation} {p.away} – {p.home} {g.home.team.abbreviation}</span></li>)}
    </ul></div></div>,
  );
  return <>{parts}</>;
};

const PlayByPlay: React.FC<{ g: Game; detail: GameDetailData }> = ({ g, detail }) => {
  const [scoringOnly, setScoringOnly] = useState(false);
  const halves: { key: string; half: string; inning: number; items: Play[] }[] = [];
  for (const p of detail.plays) {
    if (p.kind === 'start-inning') { halves.push({ key: p.id, half: p.half, inning: p.inning, items: [] }); continue; }
    const cur = halves[halves.length - 1];
    if (!cur || p.kind !== 'play-result' || !p.text.trim() || (scoringOnly && !p.scoring)) continue;
    cur.items.push(p);
  }
  const list = halves.filter(h => h.items.length).reverse();
  return (
    <div className="box">
      <div className="pbp-tools">
        <div className="seg" role="group" aria-label="Plays">
          <button type="button" aria-pressed={!scoringOnly} onClick={() => setScoringOnly(false)}>All plays</button>
          <button type="button" aria-pressed={scoringOnly} onClick={() => setScoringOnly(true)}>Scoring</button>
        </div>
        <span className="muted fine">Newest first</span>
      </div>
      {list.length ? list.map(h => {
        const runs = h.items.reduce((s, p) => s + p.runs, 0);
        return (
          <div className="half" key={h.key}>
            <h4>{h.half === 'T' ? 'Top' : 'Bottom'} {ord(h.inning)} · {(h.half === 'T' ? g.away : g.home).team.abbreviation} batting<small>{runs ? `${runs} run${runs > 1 ? 's' : ''}` : ''}</small></h4>
            <ul>{[...h.items].reverse().map(p => <li key={p.id} className={p.scoring ? 'scored' : ''}><span>{p.text}</span><span className="sc">{p.away}-{p.home}</span></li>)}</ul>
          </div>
        );
      }) : <p className="muted">No plays yet.</p>}
    </div>
  );
};

const BoxScore: React.FC<{ g: Game; detail: GameDetailData }> = ({ g, detail }) => {
  const A = detail.athletes;
  const table = (blk: BoxTable | null, keep: string[], kind: 'b' | 'p') => {
    if (!blk) return null;
    const ix = keep.map(k => blk.labels.indexOf(k));
    return (
      <div className="bx"><table className="bxt">
        <thead><tr><th>{kind === 'b' ? 'Batters' : 'Pitchers'}</th>{keep.map(k => <th key={k}>{k}</th>)}</tr></thead>
        <tbody>
          {blk.rows.map(r => (
            <tr key={r.id} className={kind === 'b' && r.sub ? 'sub' : ''}>
              <td className="pl">{A[r.id]?.short || A[r.id]?.name}<small>{A[r.id]?.pos}</small></td>
              {ix.map((i, j) => <td key={j}>{i < 0 ? '' : r.stats[i] ?? ''}</td>)}
            </tr>
          ))}
          {blk.totals && <tr className="tot"><td>Team</td>{ix.map((i, j) => <td key={j}>{i < 0 ? '' : blk.totals![i] ?? ''}</td>)}</tr>}
        </tbody>
      </table></div>
    );
  };
  return (
    <>
      {[g.away, g.home].map(s => {
        const bt = detail.box.find(b => b.teamId === s.team.id);
        return (
          <div className="box" key={s.team.id}>
            <h3><span className="bx-team"><Logo team={s.team} />{s.team.name}</span></h3>
            {bt ? <>{table(bt.batting, ['AB', 'R', 'H', 'RBI', 'BB', 'K', 'AVG'], 'b')}<div style={{ height: 10 }} />{table(bt.pitching, ['IP', 'H', 'R', 'ER', 'BB', 'K', 'PC-ST', 'ERA'], 'p')}</> : <p className="muted">No box score yet.</p>}
          </div>
        );
      })}
    </>
  );
};

const Preview: React.FC<{ g: Game; detail?: GameDetailData }> = ({ g, detail }) => {
  const prob = (s: Side) => (
    <Person id={s.probable?.id || ''} label={`${s.team.abbreviation} starter`} name={s.probable?.name || 'TBD'} note={s.probable ? `${s.probable.record || '–'} · ${s.probable.era || '–'} ERA` : ''} />
  );
  const o = detail?.odds;
  let odds: React.ReactNode = null;
  if (o && o.awayML != null && o.homeML != null) {
    const [pa, ph] = moneylineChances(o.awayML, o.homeML);
    odds = (
      <div className="box">
        <h3>Odds <small>{o.provider}</small></h3>
        <div className="oddsbar">
          <div style={{ width: `${pa * 100}%`, background: `#${g.away.team.color}` }}>{g.away.team.abbreviation} {Math.round(pa * 100)}%</div>
          <div style={{ width: `${ph * 100}%`, background: `#${g.home.team.color}` }}>{g.home.team.abbreviation} {Math.round(ph * 100)}%</div>
        </div>
        <dl className="kv">
          <dt>Moneyline</dt><dd>{g.away.team.abbreviation} {mlText(o.awayML)} · {g.home.team.abbreviation} {mlText(o.homeML)}</dd>
          {o.details && <><dt>Line</dt><dd>{o.details}</dd></>}
          {o.overUnder != null && <><dt>Over/under</dt><dd>{o.overUnder} runs</dd></>}
        </dl>
        <p className="fine">Win chances from the moneyline, with the bookmaker’s margin taken out.</p>
      </div>
    );
  }
  const start = new Date(g.startTime);
  return (
    <>
      <div className="box"><h3>Probable pitchers</h3><div className="prob">{prob(g.away)}{prob(g.home)}</div></div>
      {odds}
      <div className="box">
        <h3>Game info</h3>
        <dl className="kv">
          <dt>First pitch</dt><dd>{weekdayShort(start)} {formatTimeZone(g.startTime)}</dd>
          <dt>Ballpark</dt><dd>{g.venue}{g.city ? `, ${g.city}` : ''}</dd>
          {g.tv.length > 0 && <><dt>TV</dt><dd>{g.tv.join(', ')}</dd></>}
          <dt>Records</dt><dd>{g.away.team.abbreviation} {g.away.record} · {g.home.team.abbreviation} {g.home.record}</dd>
        </dl>
      </div>
    </>
  );
};

export default GameDetail;
