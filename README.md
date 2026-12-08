# Press Box Live

Self-hosted live sports scoreboards for your own server: one app per sport, plus **Press Box Live**, a front page with today's games across all of them and your teams first.

| App | Sport | What's in it |
|---|---|---|
| **Press Box Live** | Everything | Today's games across every sport, live first; My Teams from every app; one tap into each game |
| **Gridiron Live** | NFL | Daily and weekly board, situation and field position, scoring plays, player stats, odds, a halftime show, standings |
| **NCAAF Live** | College football (FBS) | Conferences, Top 25 and CFP rankings, game detail, standings |
| **Hardwood Live** | NBA | Fouls and bonus, box score, play-by-play, a halftime show, standings with the play-in line |
| **NHL Live** | NHL | Power plays, penalties, TV timeouts, goalie pulled, the intermission clock and a Zamboni in the home team's colors, playoff mode, optional AI briefs |
| **Diamond Live** | MLB | Live at-bat view with the strike zone, win probability, balls in play, box score, wild card standings |
| **Pitch Live** | Soccer: MLS, Premier League, LaLiga, Bundesliga, Serie A, Ligue 1, Liga MX, NWSL | Events, stats, lineups, league tables, a penalty-kick halftime show |
| **Fairway Live** | PGA Tour golf | Leaderboard, projected cut, scorecards, celebrations for aces and eagles, Ryder Cup and Presidents Cup match play |

Every app follows your device's light or dark setting and works on a laptop, a phone or a TV. Pick up to 5 favorite teams in each app (they're kept in your browser); their games come first everywhere. See the [user guide](USING.md).

![Press Box Live, the front page: My Teams, then every sport's games, live first](docs/screenshots/press-box-live.png)

<table>
<tr>
<td width="50%"><img src="docs/screenshots/nfl-game.png" alt="Gridiron Live: a game in the 4th quarter with the down and distance, the field-position bar and scoring plays"><br><b>Gridiron Live:</b> situation and field position</td>
<td width="50%"><img src="docs/screenshots/nhl-game.png" alt="NHL Live: a game at the first intermission, with the intermission clock and a Zamboni resurfacing the ice"><br><b>NHL Live:</b> the intermission, Zamboni included</td>
</tr>
<tr>
<td><img src="docs/screenshots/nba-game.png" alt="Hardwood Live: a live game with timeouts, fouls, a timeout notice, win probability and play-by-play"><br><b>Hardwood Live:</b> fouls, timeouts, play-by-play</td>
<td><img src="docs/screenshots/mlb-game.png" alt="Diamond Live: a World Series game with the line score, win probability and balls in play"><br><b>Diamond Live:</b> win probability and balls in play</td>
</tr>
<tr>
<td><img src="docs/screenshots/soccer-game.png" alt="Pitch Live: an MLS match with goals, cards and team stats"><br><b>Pitch Live:</b> match events and stats</td>
<td><img src="docs/screenshots/golf.png" alt="Fairway Live: a tournament leaderboard with My Players pinned at the top"><br><b>Fairway Live:</b> leaderboard with My Players</td>
</tr>
</table>

More in [`docs/screenshots`](docs/screenshots/), including phone and dark-mode views.

## Quick start: one container

You need Docker. On your server:

```bash
docker run -d --name press-box-live -p 8080:8080 --restart unless-stopped ghcr.io/kjdavwork/press-box-live
```

Open `http://<your-server>:8080/`. Press Box Live is at `/`, and each app at `/nfl/`, `/ncaaf/`, `/nba/`, `/nhl/`, `/mlb/`, `/soccer/` and `/golf/`. The image runs on 64-bit PCs and servers (amd64) and ARM computers such as a Raspberry Pi (arm64).

Options:

- **Only some sports:** `-e SPORTS=nba,nhl` (names: `nfl ncaaf nba golf soccer mlb nhl`).
- **NHL Live's AI pieces** (a daily team brief, matchup notes, playoff series previews): `-e GOOGLE_AI_API_KEY=<your key>`. Without a key NHL Live works fully and the AI parts are left out.

**New to Docker or setting up a home server? Follow the step-by-step [install guide](pblive/INSTALL.md)** (Docker Compose, updating, NAS platforms, troubleshooting, building the image yourself). How the container works: [`pblive/README.md`](pblive/README.md).

**How to use the apps:** the [user guide](USING.md) (favorite teams, the front page, game details, NHL Live on a TV).

## Other ways to run it

- **Build the image yourself** from this repository: `docker build -f pblive/Dockerfile -t press-box-live .` (see the [install guide](pblive/INSTALL.md#building-the-image-yourself)).
- **Separate containers:** each sport's folder (`nfl/nfl-dashboard`, `nba/nba-dashboard`, …) builds on its own with its own `Dockerfile` and `nginx.conf`, and Press Box Live (`hub/hub-dashboard`) can sit in front of them. NHL Live adds its API server (`nhl/nhl-dashboard/api`). `deploy/push.sh` is the author's script for deploying them to a server over SSH (copy `deploy/config.example` to `deploy/config.local` first).
- **Developing:** inside an app's folder, `npm install` then `npm run dev`.

## Where the data comes from

Scores and stats come from ESPN's public website API, and NHL Live also uses the NHL's (`api-web.nhle.com`). Neither is official or documented: no key is needed, but they can change without notice. Your server makes those requests (shared between visitors and cached for a few seconds); your browser loads team logos from ESPN.

This project isn't affiliated with ESPN, the NHL or any league or team. Team names and logos belong to their owners.

## License

[PolyForm Noncommercial 1.0.0](LICENSE.md): free to use, change and share for any noncommercial purpose, including personal use and use by charities, schools and public bodies. It isn't an open-source license in the OSI sense, because commercial use isn't allowed. It covers this project's code only.
