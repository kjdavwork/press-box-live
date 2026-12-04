import React from 'react';
import { ScheduleEntry, Standings } from '../types';
import { formatShortDate, formatTimeOnly, weekdayShort } from '../utils/date';
import { teamColors, textOn } from '../utils/teamPalette';
import TeamLogo from './TeamLogo';
import { FavBar, FavOption } from './FavBar';

interface Props {
  standings: Standings | null | undefined;
  /** The team shown (one of favIds; the main team unless another was tapped). */
  favId: string | null;
  favIds: string[];
  onView: (id: string) => void;
  onSetFavs: (ids: string[]) => void;
  /** undefined while loading, null if the fetch failed. */
  schedule: ScheduleEntry[] | null | undefined;
  /** The favorite's game on today's board, rendered by App as a normal card. */
  todayCard: React.ReactNode;
}

const ordinal = (n: number): string => {
  const v = n % 100;
  return n + (v >= 11 && v <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
};

/** The picker's teams, by conference, A–Z. */
export const favOptions = (standings: Standings | null | undefined): FavOption[] =>
  (standings ? Object.values(standings.teams) : [])
    .sort((a, b) => a.conference.localeCompare(b.conference) || a.displayName.localeCompare(b.displayName))
    .map(t => ({ id: t.id, name: t.displayName, abbr: t.abbreviation, group: `${t.conference}ern Conference`, logo: <TeamLogo abbreviation={t.abbreviation} logo={t.logo} size="sm" /> }));

const TeamView: React.FC<Props> = ({ standings, favId, favIds, onView, onSetFavs, schedule, todayCard }) => {
  const picker = <FavBar options={favOptions(standings)} favIds={favIds} viewId={favId} onView={onView} onSetFavs={onSetFavs} />;
  if (standings === null) return <>{picker}<div className="empty"><h4>Couldn't load the teams</h4><p>ESPN's standings feed didn't answer. Reload to try again.</p></div></>;
  if (!favId || !standings) return <>{picker}{standings && <div className="empty"><h4>Pick your teams</h4><p>Choose up to 5 teams above to see each one's record, recent results and what's next. Their games also show first on the scoreboard. The first is your main team.</p></div>}</>;

  const t = standings.teams[favId];
  const row = [...standings.East, ...standings.West].find(r => r.teamId === favId);
  const [pc, sc] = teamColors(t?.abbreviation ?? '');
  const past = (schedule ?? []).filter(e => e.state === 'post').slice(-10).reverse();
  const next = (schedule ?? []).filter(e => e.state === 'pre').slice(0, 6);
  const opp = (id: string) => standings.teams[id];
  const when = (e: ScheduleEntry) => { const d = new Date(e.date); return `${weekdayShort(d)} ${formatShortDate(d)}`; };

  return (
    <>
      {picker}
      {t && (
        <div className="band" style={{ '--tp': pc, '--ts': sc, '--tt': textOn(pc) } as React.CSSProperties}>
          <TeamLogo abbreviation={t.abbreviation} logo={t.logo} size="xl" />
          <div>
            <h2>{t.displayName}</h2>
            {row && (
              <div className="facts">
                <span><b>{row.wins}-{row.losses}</b></span>
                <span><b>{row.seed < 99 ? ordinal(row.seed) : '–'}</b> in the {t.conference}</span>
                <span>Streak <b>{row.streak}</b></span>
                <span>Last 10 <b>{row.lastTen}</b></span>
                <span>Home <b>{row.home}</b></span>
                <span>Road <b>{row.road}</b></span>
              </div>
            )}
          </div>
        </div>
      )}
      {todayCard && <div className="group"><h3 className="group-h">Today</h3><div className="grid">{todayCard}</div></div>}
      <div className="two">
        <div className="panel">
          <div className="panel-h"><h3>Last 10</h3></div>
          {schedule === undefined ? <p className="panel-note">Loading…</p> : schedule === null ? <p className="panel-note">Couldn't load the schedule.</p> : (
            <ul className="sched">
              {past.length ? past.map(e => {
                const o = opp(e.opponentId);
                const won = e.won ?? Number(e.myScore) > Number(e.theirScore);
                return (
                  <li key={e.id}>
                    <span className="d">{when(e)}</span>
                    {o ? <TeamLogo abbreviation={o.abbreviation} logo={o.logo} size="xs" /> : <span />}
                    <span className="o">{e.homeAway === 'home' ? 'vs' : '@'} {o?.nickname ?? ''}</span>
                    <span className={`r ${won ? 'w' : 'l'}`}>{won ? 'W' : 'L'} {e.myScore}–{e.theirScore}</span>
                  </li>
                );
              }) : <li><span className="o">No games yet.</span></li>}
            </ul>
          )}
        </div>
        <div className="panel">
          <div className="panel-h"><h3>Coming up</h3></div>
          {schedule === undefined ? <p className="panel-note">Loading…</p> : schedule === null ? <p className="panel-note">Couldn't load the schedule.</p> : (
            <ul className="sched">
              {next.length ? next.map(e => {
                const o = opp(e.opponentId);
                return (
                  <li key={e.id}>
                    <span className="d">{when(e)}</span>
                    {o ? <TeamLogo abbreviation={o.abbreviation} logo={o.logo} size="xs" /> : <span />}
                    <span className="o">{e.homeAway === 'home' ? 'vs' : '@'} {o?.nickname ?? ''}{e.tv && <small>{e.tv}</small>}</span>
                    <span className="r">{formatTimeOnly(e.date)}</span>
                  </li>
                );
              }) : <li><span className="o">Season over.</span></li>}
            </ul>
          )}
        </div>
      </div>
    </>
  );
};

export default TeamView;
