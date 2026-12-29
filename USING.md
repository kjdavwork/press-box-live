# Using Press Box Live

A short guide to the apps once they're running (setting them up: the [install guide](pblive/INSTALL.md)). Every app works the same basic way, so start with "The basics", then read about the apps you use.

## The basics

- **Open it** at your server's address, for example `http://192.168.1.20:8080/`. The front page is **Press Box Live**; each sport has its own app, reached from the front page or directly at `/nfl/`, `/ncaaf/`, `/nba/`, `/nhl/`, `/mlb/`, `/soccer/` or `/golf/`.
- **Scores update by themselves** while a game is on. There's no need to reload.
- **Light or dark** follows your device's setting.
- **Times** are in your device's own time zone.
- **Games and My Team:** the top of each app switches between the day's games and your team (soccer calls them Matches and My Team). Below that, a row of buttons moves between days (or weeks, in college football).
- **Tap a game** to open its details: the score by period, scoring plays, stats and more. Close it to go back to the list.
- **Bookmark it on a phone:** in your browser's menu, choose "Add to Home Screen" to open an app like any other.

## Your favorite teams

Each app lets you pick **up to 5 teams** (golf: 5 players).

1. Open **My Team** and choose **+ Add a team**.
2. Your teams appear as a row of logos. Tap one to see that team.
3. The first team is your **main team** (marked ★): My Team opens on it. To change it, tap **Edit**, then ☆ next to another team. ✕ removes a team. Tap **Done** when finished.

![My Team in Hardwood Live: two teams picked, + Add a team and Edit, the main team's record, last 10 games and what's coming up](docs/screenshots/nba-my-team.png)

Your teams' games are highlighted and listed first. On the front page they're gathered under **My Teams**.

Favorites are saved in the browser you picked them in. So each person, browser and device has their own, a phone and a laptop each need their teams picked, and clearing the browser's site data removes them.

## Press Box Live (the front page)

Today's games across every sport, with games in progress first.

- **My Teams** at the top lists today's games for the teams you picked in each app.
- **One section per sport** follows, each with a link to its app. A sport with no games today takes a single line saying when its next games are.
- **The row of sport buttons** jumps to a sport's section. **Live now** shows only games in progress.
- **Leagues**, at the right end of that row, hides the leagues you don't follow: uncheck a sport, or just some of the soccer leagues. Games for teams you've picked still show in My Teams. Like favorites, this is saved in the browser you're using.
- **Tap a game** to open it in its own app, straight into its details.

<img src="docs/screenshots/press-box-live-phone-dark.png" alt="Press Box Live on a phone in dark mode" width="300">

## The apps

**Gridiron Live (NFL):** the day's or the week's games. A live game shows the down and distance and the ball's place on the field. Details have scoring plays, player stats and, before kickoff, the betting line and projected winner. There's a halftime show and standings beside the games.

<img src="docs/screenshots/nfl-game-phone.png" alt="Gridiron Live on a phone: a game's situation, field-position bar and scoring plays" width="300">

**NCAAF Live (college football):** a week at a time, starting on the Top 25. The buttons above the games pick a conference or all of FBS. The CFP and AP rankings and the conference standings are beside the games.

![NCAAF Live: a week's Top 25 games with the CFP rankings beside them](docs/screenshots/ncaaf.png)

**Hardwood Live (NBA):** a live game shows team fouls, the bonus and timeouts left. A notice appears for timeouts, challenges, reviews and technical fouls. Details have play-by-play, the box score and win probability. There's a halftime show, and the standings mark the play-in places.

**NHL Live:**
- Live games show the power play or 4-on-4 timer, penalties, TV timeouts and other stoppages, an empty net, the intermission clock, and a Zamboni in the home team's colors during intermissions.
- **On a TV or with a keyboard:** the arrow keys move between games, **Enter** opens one and **Escape** goes back. Text and cards grow to suit big screens.
- **My Team** has your team's standings and schedule. Near the end of the season and during the playoffs, a **Playoffs** tab shows the bracket and your team's series.
- **AI write-ups** (a daily team brief, matchup notes, playoff previews) appear only if whoever runs the server has turned them on with a Google AI key.

![NHL Live: today's games, your teams first, with the standings beside them](docs/screenshots/nhl.png)

**Diamond Live (MLB):** a live game shows the at-bat: the count, each pitch's place in the strike zone, runners and outs. Details have balls in play, win probability and the box score. The standings include the wild card race.

**Pitch Live (soccer):** the buttons along the top pick a league: MLS, Premier League, LaLiga, Bundesliga, Serie A, Ligue 1, Liga MX or NWSL. Browse a day or a week at a time. Match details have goals and cards, team stats and lineups, and the league table sits beside the matches. Your 5 teams can come from any of the leagues; a ★ marks the leagues they're in. There's a penalty-kick halftime show.

**Fairway Live (PGA Tour golf):**
- **Leaderboard** shows this week's tournament with the projected cut. **Find a player** searches it; tap a player for their scorecard.
- **Schedule** lists the season's events.
- **☆** next to a player adds them to **My Players** (up to 5); they're shown first and on the front page.
- Aces, eagles and your players' birdies get a short celebration (**Celebrations: On / Off** above the leaderboard). The Ryder Cup and Presidents Cup are shown as match play.

## If something looks wrong

- **No scores, or a sport missing:** whoever runs the server can check the install guide's [Troubleshooting](pblive/INSTALL.md#troubleshooting). A sport left out of the server's settings says it "isn't turned on here".
- **NHL Live shows errors after lots of reloading:** the NHL limits how often it's asked. Wait two or three minutes; keep NHL Live open in one tab rather than many.
- **The scores come from ESPN and the NHL**, which can change their data without notice; an app may need an update when they do.
