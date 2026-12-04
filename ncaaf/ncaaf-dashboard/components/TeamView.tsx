import React from 'react';
import { FbsTeam, Rankings, TeamSchedule } from '../types';
import { FavBar, FavMini, FavOption } from './FavBar';
import { formatDisplayDate } from '../utils/date';

// My Team (V6, 2026-11-11), Hardwood Live's and Diamond Live's pattern in
// NCAAF Live's style: pick an FBS team, its game pinned on the board, a panel
// in the side rail and this page. V8: up to 5 teams (FavBar), the first the main team.

const TIME = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
const shortDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-US', { weekday: 'short' })} ${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
};
const rankOf = (list: { rank: number; teamId: string }[] | undefined, id: string) => list?.find(r => r.teamId === id)?.rank ?? null;

/** The picker's teams, by conference, A–Z. */
export const favOptions = (teams: FbsTeam[]): FavOption[] =>
  [...teams].sort((a, b) => a.conference.localeCompare(b.conference) || a.short.localeCompare(b.short))
    .map(t => ({ id: t.id, name: t.short, abbr: t.short, group: t.conference, logo: t.logo ? <img src={t.logo} alt="" /> : undefined }));

interface FavProps { favIds: string[]; onView: (id: string) => void; onSetFavs: (ids: string[]) => void }

/** The side-rail panel: record, ranking, standing, the next game. */
export const MyTeamMini: React.FC<{ teams: FbsTeam[] | null | undefined; favId: string; favIds: string[]; onView: (id: string) => void; schedule: TeamSchedule | null | undefined; rankings: Rankings | null | undefined; onOpen: () => void }> =
  ({ teams, favId, favIds, onView, schedule, rankings, onOpen }) => {
  const t = teams?.find(x => x.id === favId);
  if (!t) return null;
  const rank = rankOf(rankings?.cfp?.length ? rankings.cfp : rankings?.ap, favId);
  const next = schedule?.events.find(e => e.state !== 'post');
  return (
    <div className="panel">
      <div className="panel-h"><h3>{favIds.length > 1 ? 'My Teams' : 'My Team'}</h3><button className="linkbtn" onClick={onOpen}>Open ▶</button></div>
      <div className="mysum">
        <FavMini options={favOptions(teams || [])} favIds={favIds} viewId={favId} onView={onView} />
        <div className="mysum-team">{t.logo && <img src={t.logo} alt="" />}<b>{rank ? <small>#{rank} </small> : null}{t.short}</b><b className="num">{schedule?.record || t.overall}</b></div>
        <div className="line"><span className="muted">{t.conference}</span><span>{schedule?.standing?.replace(/ in .*$/, '') || t.confRecord}</span></div>
        {next && <div className="line"><span className="muted">{next.state === 'in' ? 'Playing now' : 'Next'}</span><span>{next.home ? 'vs' : '@'} {next.opponent.rank ? `#${next.opponent.rank} ` : ''}{next.opponent.short}, {shortDate(next.date)}</span></div>}
      </div>
    </div>
  );
};

const TeamView: React.FC<FavProps & { teams: FbsTeam[] | null | undefined; favId: string | null; schedule: TeamSchedule | null | undefined; rankings: Rankings | null | undefined; weekCard: React.ReactNode }> =
  ({ teams, favId, favIds, onView, onSetFavs, schedule, rankings, weekCard }) => {
  if (teams === undefined) return <p className="muted" style={{ padding: '24px 0' }}>Loading teams…</p>;
  if (teams === null) return <div className="empty"><h4>Couldn’t load the teams from ESPN</h4><p>It tries again in a few minutes.</p></div>;
  const t = favId ? teams.find(x => x.id === favId) : undefined;
  const bar = <FavBar options={favOptions(teams)} favIds={favIds} viewId={favId} onView={onView} onSetFavs={onSetFavs} />;
  if (!t) {
    return (
      <div className="empty empty-pick">
        <h4>Pick your teams</h4>
        <p>Up to 5. Their games are pinned to the top of the scoreboard, and this page follows each one’s season. The first is your main team.</p>
        {bar}
      </div>
    );
  }
  const ap = rankOf(rankings?.ap, t.id), cfp = rankOf(rankings?.cfp, t.id);
  const played = (schedule?.events || []).filter(e => e.state === 'post' && e.pointsFor != null).reverse();
  const upcoming = (schedule?.events || []).filter(e => e.state !== 'post');
  const color = schedule?.color || '#334155';
  const tiles: [string, string][] = [
    ['Record', schedule?.record || t.overall || '–'], ['Conference', t.confRecord || '–'],
    ['Standing', schedule?.standing || '–'], ['AP', ap ? `#${ap}` : '–'], ['CFP', cfp ? `#${cfp}` : '–'], ['Streak', t.streak || '–'],
  ];
  const opp = (e: TeamSchedule['events'][0]) => <>{e.opponent.logo && <img src={e.opponent.logo} alt="" />}<span>{e.home ? 'vs' : '@'} {e.opponent.rank ? <small>#{e.opponent.rank} </small> : null}{e.opponent.short}</span></>;
  return (
    <>
      {bar}
      <div className="teamband" style={{ background: `linear-gradient(120deg, ${color} 0%, color-mix(in srgb, ${color} 60%, #000) 100%)` }}>
        <div className="tb-top">
          {t.logo && <img src={t.logo} alt="" />}
          <div><h2>{t.name}</h2><div className="sub2">{t.conference}{schedule?.standing ? ` · ${schedule.standing}` : ''}</div></div>
        </div>
        <div className="tiles">{tiles.map(([k, v]) => <div className="tile" key={k}><span>{k}</span><b>{v}</b></div>)}</div>
      </div>
      <div className="mt-grid">
        <section className="panel">
          <div className="panel-h"><h3>This week</h3></div>
          <div className="mt-today">{weekCard || (upcoming[0]
            ? <p className="muted">{upcoming[0].home ? 'vs' : '@'} {upcoming[0].opponent.short} · {upcoming[0].week}, {shortDate(upcoming[0].date)}, {TIME.format(new Date(upcoming[0].date))}</p>
            : <p className="muted">No games left this season.</p>)}</div>
        </section>
        <section className="panel">
          <div className="panel-h"><h3>Results</h3></div>
          {schedule === undefined ? <p className="panel-note">Loading…</p> : !played.length ? <p className="panel-note">No games played yet.</p> : (
            <ul className="reslist">{played.map(e => { const w = (e.pointsFor ?? 0) > (e.pointsAgainst ?? 0); return (
              <li key={e.id}><span className="muted">{shortDate(e.date)}</span>{opp(e)}<span><span className={`wl ${w ? 'w' : 'l'}`}>{w ? 'W' : 'L'}</span> {e.pointsFor}-{e.pointsAgainst}</span></li>
            ); })}</ul>
          )}
        </section>
        <section className="panel">
          <div className="panel-h"><h3>Schedule</h3></div>
          {schedule === undefined ? <p className="panel-note">Loading…</p> : !upcoming.length ? <p className="panel-note">No games left this season. Bowls show up here once they’re set.</p> : (
            <ul className="reslist">{upcoming.map(e => (
              <li key={e.id}><span className="muted">{shortDate(e.date)}</span>{opp(e)}<span className="muted">{TIME.format(new Date(e.date))}</span></li>
            ))}</ul>
          )}
        </section>
      </div>
      <p className="panel-note">Records and standings from ESPN; rankings from the latest AP poll and CFP committee release. {formatDisplayDate(new Date())}.</p>
    </>
  );
};

export default TeamView;
