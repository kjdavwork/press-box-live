import React from 'react';
import { Celebration, Notice, Player, PlayerState, Tournament } from '../types';
import { CutLine, fmtToPar, isOut, toParClass } from '../utils/golf';
import { formatTime } from '../utils/date';
import { CountTo } from './Celebrations';

const COLS = 12;

interface Props {
  tournament: Tournament;
  cut: CutLine | null;
  favorites: Set<string>;
  /** My Players holds 5 (V8): when full, the empty stars are off until one is removed. */
  full: boolean;
  favoritesAreExamples: boolean;
  chips: Map<string, Notice>;
  /** Celebrations from the last few seconds, by player: the row flashes and its score counts down. */
  flashes: Map<string, Celebration>;
  find: string;
  onToggleFavorite: (id: string) => void;
  onOpen: (id: string) => void;
}

const Flag: React.FC<{ p: Player }> = ({ p }) =>
  p.flag ? <img className="flag" src={p.flag} alt={p.country} title={p.country} loading="lazy" /> : <span className="flag-x" />;

const ThruCell: React.FC<{ p: Player; t: Tournament }> = ({ p, t }) => {
  const star = p.startHole === 10 ? '*' : '';
  if (isOut(p)) return <td className="c-thru">—</td>;
  if (t.state === 'post') return <td className="c-thru">F</td>;
  if (p.playoff && t.state === 'in') return <td className="c-thru on">PO</td>;
  if (p.state === PlayerState.NOT_STARTED) return <td className="c-thru" title="Tee time">{p.teeTime ? formatTime(p.teeTime) + star : '—'}</td>;
  if (p.state === PlayerState.FINISHED || p.thru >= 18) return <td className="c-thru">F{star}</td>;
  return <td className="c-thru on">{p.thru}{star}</td>;
};

const Row: React.FC<{ p: Player; t: Tournament; mine: boolean; fav: boolean; full: boolean; chip?: Notice; flash?: Celebration; onToggle: () => void; onOpen: () => void }> =
  ({ p, t, mine, fav, full, chip, flash, onToggle, onOpen }) => {
    const round = (n: number) => p.rounds.find(r => r.n === n)?.strokes ?? '';
    const playoffChip = p.playoff && t.state === 'in';
    // An ace or albatross keeps the row gold while its chip shows (20 minutes).
    const gold = chip?.kind === 'ace' || chip?.chip === 'Albatross';
    const fl = flash ? (flash.kind === 'birdie' ? ' fl-birdie' : ' fl-eagle') : '';
    return (
      <tr id={mine ? undefined : `row-${p.id}`} className={`${mine ? 'mine' : ''}${isOut(p) ? ' out' : ''}${gold ? ' fl-ace' : ''}${fl}`}>
        <td className="c-pos">{p.position}</td>
        <td className="c-mv">{p.movement ? <span className={p.movement > 0 ? 'mv-up' : 'mv-dn'}>{p.movement > 0 ? '▲' : '▼'}{Math.abs(p.movement)}</span> : null}</td>
        <td className="c-star">
          <button type="button" className="star" aria-pressed={fav} onClick={onToggle} disabled={!fav && full}
            title={!fav && full ? 'My Players is full (5). Remove one to add another.' : undefined}
            aria-label={`${fav ? 'Remove from' : 'Add to'} My Players: ${p.name}`}>{fav ? '★' : '☆'}</button>
        </td>
        <td className="c-name">
          <button type="button" className="pname" onClick={onOpen}>
            <Flag p={p} />
            <span className="n">{p.name}{p.amateur && <span className="am"> (a)</span>}</span>
            {playoffChip ? <span className="chip po">Playoff</span> : chip?.chip ? <span className={`chip ${chip.kind}`}>{chip.chip}</span> : null}
          </button>
        </td>
        <td className={`c-par ${toParClass(p.toPar)}`}>{flash && flash.from != null && flash.to != null && flash.to === p.toPar
          ? <CountTo key={flash.id} from={flash.from} to={flash.to} /> : fmtToPar(p.toPar)}</td>
        <ThruCell p={p} t={t} />
        <td className={`c-today ${toParClass(p.today)}`}>{p.today == null ? '' : fmtToPar(p.today)}</td>
        <td className="c-r">{round(1)}</td><td className="c-r">{round(2)}</td><td className="c-r">{round(3)}</td><td className="c-r">{round(4)}</td>
        <td className="c-tot">{p.strokes ?? ''}</td>
      </tr>
    );
  };

const Leaderboard: React.FC<Props> = ({ tournament: t, cut, favorites, full, favoritesAreExamples, chips, flashes, find, onToggleFavorite, onOpen }) => {
  const q = find.trim().toLowerCase();
  const match = (p: Player) => !q || p.name.toLowerCase().includes(q);
  const active = t.players.filter(p => !isOut(p));
  const out = t.players.filter(isOut);
  const mine = [...active, ...out].filter(p => favorites.has(p.id));
  const row = (p: Player, isMine: boolean) => (
    <Row key={(isMine ? 'm' : 'f') + p.id} p={p} t={t} mine={isMine} fav={favorites.has(p.id)} full={full} chip={chips.get(p.id)} flash={flashes.get(p.id)}
      onToggle={() => onToggleFavorite(p.id)} onOpen={() => onOpen(p.id)} />
  );

  const body: React.ReactNode[] = [];
  if (!q) {
    body.push(<tr key="h-mine" className="subhead"><td colSpan={COLS}>My Players{favoritesAreExamples && mine.length ? ' · examples, tap ★ to change' : ''}</td></tr>);
    if (mine.length) mine.forEach(p => body.push(row(p, true)));
    else body.push(<tr key="mine-empty"><td colSpan={COLS} className="empty-mine">Tap ☆ next to a player to follow them here.</td></tr>);
    body.push(<tr key="h-field" className="subhead"><td colSpan={COLS}>Full field · {t.players.length} players</td></tr>);
  }
  let lineDrawn = false;
  active.forEach(p => {
    if (cut && !lineDrawn && p.toPar != null && p.toPar > cut.line) {
      lineDrawn = true;
      if (!q) body.push(<tr key="proj" className="cutline"><td colSpan={COLS}>Projected cut <b>{fmtToPar(cut.line)}</b> · {cut.inside} players inside · top 65 and ties</td></tr>);
    }
    if (match(p)) body.push(row(p, false));
  });
  if (out.length) {
    if (!q) {
      const label = t.cutScore != null
        ? <>Cut <b>{fmtToPar(t.cutScore)}</b>{t.cutCount ? ` · ${t.cutCount} players made it to the weekend` : ''}</>
        : <>Withdrawn or disqualified</>;
      body.push(<tr key="cut" className="cutline"><td colSpan={COLS}>{label}</td></tr>);
    }
    out.filter(match).forEach(p => body.push(row(p, false)));
  }
  if (q && !t.players.some(match)) body.push(<tr key="none"><td colSpan={COLS} className="empty-mine">No player named “{find}” in this field.</td></tr>);

  return (
    <div className="tblwrap">
      <table className="lb">
        <thead><tr>
          <th className="c-pos">Pos</th><th className="c-mv" title="Places gained or lost this round">+/−</th>
          <th className="c-star" aria-label="My Players">★</th><th className="c-name">Player</th>
          <th className="c-par">To par</th><th className="c-thru">Thru</th><th className="c-today">Today</th>
          <th className="c-r">R1</th><th className="c-r">R2</th><th className="c-r">R3</th><th className="c-r">R4</th><th className="c-tot">Tot</th>
        </tr></thead>
        <tbody>{body}</tbody>
      </table>
    </div>
  );
};

export default Leaderboard;
