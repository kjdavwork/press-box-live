import { Game, GameStatus } from '../types';
import { CONFERENCES, conferenceById } from '../services/espnService';
import { formatDayHeading, localDayKey } from './date';

/** What the conference rail can be set to: Top 25, all FBS, or one conference id. */
export type BoardFilter = 'top25' | 'all' | string;

export interface GameGroup {
  key: string;
  title: string;
  games: Game[];
}

export const isLive = (g: Game) => g.status === GameStatus.LIVE || g.status === GameStatus.HALFTIME;

/** A conference game between two teams of the same conference. */
export const isConferenceGame = (g: Game) =>
  g.conferenceGame && g.home.conferenceId !== '' && g.home.conferenceId === g.away.conferenceId;

/** The tag shown in a card's top-right corner. */
export const conferenceTag = (g: Game): string =>
  isConferenceGame(g) ? conferenceById(g.home.conferenceId)?.short || 'Conf' : 'Non-conf';

export const filterGames = (games: Game[], filter: BoardFilter): Game[] => {
  if (filter === 'top25') return games.filter(g => g.home.rank !== null || g.away.rank !== null);
  if (filter === 'all') return games;
  return games.filter(g => g.home.conferenceId === filter || g.away.conferenceId === filter);
};

const bestRank = (g: Game) => Math.min(g.home.rank ?? 99, g.away.rank ?? 99);
const stateOrder = (g: Game) => (isLive(g) ? 0 : g.status === GameStatus.SCHEDULED ? 1 : 2);
const kickoff = (g: Game) => new Date(g.startTime).getTime();

/** Live first, then upcoming, then finished; optionally best-ranked first within each. */
export const sortGames = (games: Game[], byRank = false): Game[] =>
  [...games].sort((a, b) =>
    stateOrder(a) - stateOrder(b) || (byRank ? bestRank(a) - bestRank(b) : 0) || kickoff(a) - kickoff(b));

/** One group per local calendar day, latest day first (Saturday leads a normal week). */
export const groupByDay = (games: Game[], byRank: boolean): GameGroup[] => {
  const days = new Map<string, Game[]>();
  for (const g of [...games].sort((a, b) => kickoff(a) - kickoff(b))) {
    const key = localDayKey(g.startTime);
    if (!days.has(key)) days.set(key, []);
    days.get(key)!.push(g);
  }
  return [...days.entries()].reverse().map(([key, list]) => ({
    key,
    title: formatDayHeading(new Date(list[0].startTime)),
    games: sortGames(list, byRank),
  }));
};

/** All-FBS view: a section per conference for its conference games, then everything else. */
export const groupByConference = (games: Game[]): GameGroup[] => {
  const groups: GameGroup[] = [];
  for (const c of CONFERENCES) {
    const list = games.filter(g => isConferenceGame(g) && g.home.conferenceId === c.id);
    if (list.length) groups.push({ key: c.id, title: c.name, games: sortGames(list) });
  }
  const rest = games.filter(g => !isConferenceGame(g));
  if (rest.length) groups.push({ key: 'non', title: 'Non-conference', games: sortGames(rest, true) });
  return groups;
};

/** One conference's view: its conference games, then its teams' non-conference games. */
export const groupForConference = (games: Game[], conferenceId: string): GameGroup[] => {
  const conf = games.filter(g => isConferenceGame(g) && g.home.conferenceId === conferenceId);
  const rest = games.filter(g => !conf.includes(g));
  return [
    { key: 'conf', title: 'Conference games', games: sortGames(conf, true) },
    { key: 'non', title: 'Non-conference', games: sortGames(rest, true) },
  ].filter(g => g.games.length > 0);
};
