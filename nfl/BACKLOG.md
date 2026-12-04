# Backlog

Tracks known gaps and planned work that isn't done yet. Not shipped in the
versioned zips — this is planning material, not app code.

## Weekly view — group by date, sort by kickoff time (requested 2026-08-31, not yet implemented)

Weekly mode currently renders one flat grid, unsorted and ungrouped —
`games.map(...)` at `App.tsx:226` (same rendering code path as daily mode,
no branch on `viewMode`). Whatever order ESPN's `/scoreboard` response
returns for the 7-day range param is whatever gets displayed; there's no
guarantee it's grouped by day or sorted by kickoff time within a day.

Wanted: in weekly view specifically, games should be grouped under a
date-labeled heading (e.g. "Thursday, August 27"), one section per day
within the Thu–Wed week range (`getThursdayOfWeek`, `App.tsx:23`), with
games inside each day's section sorted earliest-kickoff-first. Sort/group
key is `Game.startTime` (`types.ts:59`, ISO string). Daily mode is
unaffected — it's already a single day, nothing to group.

## Cosmetic UI cleanup (requested 2026-08-31, not yet implemented)

Three small header/date tweaks, all in `App.tsx` (nested source at
`nfl-dashboard/nfl-dashboard/App.tsx`):

1. **Top-left subtitle** — remove the "Real-Time NFL Data Dashboard" line
   under the "Gridiron Live" title (`App.tsx:149`).
2. **Top-right corner** — remove the "ESPN Data Stream" label (`App.tsx:154`)
   but keep the "Last sync: ..." line right below it (`App.tsx:155`). Also
   remove the circular "NFL" badge (`App.tsx:159`, the
   `rounded-full ... NFL` div) and the divider next to it
   (`App.tsx:158`, `h-8 w-px bg-slate-800`) since it separates that badge
   from the sync-time block.
3. **Today's/weekly games row date display** — **DONE in V29 (2026-10-04)**, via `displayRange`/`formatDisplayDate`; the two headings were switched to `mm/dd/yyyy` too. Original note: reformat the `RANGE: {apiDateParam}`
   text (`App.tsx:212`) to `mm/dd/yyyy`. Note: `apiDateParam` (`App.tsx:32`,
   built from `formatDate` at `App.tsx:17`) is dual-purpose — it's the raw
   `YYYYMMDD` string ESPN's scoreboard API requires as a query param, not
   just display text. Don't reformat `apiDateParam`/`formatDate` itself, or
   the API call breaks. Needs a separate display-only formatting step (and
   for weekly mode, `apiDateParam` is actually two dates joined with a `-`,
   e.g. `20260828-20260903` — the display version needs to format both sides
   of that range, not just treat it as one date).

## Scoring-play video links — NFL.com URL correctness (2026-08-15, v20; regular-season offset confirmed 2026-09-13)

v20 replaced ESPN's per-play video matching (dead end — see `project_scoring_play_videos` memory) with a link to NFL.com's game highlights page, built from scratch in `GameDetail.tsx`'s `buildNflComGameUrl`: `nfl.com/games/{away-nickname}-at-{home-nickname}-{year}-{pre|reg}-{week}?tab=highlights` (or `replays-highlights` once `FINAL`).

**Confirmed working (2026-08-15):** for one live game (Browns @ Bears, ESPN week 2), the generated URL `browns-at-bears-2026-pre-1?tab=replays-highlights` is exactly correct — verified both by manually loading it in a browser (real highlight clips, including scoring plays) and by reading the actual `href` the app generated for a scoring-play row, and confirming `pre-2` 404s (ruling out coincidence).

**Regular season offset — CONFIRMED (2026-09-13, Week 1 opening Sunday).** Checked live: ESPN returned `week.number: 1`, `seasonType: 2` for TB@CIN and NO@DET. The app's zero-offset assumption (`nflWeek = week` for `seasonType === 2`) is correct — `nfl.com/games/buccaneers-at-bengals-2026-reg-1` and `nfl.com/games/saints-at-lions-2026-reg-1` both resolved (`curl -o /dev/null -w "%{http_code}"` → 200, and manually confirmed the Game Center page shows the right matchup/date/kickoff time), not a 404. No code change needed for regular season.

**Still NOT verified:**
1. **Preseason week-number offset.** ESPN's `week.number` was 2 for a game NFL.com calls `pre-1` — code assumes a constant `-1` offset for ALL preseason weeks (`PRESEASON_WEEK_OFFSET` in `GameDetail.tsx`), based on exactly one confirmed data point. If a different preseason week doesn't follow the same offset (e.g. if NFL.com's Hall of Fame Game numbering isn't consistent), links for that week will 404. Only matters again next preseason (Aug 2027).

**How to verify quickly:** curl `https://www.nfl.com/games/{generated-slug}` with `-o /dev/null -w "%{http_code}"` — 200 means the slug is right, 404 means the week-number assumption for that season type is wrong.

Postseason (`seasonType === 3`) is deliberately unsupported — `buildNflComGameUrl` returns `null` — since NFL.com's postseason URLs are known not to follow the same `{type}-{week}` numbering (e.g. likely `wild-card`/`divisional`/etc. instead of `post-1`/`post-2`), and this wasn't investigated.

**Live-game coverage lag — better than first thought (2026-08-15).** Initial observation same day: for an in-progress game, the "▶ HIGHLIGHTS" link landed on the right page but a just-scored play's clip wasn't there yet. Follow-up same day: user successfully watched the highlight for a Q1 TD scored at 14:44 shortly after — so the lag is real but short (production/editing turnaround, not a long delay), comparable to what the user has also seen on the NHL side of a sibling project. No code change needed; live coverage works reasonably well in practice, not just as a post-game fallback. Not worth further investigation unless a much longer/inconsistent delay shows up later.

## Live timeouts-remaining tracking — CONFIRMED WORKING (2026-08-15, closed, fixed in v19)

**Field confirmed 2026-08-15 ~3:40pm ET** by curling ESPN's live `/scoreboard` during 3 simultaneous live preseason games (CAR@BUF, CLE@CHI, MIN@NYG): `situation.homeTimeouts` / `situation.awayTimeouts` is the real field — it's the first candidate `readTeamTimeouts` in `services/espnService.ts` already tries. Two of the three live games showed already-decremented values (CLE@CHI `homeTimeouts: 2`, MIN@NYG `awayTimeouts: 1`), confirming this is live data, not a static default. Cloud-agent routines scheduled to auto-verify this failed immediately every time (`site.api.espn.com` is blocked by that sandbox's network egress policy — not a transient issue, don't retry that approach) — verified instead via a direct local `curl`, which has normal unrestricted network access.

**But the v18 UI had a separate bug on top of the correct field name**, caught by the user immediately after deploy: the modal would show the right count briefly, then reset to "3 TO" for both teams within about a minute. Root cause: `GameDetail.tsx`'s `loadDetailedStats` (polls `/summary` every 60s on its own independent interval) rebuilt `homeTeam`/`awayTeam` from `fetchSingleGame`'s response, which always carries the static `timeoutsLeft: 3` fallback (`/summary` has no real timeout data at all) — clobbering the correct value the v18 overlay effect had just set, on an uncoordinated schedule. Fixed in v19: `loadDetailedStats` now preserves the existing `timeoutsLeft` via the functional `setLiveGame(prev => ...)` form instead of taking it from `freshGame`. Verified live against CLE@CHI: correct on open (2 TO), and still correct (not reset to 3) after the modal's own poll fired again a minute later.

Original investigation notes below, kept for context on how this was diagnosed.

## Live timeouts-remaining tracking — unconfirmed, partially implemented (2026-08-15)

**Symptom:** the game detail modal always showed "3 TO" for both teams,
never updating as timeouts were actually used during a live game.

**Root cause:** `services/espnService.ts` read timeouts from a flat
`comp.timeouts` field on the competitor object. That field doesn't exist —
confirmed by curling the real `/scoreboard` and `/summary` endpoints
(2026-08-15, preseason slate) for both `STATUS_SCHEDULED` and `STATUS_FINAL`
games: no `timeouts` key anywhere on any competitor object in either
endpoint. So the code was always silently hitting its `?? 3` fallback,
which is why the count never budged. There was no live game to test against
at the time of this fix (next kickoffs were ~1pm/4pm/7pm ET the same day),
so this couldn't be confirmed end-to-end against real data.

**What ESPN's API is confirmed to actually provide (verified against a real
live game, per `CHANGELOG_V15.md`):** `/scoreboard`'s
`competition.situation` object is real and populated while a game is
`STATUS_IN_PROGRESS`/`STATUS_HALFTIME` — down/distance/`possessionText` all
live there. `/summary` (`fetchSingleGame`, used by the game detail modal)
has no `situation` object at all (checked: not present anywhere in the
response, not just empty) and no timeout field on its competitors either —
its live state comes from `drives.current.plays` instead, which has no
timeout info.

**What's not yet confirmed:** the exact key name for timeouts inside
`situation`. No live game was in progress to inspect a real payload against.
Implemented a best-effort read of `situation.homeTimeouts` /
`situation.awayTimeouts` / `situation.homeTeamTimeouts` /
`situation.awayTeamTimeouts` (the ESPN naming conventions used by
neighboring confirmed-real fields), falling back to 3 if none of those keys
are present — same fallback behavior as before, so this can't regress
anything even if the guess is wrong. Also added a `console.log` in
`fetchNflScoreboard` that dumps the raw `situation` object to the browser
console whenever a game is `LIVE`/`HALFTIME`, specifically so the real key
can be read off next time a game is actually live.

**How to verify (next time a game is live):**
1. Open the dashboard while a game is `LIVE`, open dev tools console.
2. Look for `[fetchNflScoreboard] Live situation payload...` and check
   which key actually holds the timeout counts (compare against the
   broadcast/ESPN gamecast page for that same game).
3. If the guessed keys are wrong, update `readTeamTimeouts` in
   `services/espnService.ts` with the real key name.
4. Confirm the count actually decrements in the UI as each team burns a
   timeout, in both `GameCard` and the `GameDetail` modal (scoreboard-level
   polling only — `fetchSingleGame`/`/summary` has no timeout data at all,
   so `GameDetail.tsx` overlays the scoreboard-sourced count from its `game`
   prop on top of whatever `/summary` returns; see the comment on that
   `useEffect` in `GameDetail.tsx`).

Also removed a couple of stray `console.log` debug statements left in
`fetchSingleGame` from an earlier, abandoned attempt at this same feature
(`comp.timeouts`, `Full comp:`) — same guess, same wrong field.
