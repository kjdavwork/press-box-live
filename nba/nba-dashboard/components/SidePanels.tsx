import React from 'react';
import { Conference, Game, ScheduleEntry, Standings } from '../types';
import { formatDisplayDate, formatTipTime, weekdayShort } from '../utils/date';
import StatusPill from './StatusPill';
import TeamLogo from './TeamLogo';
import { FavMini } from './FavBar';
import { favOptions } from './TeamView';

export const StandingsPanel: React.FC<{
  standings: Standings | null | undefined;
  conference: Conference;
  onConference: (c: Conference) => void;
  favIds: string[];
}> = ({ standings, conference, onConference, favIds }) => (
  <div className="panel">
    <div className="panel-h">
      <h3>Standings</h3>
      <div className="seg" role="group" aria-label="Conference">
        {(['East', 'West'] as Conference[]).map(c => (
          <button key={c} aria-pressed={conference === c} onClick={() => onConference(c)}>{c}</button>
        ))}
      </div>
    </div>
    {standings === undefined ? <p className="panel-note">Loading…</p>
      : standings === null ? <p className="panel-note">Couldn't load standings from ESPN.</p>
      : (
        <div className="ls-wrap">
          <table className="stand">
            <thead><tr><th>#</th><th>Team</th><th>W-L</th><th>GB</th><th>STRK</th></tr></thead>
            <tbody>
              {standings[conference].map(r => {
                const t = standings.teams[r.teamId];
                return (
                  <React.Fragment key={r.teamId}>
                    {r.seed === 7 && <tr className="cut"><td colSpan={5}>Play-In Tournament · 7–10</td></tr>}
                    {r.seed === 11 && <tr className="cut"><td colSpan={5}>Outside the play-in</td></tr>}
                    <tr className={favIds.includes(r.teamId) ? 'me' : ''}>
                      <td>{r.seed}</td>
                      <td><span className="tm">{t && <TeamLogo abbreviation={t.abbreviation} logo={t.logo} size="xs" />}{t?.abbreviation}</span></td>
                      <td>{r.wins}-{r.losses}</td>
                      <td>{r.gamesBehind}</td>
                      <td className={r.streak.startsWith('W') ? 'w' : 'l'}>{r.streak}</td>
                    </tr>
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    <p className="panel-note">Seeds 1–6 make the playoffs; 7–10 go to the Play-In. ESPN's standings feed.</p>
  </div>
);

/** Side-rail summary of the favorite team: today's game, or the next one. */
export const MyTeamMini: React.FC<{
  standings: Standings | null | undefined;
  favId: string;
  favIds: string[];
  onView: (id: string) => void;
  todayGame: Game | undefined;
  nextGame: ScheduleEntry | undefined;
  onOpen: () => void;
}> = ({ standings, favId, favIds, onView, todayGame, nextGame, onOpen }) => {
  const t = standings?.teams[favId];
  let body: React.ReactNode = null;
  if (todayGame) {
    const home = todayGame.home.id === favId;
    const me = home ? todayGame.home : todayGame.away, op = home ? todayGame.away : todayGame.home;
    body = (
      <>
        <div className="row"><TeamLogo abbreviation={op.abbreviation} logo={op.logo} size="sm" /><span>{home ? 'vs' : '@'} <b>{op.shortName}</b></span><StatusPill game={todayGame} /></div>
        {todayGame.status !== 'SCHEDULED' && <div className="muted">{me.abbreviation} {me.score} – {op.score} {op.abbreviation}</div>}
      </>
    );
  } else if (nextGame) {
    const op = standings?.teams[nextGame.opponentId];
    const d = new Date(nextGame.date);
    body = (
      <>
        <div className="row">{op && <TeamLogo abbreviation={op.abbreviation} logo={op.logo} size="sm" />}<span>Next: {nextGame.homeAway === 'home' ? 'vs' : '@'} <b>{op?.nickname ?? ''}</b></span></div>
        <div className="muted">{weekdayShort(d)} {formatDisplayDate(d)} · {formatTipTime(nextGame.date)}</div>
      </>
    );
  }
  return (
    <div className="panel">
      <div className="panel-h"><h3>{favIds.length > 1 ? 'My Teams' : 'My Team'}</h3><FavMini options={favOptions(standings)} favIds={favIds} viewId={favId} onView={onView} /></div>
      <div className="mini">
        <div className="row">{t && <TeamLogo abbreviation={t.abbreviation} logo={t.logo} size="sm" />}<b>{t?.displayName ?? ''}</b></div>
        {body}
        <button className="linkbtn" onClick={onOpen}>Open My Team ▶</button>
      </div>
    </div>
  );
};
