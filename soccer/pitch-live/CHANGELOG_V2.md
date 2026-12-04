# V2 — fuller match detail (2026-10-11)

Everything here comes from the ESPN `summary` response the detail view was already fetching — no new requests, no second data source. Chosen from the field review that followed the two live captures on 2026-10-10 (Toronto v Montréal, Orlando v Columbus).

## Added

- **Substitutes bench** under each starting XI: players who came on first, with "on NN'", then the unused substitutes dimmed. The section is now headed "Lineups".
- **Goal and card markers** beside a player's name in the lineups (own goals are not marked).
- **More team stats** behind a "More stats" button: pass accuracy, tackles, interceptions, clearances, yellow cards, and red cards when there was one. The eight original bars stay the default.
- **Play-by-play**: ESPN's text commentary, newest first, in a collapsed section.
- **Scheduled matches** now show:
  - **Odds** — the three-way line (home / draw / away) as implied chances with the bookmaker's margin removed, the moneylines, and the over/under. Pre-match only; the line keeps moving during play and is not shown then.
  - **Recent form** — each team's last five results.
  - **Recent meetings** between the two teams.
- **Broadcaster** in the modal header until full time.

## Fixed

- `STATUS_IN_PROGRESS` added to the status table. ESPN swaps it in for the half's own status about 15 times a match; it was falling through to the generic in-play fallback.
- The latest-event footer on a card no longer disappears at halftime.
- The "Lineups appear here about an hour before kickoff" note no longer shows above lineups that have already arrived.

## Notes

- Pass accuracy is worked out from ESPN's two pass counts; its own `passPct` is rounded to one decimal of a fraction.
- Checked in the browser against the finished 10/10/2026 Toronto v Montréal match and the scheduled 10/11/2026 St. Louis v LA Galaxy match. **Not seen with a match in play** — the bench "on NN'" markers, lineup markers and play-by-play were verified on a finished match only.
- A player substituted on and later off again shows only the first of the two times.
- Not included, by decision: crosses, long balls, shot percentage, penalty-kick counts, standings, per-player stat tables. Expected goals needs the mlssoccer.com feed and is planned separately, after the league picker.
