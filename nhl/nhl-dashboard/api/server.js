const express = require('express');
const fetch = require('node-fetch');
const fs = require('fs');
const path = require('path');
require('dotenv').config();
const { GoogleGenerativeAI } = require('@google/generative-ai');

// Kept in sync by hand with the identical helper in src/utils/gameUtils.js — a genuinely
// shared module isn't practical across the Vite/Docker boundary (this container's build
// context is scoped to api/ only, so it can't reach a sibling shared/ folder).
const getOrdinalSuffix = (num) => {
  const j = num % 10;
  const k = num % 100;
  if (j === 1 && k !== 11) return 'st';
  if (j === 2 && k !== 12) return 'nd';
  if (j === 3 && k !== 13) return 'rd';
  return 'th';
};

// YYYY-MM-DD in Eastern time (NHL's schedule day). toISOString() is UTC, which rolls over
// to tomorrow at 8 PM ET — mid-game — and was regenerating the daily brief every evening.
const getTodayString = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

const app = express();
app.disable('x-powered-by'); // v1.13.0u: don't announce Express
const PORT = 3000;

// v1.13.0i: Retry helper — retries once after 1s if response is not valid JSON
// v1.15.3: the log line carries the HTTP status, and an error whose last answer
// was a web page is marked (err.page): that's how the NHL's rate limit answers.
const fetchWithRetry = async (url, retries = 1, delay = 1000) => {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const response = await fetch(url);
    const text = await response.text();
    try {
      const data = JSON.parse(text);
      return data;
    } catch (e) {
      if (attempt < retries) {
        console.warn(`Non-JSON response (${response.status}) from ${url} (attempt ${attempt + 1}), retrying in ${delay}ms...`);
        await new Promise(resolve => setTimeout(resolve, delay));
      } else {
        console.error(`Non-JSON response (${response.status}) from ${url} after ${retries + 1} attempts:`, text.substring(0, 100));
        const err = new Error(`Invalid JSON response from ${url}`);
        err.page = /^\s*<(!doctype html|html)/i.test(text);
        throw err;
      }
    }
  }
};

// v1.15.3: one shared copy of each NHL answer. The NHL's API rate-limits by
// address, and every page, phone and TV reaches it from this server's one
// address: each open game polls play-by-play and the box score every 15 s and
// looks up its scorers' names on every poll. Now any number of open pages cost
// the NHL one request per address per interval, requests for the same address
// at the same moment share one fetch, and if the NHL answers with its
// rate-limit page the server stops asking for PAUSE_MS and serves its last
// good copies (a few seconds old) instead of an error.
const NHL_BASE = 'https://api-web.nhle.com/v1/';
const NHL_FRESH = [
  [/^player\//, 24 * 60 * 60 * 1000],                                                // names and numbers
  [/^(standings|club-stats|club-schedule-season|playoff-bracket)\//, 5 * 60 * 1000], // change between games
];
const NHL_FRESH_DEFAULT = 10 * 1000;     // live: score/now, schedule, play-by-play, boxscore
const NHL_KEEP_MS = 30 * 60 * 1000;      // how long a copy is kept to serve during a pause
const NHL_CACHE_MAX = 500;               // keys come from checked parameters only; this caps memory
const NHL_PAUSE_MS = 60 * 1000;
const nhlFreshFor = (p) => (NHL_FRESH.find(([re]) => re.test(p)) || [null, NHL_FRESH_DEFAULT])[1];
const nhlCache = new Map();    // path -> { at, data }, oldest first
const nhlInFlight = new Map(); // path -> Promise
let nhlPausedUntil = 0;

const nhlGet = async (p, fresh = nhlFreshFor(p)) => {
  const hit = nhlCache.get(p);
  if (hit && Date.now() - hit.at < fresh) return hit.data;
  if (Date.now() < nhlPausedUntil) {
    if (hit) return hit.data;
    throw new Error(`NHL requests paused after a rate limit; no saved copy of ${p}`);
  }
  let pending = nhlInFlight.get(p);
  if (!pending) {
    pending = fetchWithRetry(NHL_BASE + p).finally(() => nhlInFlight.delete(p));
    nhlInFlight.set(p, pending);
  }
  try {
    const data = await pending;
    nhlCache.delete(p);
    nhlCache.set(p, { at: Date.now(), data });
    if (nhlCache.size > NHL_CACHE_MAX) nhlCache.delete(nhlCache.keys().next().value);
    return data;
  } catch (err) {
    if (err.page && Date.now() >= nhlPausedUntil) {
      nhlPausedUntil = Date.now() + NHL_PAUSE_MS;
      console.warn(`NHL API answered with a web page (likely its rate limit): no NHL requests for ${NHL_PAUSE_MS / 1000} s, serving saved copies`);
    }
    if (hit) return hit.data;
    throw err;
  }
};
setInterval(() => {
  const now = Date.now();
  for (const [p, e] of nhlCache) if (now - e.at > Math.max(NHL_KEEP_MS, nhlFreshFor(p))) nhlCache.delete(p);
}, 5 * 60 * 1000).unref();

// v1.13.0u: no CORS. The page always reaches this server through its own nginx
// (same address: :8081, :8082, :3016/nhl/, or Vite's dev proxy), so other
// websites no longer get to call it from a visitor's browser.
app.use(express.json({ limit: '16kb' })); // the page's AI requests are ~2 KB

// v1.13.0u: route parameters must look like what the page sends before they
// go into an NHL or ESPN address (no "../" or extra path or query).
const PARAM_RULES = {
  date: /^\d{4}-\d{2}-\d{2}$/,
  gameId: /^\d{6,12}$/,
  playerId: /^\d{6,10}$/,
  teamAbbrev: /^[A-Z]{3}$/,
  team: /^[A-Z]{3}$/,
  year: /^\d{4}$/,
};
for (const [name, rule] of Object.entries(PARAM_RULES)) {
  app.param(name, (req, res, next, value) =>
    rule.test(value) ? next() : res.status(400).json({ error: `Invalid ${name}` }));
}

// Initialize Google AI (will be null if no API key)
let genAI = null;
if (process.env.GOOGLE_AI_API_KEY) {
  genAI = new GoogleGenerativeAI(process.env.GOOGLE_AI_API_KEY);
  console.log('Google AI initialized');
} else {
  console.log('Warning: GOOGLE_AI_API_KEY not found - AI matchup analysis will be unavailable');
}

// ============================================================
// AI Cache — in-memory Maps backed by disk for restart survival
// ============================================================
const CACHE_DIR  = '/app/cache';
const CACHE_FILE = path.join(CACHE_DIR, 'ai-cache.json');

// In-memory Maps
const aiBriefCache    = new Map(); // daily briefs:  key = team_YYYY-MM-DD
const seriesBriefCache = new Map(); // series briefs: key = team_opponent

// --- Disk helpers ---
const saveCacheToDisk = () => {
  try {
    if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
    const payload = {
      aiBriefs:     Object.fromEntries(aiBriefCache),
      seriesBriefs: Object.fromEntries(seriesBriefCache),
      savedAt: new Date().toISOString()
    };
    fs.writeFileSync(CACHE_FILE, JSON.stringify(payload, null, 2));
  } catch (err) {
    console.warn('Cache save warning:', err.message);
  }
};

const loadCacheFromDisk = () => {
  try {
    if (!fs.existsSync(CACHE_FILE)) return;
    const raw  = fs.readFileSync(CACHE_FILE, 'utf8');
    const data = JSON.parse(raw);
    const today = getTodayString();

    // Restore daily briefs — skip any that are from a previous day. v1.13.0u:
    // and any whose key isn't a team code (before v1.13.0u a request could
    // name any "team"; such entries are dropped here).
    if (data.aiBriefs) {
      for (const [key, val] of Object.entries(data.aiBriefs)) {
        if (/^[A-Z]{3}_\d{4}-\d{2}-\d{2}$/.test(key) && key.endsWith(today)) {
          aiBriefCache.set(key, val);
        }
      }
    }
    // Restore series briefs — no expiry needed, regular-season H2H never changes
    if (data.seriesBriefs) {
      for (const [key, val] of Object.entries(data.seriesBriefs)) {
        if (/^[A-Z]{3}_[A-Z]{3}$/.test(key)) seriesBriefCache.set(key, val);
      }
    }
    console.log(`Cache loaded from disk — ${aiBriefCache.size} daily briefs, ${seriesBriefCache.size} series briefs`);
  } catch (err) {
    console.warn('Cache load warning (starting fresh):', err.message);
  }
};

// Load on startup
loadCacheFromDisk();

// --- Daily brief helpers ---
const getAiBriefCacheKey = (team, date) => `${team}_${date}`;

const getCachedAiBrief = (team) => {
  const today = getTodayString();
  return aiBriefCache.get(getAiBriefCacheKey(team, today)) || null;
};

const setCachedAiBrief = (team, brief) => {
  const today = getTodayString();
  aiBriefCache.set(getAiBriefCacheKey(team, today), {
    brief,
    generatedAt: new Date().toISOString()
  });
  saveCacheToDisk();
};

// --- 429 detection helper ---
const is429 = (err) => {
  const msg = err.message || '';
  return (
    err.status === 429 ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('quota')
  );
};

// Clean old daily brief entries once per day
setInterval(() => {
  const today = getTodayString();
  for (const [key] of aiBriefCache.entries()) {
    if (!key.endsWith(today)) aiBriefCache.delete(key);
  }
  for (const [key] of matchupCache.entries()) {
    if (!key.endsWith(today)) matchupCache.delete(key);
  }
  saveCacheToDisk();
}, 24 * 60 * 60 * 1000);

// Build AI brief prompt
const buildAiBriefPrompt = (payload) => {
  const { team, teamName, teamData, upcomingGames, divisionStandings } = payload;

  // Format standings
  const standingsText = divisionStandings
    .map((t, i) => {
      const gap = t.pointGap === 0 ? '' : ` (${t.pointGap > 0 ? '+' : ''}${t.pointGap} pts)`;
      return `${i + 1}. ${t.team} - ${t.points} pts${gap}`;
    })
    .join('\n');
  
  // Format games with importance (v1.0.9: use ratings from frontend)
  const gamesText = upcomingGames
    .filter(g => g.date && g.opponent)
    .map(g => {
      const vs = g.isHome ? 'vs' : '@';
      
      // Use importance rating from frontend (calculated same way as UI display)
      let importanceTag = '';
      if (g.importance === 'high') {
        importanceTag = ' [MUST WIN]';
      } else if (g.importance === 'low') {
        importanceTag = ' [LOW IMPORTANCE]';
      } else if (g.importance === 'medium') {
        importanceTag = ' [MEDIUM]';
      }
      // normal = no tag
      
      return `${g.date}: ${vs} ${g.opponent}${importanceTag}`;
    })
    .join('\n');
  
  return `You are an NHL analyst. Analyze ${teamName}'s playoff positioning.

CURRENT POSITION:
${teamName}: ${teamData.points} pts (${teamData.wins}-${teamData.losses}-${teamData.otLosses})
Division: ${teamData.divisionRank}${getOrdinalSuffix(teamData.divisionRank)} in ${teamData.divisionName}

${teamData.divisionName.toUpperCase()} STANDINGS:
${standingsText}

UPCOMING GAMES:
${gamesText}

Games are marked with importance ratings:
- [MUST WIN] = Critical games against direct competitors (≤3 point gap)
- [MEDIUM] = Important games (4-7 point gap)
- [LOW IMPORTANCE] = Less critical games (8-12 point gap)
- No tag = Minimal impact games (12+ point gap)

Provide exactly 3-4 sentences covering:
1. The most critical upcoming games (prioritize [MUST WIN] games) and why they matter
2. What wins/losses mean for playoff seeding
3. Division rivals to watch closely

Use the importance ratings provided. Be concise, specific, and actionable. Focus on games in the next 7-10 days.`;
};

// Current scores endpoint
app.get('/api/scores', async (req, res) => {
  try {
    const data = await nhlGet('score/now');
    res.json(data);
  } catch (error) {
    console.error('Error fetching NHL scores:', error);
    res.status(500).json({ error: 'Failed to fetch NHL scores' });
  }
});

// Schedule by date endpoint
app.get('/api/schedule/:date', async (req, res) => {
  try {
    const { date } = req.params;
    const data = await nhlGet(`schedule/${date}`);
    res.json(data);
  } catch (error) {
    console.error('Error fetching NHL schedule:', error);
    res.status(500).json({ error: 'Failed to fetch NHL schedule' });
  }
});

// Play-by-play endpoint
app.get('/api/play-by-play/:gameId', async (req, res) => {
  try {
    const { gameId } = req.params;
    const data = await nhlGet(`gamecenter/${gameId}/play-by-play`);
    res.json(data);
  } catch (error) {
    console.error('Error fetching play-by-play data:', error);
    res.status(500).json({ error: 'Failed to fetch play-by-play data' });
  }
});

// ESPN scoreboard endpoint (for historical game highlights)
app.get('/api/espn-scoreboard/:date', async (req, res) => {
  try {
    const { date } = req.params;
    // Convert YYYY-MM-DD to YYYYMMDD format for ESPN
    const espnDate = date.replace(/-/g, '');
    const response = await fetch(`https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/scoreboard?dates=${espnDate}`);
    if (!response.ok) {
      // ESPN API failure — return empty events rather than 500
      return res.json({ events: [] });
    }
    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error('Error fetching ESPN scoreboard:', error);
    // Return empty events so client fails silently
    res.json({ events: [] });
  }
});

// Player info endpoint (for fetching player names)
app.get('/api/player/:playerId', async (req, res) => {
  try {
    const { playerId } = req.params;
    const data = await nhlGet(`player/${playerId}/landing`);
    res.json(data);
  } catch (error) {
    console.error('Error fetching player info:', error);
    res.status(500).json({ error: 'Failed to fetch player info' });
  }
});

// Boxscore endpoint (for aggregating per-player stats)
app.get('/api/boxscore/:gameId', async (req, res) => {
  try {
    const { gameId } = req.params;
    const data = await nhlGet(`gamecenter/${gameId}/boxscore`);
    res.json(data);
  } catch (error) {
    console.error('Error fetching boxscore data:', error);
    res.status(500).json({ error: 'Failed to fetch boxscore data' });
  }
});

// Team standings endpoint (for matchup data)
app.get('/api/standings/now', async (req, res) => {
  try {
    const data = await nhlGet('standings/now');
    res.json(data);
  } catch (error) {
    console.error('Error fetching standings:', error);
    res.status(500).json({ error: 'Failed to fetch standings' });
  }
});

// Team stats endpoint (for matchup data)
app.get('/api/club-stats/:teamAbbrev', async (req, res) => {
  try {
    const { teamAbbrev } = req.params;
    const data = await nhlGet(`club-stats/${teamAbbrev}/now`);
    res.json(data);
  } catch (error) {
    console.error('Error fetching club stats:', error);
    res.status(500).json({ error: 'Failed to fetch club stats' });
  }
});

// Club schedule endpoint (Phase 2 - CRITICAL: must be present!)
app.get('/api/club-schedule-season/:team/now', async (req, res) => {
  try {
    const team = req.params.team;
    const data = await nhlGet(`club-schedule-season/${team}/now`);
    res.json(data);
  } catch (error) {
    console.error('Error fetching schedule:', error);
    res.status(500).json({ error: 'Failed to fetch schedule' });
  }
});

// Playoff bracket endpoint
app.get('/api/playoff-bracket/:year', async (req, res) => {
  try {
    const { year } = req.params;
    const data = await nhlGet(`playoff-bracket/${year}`);
    res.json(data);
  } catch (error) {
    console.error('Error fetching playoff bracket:', error);
    res.status(500).json({ error: 'Failed to fetch playoff bracket' });
  }
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok',
    aiEnabled: !!genAI
  });
});

// v1.15.1: whether the AI pieces are on (GOOGLE_AI_API_KEY set). The page asks
// once and leaves the AI parts out when they're off; the rest works without a key.
app.get('/api/ai-status', (req, res) => {
  res.json({ enabled: !!genAI });
});

// ============================================================
// AI routes (v1.13.0u)
// ============================================================
// The browser sends only team codes. Everything in a prompt comes from the
// NHL data this server fetches itself, so a request can't put its own text in
// a prompt or in the shared cache (before v1.13.0u the page sent the numbers
// and names, which went into the prompt as-is). Team codes are checked against
// the NHL's standings. The page still sends its old payloads; the extra fields
// are ignored. Each brief is generated at most once per team per day (series:
// per pairing; matchups: per game per day), and new generations are capped per
// hour (AI_BRIEFS_PER_HOUR in api/.env, default 30) so the key's bill can't
// run up.

// The AI routes read the NHL through nhlGet too (standings, team stats and
// schedules are kept 5 minutes), so a burst of AI requests costs one NHL call.

const standingsRow = (standings, abbrev) =>
  standings?.standings?.find(t => t.teamAbbrev?.default === abbrev) || null;

/** The standings if `abbrev` is a current NHL team, otherwise null. */
const standingsFor = async (...abbrevs) => {
  if (!abbrevs.every(a => typeof a === 'string' && PARAM_RULES.team.test(a))) return null;
  const standings = await nhlGet('standings/now');
  return abbrevs.every(a => standingsRow(standings, a)) ? standings : null;
};

const AI_PER_HOUR = Number(process.env.AI_BRIEFS_PER_HOUR) || 30;
const aiCalls = [];
const aiBudgetLeft = () => {
  const cutoff = Date.now() - 60 * 60 * 1000;
  while (aiCalls.length && aiCalls[0] < cutoff) aiCalls.shift();
  return aiCalls.length < AI_PER_HOUR;
};
const generate = async (prompt) => {
  aiCalls.push(Date.now());
  const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });
  const result = await model.generateContent(prompt);
  return result.response.text();
};
const overBudget = (res) => {
  console.warn(`AI hourly cap (${AI_PER_HOUR}) reached — not generating`);
  return res.status(429).json({ error: 'AI analysis limit reached for this hour. Try again later.' });
};

// Kept in sync by hand with getGameImportance in src/utils/gameUtils.js (level only).
const getGameImportanceLevel = (opponentPoints, teamPoints) => {
  const pointGap = Math.abs(opponentPoints - teamPoints);
  if (pointGap <= 3) return 'high';
  if (pointGap <= 7) return 'medium';
  if (pointGap <= 12) return 'low';
  return 'normal';
};

// What the page's useMyTeam.js used to send for the daily brief, built here.
const buildAiBriefPayload = (team, standings, schedule) => {
  const teamData = standingsRow(standings, team);
  const divisionStandings = standings.standings
    .filter(t => t.divisionAbbrev === teamData.divisionAbbrev)
    .sort((a, b) => b.points - a.points)
    .slice(0, 8)
    .map(t => ({ team: t.teamName.default, points: t.points, pointGap: t.points - teamData.points }));
  const today = getTodayString();
  const upcomingGames = (schedule?.games || [])
    .filter(g => g.gameState !== 'FINAL' && g.gameState !== 'OFF' && g.gameDate >= today)
    .slice(0, 7)
    .map(g => {
      const isHome = g.homeTeam.abbrev === team;
      const opponent = isHome ? g.awayTeam : g.homeTeam;
      const opponentPoints = standingsRow(standings, opponent.abbrev)?.points ?? teamData.points;
      return {
        date: g.gameDate,
        opponent: opponent.placeName?.default,
        isHome,
        importance: getGameImportanceLevel(opponentPoints, teamData.points),
      };
    });
  return {
    team,
    teamName: teamData.teamName.default,
    teamData: {
      points: teamData.points,
      wins: teamData.wins,
      losses: teamData.losses,
      otLosses: teamData.otLosses,
      divisionName: teamData.divisionName,
      divisionRank: teamData.divisionSequence,
    },
    upcomingGames,
    divisionStandings,
  };
};

// Kept in sync by hand with getSeasonSeriesStats in src/utils/playoffUtils.js.
const getSeasonSeriesStats = (teamSchedule, teamAbbrev, opponentAbbrev) => {
  const matchups = (teamSchedule?.games || []).filter(game => {
    if (game.gameState !== 'FINAL' && game.gameState !== 'OFF') return false;
    if (game.gameType !== 2) return false;
    const isHome = game.homeTeam.abbrev === teamAbbrev;
    return (isHome ? game.awayTeam.abbrev : game.homeTeam.abbrev) === opponentAbbrev;
  });
  if (matchups.length === 0) return null;
  let wins = 0, losses = 0, otLosses = 0, goalsFor = 0, goalsAgainst = 0, lastGame = null;
  matchups.forEach(game => {
    const isHome = game.homeTeam.abbrev === teamAbbrev;
    const teamScore = isHome ? game.homeTeam.score : game.awayTeam.score;
    const oppScore = isHome ? game.awayTeam.score : game.homeTeam.score;
    goalsFor += teamScore || 0;
    goalsAgainst += oppScore || 0;
    if (teamScore > oppScore) wins++;
    else if (teamScore < oppScore) {
      if (game.periodDescriptor?.number > 3) otLosses++; else losses++;
    }
    if (!lastGame || game.gameDate > lastGame.date) {
      lastGame = { date: game.gameDate, teamScore, oppScore, won: teamScore > oppScore };
    }
  });
  return { gamesPlayed: matchups.length, wins, losses, otLosses, record: `${wins}-${losses}-${otLosses}`, goalsFor, goalsAgainst, lastGame };
};

const recordText = (row) => row ? `${row.wins}-${row.losses}-${row.otLosses}` : 'Unknown';

// What the page's useGameDetail.js used to send for a matchup, built here.
const matchupSide = (abbrev, standings, stats) => {
  const t = standingsRow(standings, abbrev);
  return {
    abbrev,
    record: t && {
      wins: t.wins, losses: t.losses, otLosses: t.otLosses, points: t.points,
      goalsFor: t.goalFor, goalsAgainst: t.goalAgainst,
      l10Record: `${t.l10Wins}-${t.l10Losses}-${t.l10OtLosses}`,
    },
    topScorers: (stats?.skaters || [])
      .slice().sort((a, b) => b.points - a.points).slice(0, 3)
      .map(p => ({ name: `${p.firstName?.default || ''} ${p.lastName?.default || ''}`.trim(), goals: p.goals, assists: p.assists })),
  };
};

const matchupCache = new Map(); // key = AWAY_HOME_YYYY-MM-DD, memory only

// AI-Powered Matchup Analysis endpoint — body { awayTeam: { abbrev }, homeTeam: { abbrev } }
app.post('/api/ai-matchup', async (req, res) => {
  try {
    if (!genAI) {
      return res.json({ analysis: null, error: 'AI analysis unavailable - API key not configured' });
    }
    const away = req.body?.awayTeam?.abbrev;
    const home = req.body?.homeTeam?.abbrev;
    const standings = await standingsFor(away, home);
    if (!standings || away === home) return res.status(400).json({ analysis: null, error: 'Unknown teams' });

    const cacheKey = `${away}_${home}_${getTodayString()}`;
    const cached = matchupCache.get(cacheKey);
    if (cached) return res.json({ analysis: cached, error: null });
    if (!aiBudgetLeft()) return overBudget(res);

    const [awayStats, homeStats] = await Promise.all([
      nhlGet(`club-stats/${away}/now`).catch(() => null),
      nhlGet(`club-stats/${home}/now`).catch(() => null),
    ]);
    const awayTeam = matchupSide(away, standings, awayStats);
    const homeTeam = matchupSide(home, standings, homeStats);

    const prompt = `You are an NHL analyst. Analyze this upcoming game and provide EXACTLY 3 brief, specific key matchups to watch. Each should be 1-2 sentences maximum. Focus on tactical advantages, player matchups, recent form, or situational factors that could decide the game.

${awayTeam.abbrev} @ ${homeTeam.abbrev}

${awayTeam.abbrev}: ${awayTeam.record?.wins}-${awayTeam.record?.losses}-${awayTeam.record?.otLosses} (${awayTeam.record?.points} pts)
Last 10: ${awayTeam.record?.l10Record}
Goals: ${awayTeam.record?.goalsFor} GF, ${awayTeam.record?.goalsAgainst} GA
Top Scorers: ${awayTeam.topScorers.map(p => `${p.name} (${p.goals}G, ${p.assists}A)`).join(', ')}

${homeTeam.abbrev}: ${homeTeam.record?.wins}-${homeTeam.record?.losses}-${homeTeam.record?.otLosses} (${homeTeam.record?.points} pts)
Last 10: ${homeTeam.record?.l10Record}
Goals: ${homeTeam.record?.goalsFor} GF, ${homeTeam.record?.goalsAgainst} GA
Top Scorers: ${homeTeam.topScorers.map(p => `${p.name} (${p.goals}G, ${p.assists}A)`).join(', ')}

Provide exactly 3 key matchups numbered 1-3. Be specific and insightful.`;

    const text = await generate(prompt);
    matchupCache.set(cacheKey, text);
    res.json({ analysis: text, error: null });
  } catch (error) {
    console.error('Error generating AI matchup analysis:', error);
    res.json({ analysis: null, error: 'Failed to generate AI analysis' });
  }
});

// v1.9.0: AI brief endpoint with 429 handling and disk-backed cache — body { team }
app.post('/api/ai-brief', async (req, res) => {
  const team = req.body?.team;
  try {
    const standings = await standingsFor(team);
    if (!standings) return res.status(400).json({ error: 'Unknown team' });

    const cached = getCachedAiBrief(team);
    if (cached) {
      console.log(`AI brief cache HIT for ${team}`);
      return res.json({ brief: cached.brief, cached: true });
    }

    console.log(`AI brief cache MISS for ${team}, generating...`);

    if (!genAI) {
      return res.status(503).json({
        error: 'AI features not configured. Add GOOGLE_AI_API_KEY to enable.'
      });
    }
    if (!aiBudgetLeft()) return overBudget(res);

    const schedule = await nhlGet(`club-schedule-season/${team}/now`);
    const brief = await generate(buildAiBriefPrompt(buildAiBriefPayload(team, standings, schedule)));

    setCachedAiBrief(team, brief);
    console.log(`AI brief generated for ${team} (${brief.length} chars)`);
    res.json({ brief, cached: false });

  } catch (error) {
    if (is429(error)) {
      console.warn(`AI brief 429 rate limit for ${team} — returning cached or fallback`);
      const cached = PARAM_RULES.team.test(team || '') ? getCachedAiBrief(team) : null;
      if (cached) {
        return res.json({ brief: cached.brief, cached: true, rateLimited: true });
      }
      return res.json({
        brief: 'Analysis temporarily unavailable — AI rate limit reached. Check back shortly.',
        cached: false,
        rateLimited: true
      });
    }
    console.error('Error generating AI brief:', error);
    res.status(500).json({ error: 'Failed to generate analysis' });
  }
});

// v1.9.0: AI Playoff Series Brief with 429 handling and disk-backed cache — body { team, opponent }
app.post('/api/ai-series-brief', async (req, res) => {
  const { team, opponent } = req.body || {};
  // Cache key: team_opponent — regular-season H2H never changes mid-series
  const cacheKey = `${team}_${opponent}`;
  try {
    const standings = await standingsFor(team, opponent);
    if (!standings || team === opponent) return res.status(400).json({ error: 'Unknown teams' });

    const cached = seriesBriefCache.get(cacheKey);
    if (cached) {
      console.log(`Series brief cache HIT for ${cacheKey}`);
      return res.json({ brief: cached.brief, cached: true });
    }

    console.log(`Series brief cache MISS for ${cacheKey}, generating...`);

    if (!genAI) {
      return res.status(503).json({
        error: 'AI features not configured. Add GOOGLE_AI_API_KEY to enable.'
      });
    }
    if (!aiBudgetLeft()) return overBudget(res);

    const schedule = await nhlGet(`club-schedule-season/${team}/now`);
    const seasonSeriesStats = getSeasonSeriesStats(schedule, team, opponent);
    const teamRecord = recordText(standingsRow(standings, team));
    const opponentRecord = recordText(standingsRow(standings, opponent));

    const prompt = `You are an NHL playoff analyst providing a brief series preview.

TEAMS:
- ${team} (${teamRecord})
- ${opponent} (${opponentRecord})

REGULAR SEASON HEAD-TO-HEAD:
${seasonSeriesStats ? `
- Record: ${seasonSeriesStats.record} (${seasonSeriesStats.gamesPlayed} games)
- Goals: ${seasonSeriesStats.goalsFor} for, ${seasonSeriesStats.goalsAgainst} against
- Last meeting: ${seasonSeriesStats.lastGame ? `${seasonSeriesStats.lastGame.won ? 'Won' : 'Lost'} ${seasonSeriesStats.lastGame.teamScore}-${seasonSeriesStats.lastGame.oppScore}` : 'N/A'}
` : 'No regular season matchups'}

Provide a concise 2-3 sentence playoff series preview focusing on:
1. Key matchup factors based on regular season performance
2. What ${team} needs to do to win the series
3. One critical X-factor or player to watch

Keep it analytical, concise, and focused on hockey strategy. No fluff.`;

    const brief = await generate(prompt);

    seriesBriefCache.set(cacheKey, { brief, generatedAt: new Date().toISOString() });
    saveCacheToDisk();

    console.log(`Series brief generated for ${cacheKey} (${brief.length} chars)`);
    res.json({ brief, cached: false });

  } catch (error) {
    if (is429(error)) {
      console.warn(`Series brief 429 rate limit for ${cacheKey} — returning cached or fallback`);
      const cached = seriesBriefCache.get(cacheKey);
      if (cached) {
        return res.json({ brief: cached.brief, cached: true, rateLimited: true });
      }
      return res.json({
        brief: 'Series analysis temporarily unavailable — AI rate limit reached. Check back shortly.',
        cached: false,
        rateLimited: true
      });
    }
    console.error('Error generating series brief:', error);
    res.status(500).json({ error: 'Failed to generate series analysis' });
  }
});

// v1.13.0u: bad requests (malformed or oversized JSON) get a short JSON
// answer, not Express's default page with the server's stack trace.
app.use((err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error('Unhandled error:', err);
  res.status(status).json({ error: status === 413 ? 'Request too large' : status < 500 ? 'Bad request' : 'Server error' });
});

app.listen(PORT, () => {
  console.log(`NHL API proxy server running on port ${PORT}`);
});
