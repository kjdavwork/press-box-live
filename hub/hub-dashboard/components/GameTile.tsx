import React from 'react';
import { GolfEvent, Tile } from '../types';
import { SPORT, gameLink } from '../utils/links';

const TIME = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });

const Logo: React.FC<{ src: string }> = ({ src }) => src ? <img src={src} alt="" loading="lazy" /> : <span className="lx" />;

/** One game. Soccer lists the home side first (Pitch Live's convention); the rest away first. */
export const GameTile: React.FC<{ t: Tile; showSport?: boolean }> = ({ t, showSport }) => {
  const live = t.state === 'in', post = t.state === 'post';
  const status = live ? <span className="st lv">{t.status}</span>
    : post ? <span className="st fin">{t.status || 'Final'}</span>
    : <span className="st">{t.scheduled ? TIME.format(new Date(t.start)) : t.status}</span>;
  const tag = showSport ? SPORT[t.sport].sport : t.league || t.note;
  const lose = (me: number | null, them: number | null) => post && me != null && them != null && me < them;
  const row = (s: Tile['away'], other: Tile['away']) => (
    <div className={`tm${lose(s.score, other.score) ? ' lose' : ''}`}>
      <Logo src={s.logo} />
      <span className="nm">{s.rank && <small>{s.rank}</small>}{t.sport === 'soccer' ? s.name : s.abbr}</span>
      <span className="sc">{t.state === 'pre' ? '' : s.score ?? ''}</span>
    </div>
  );
  return (
    <a className={`tile s-${t.sport}${live ? ' is-live' : ''}`} href={gameLink(t)} aria-label={`${t.away.name} at ${t.home.name}, ${t.status}`}>
      <div className="t-top"><span className="tag">{tag}</span>{status}</div>
      {t.sport === 'soccer' ? <>{row(t.home, t.away)}{row(t.away, t.home)}</> : <>{row(t.away, t.home)}{row(t.home, t.away)}</>}
      {showSport && t.note && <span className="note">{t.note}</span>}
    </a>
  );
};

/** This week's PGA Tour event: top five, and My Players further down if they aren't in it. */
export const GolfTile: React.FC<{ g: GolfEvent; mine: string[] }> = ({ g, mine }) => {
  const extra = g.all.filter(r => mine.includes(r.id) && !g.rows.some(x => x.id === r.id)).slice(0, 3);
  const head = g.state === 'in' ? `${g.detail}${g.onCourse ? ` · ${g.onCourse} on the course` : ''}` : g.detail;
  const row = (r: typeof g.rows[0]) => (
    <div key={r.id} className={mine.includes(r.id) ? 'me' : undefined}>
      <span>{r.pos}</span><span>{mine.includes(r.id) ? '★ ' : ''}{r.name}</span>
      <span className={r.toPar.startsWith('-') ? 'u' : ''}>{r.toPar.replace('-', '−')}</span><span>{r.thru}</span>
    </div>
  );
  return (
    <a className={`tile golf s-golf${g.state === 'in' ? ' is-live' : ''}`} href={SPORT.golf.path}>
      <div className="t-top"><span className="tag">{g.name}</span><span className={`st ${g.state === 'in' ? 'lv' : g.state === 'post' ? 'fin' : ''}`}>{head}</span></div>
      <div className="lb">{g.rows.map(row)}{extra.length > 0 && <div className="gap" />}{extra.map(row)}</div>
    </a>
  );
};
