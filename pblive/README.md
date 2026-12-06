# Press Box Live, one container

Every scoreboard app in this repository in a single container: Press Box Live (today across every sport) at `/`, and each sport's app under its own path.

| Path | App |
|---|---|
| `/` | Press Box Live: today's games across every sport, your teams first |
| `/nfl/` | Gridiron Live (NFL) |
| `/ncaaf/` | NCAAF Live (college football) |
| `/nba/` | Hardwood Live (NBA) |
| `/nhl/` | NHL Live |
| `/mlb/` | Diamond Live (MLB) |
| `/soccer/` | Pitch Live (MLS, Premier League, LaLiga, Bundesliga, Serie A, Ligue 1, Liga MX, NWSL) |
| `/golf/` | Fairway Live (PGA Tour) |

## Run it

Step by step, with Docker Compose, updating and troubleshooting: **[INSTALL.md](INSTALL.md)**. The short version:

```bash
docker run -d --name press-box-live -p 8080:8080 --restart unless-stopped ghcr.io/kjdavwork/press-box-live
```

Then open `http://<your-server>:8080/`. The image is built for amd64 and arm64 by `.github/workflows/image.yml` on each release.

To build it yourself instead, from the repository root:

```bash
docker build -f pblive/Dockerfile -t press-box-live .
docker run -d --name press-box-live -p 8080:8080 --restart unless-stopped press-box-live
```

### Settings

| Variable | What it does |
|---|---|
| `SPORTS` | The sports to serve, e.g. `-e SPORTS=nba,nhl`. Leave it out for all of them. Names: `nfl ncaaf nba golf soccer mlb nhl`. Press Box Live lists only these; the others' paths answer 404. Changing it is a restart, not a rebuild. |
| `GOOGLE_AI_API_KEY` | Optional. Turns on NHL Live's AI pieces (My Team's AI Analyst, AI matchup notes, playoff series previews) with your own Google AI key. Without it NHL Live works fully and the AI parts are left out. |
| `AI_BRIEFS_PER_HOUR` | Optional. NHL Live's limit on new AI generations per hour (default 30). |
| `PORT` | The port inside the container (default 8080). |

To keep NHL Live's AI briefs across restarts, add a volume: `-v press-box-live-ai:/app/cache`.

## How it works

- `server.mjs` is a small Node server using only Node's built-in modules. It serves every app's built files and passes the apps' data requests on to ESPN, each app's path allowed only its own sport. ESPN answers are shared between visitors for 10 seconds, so many open pages cost few requests, and kept for a while to fall back on if ESPN has a hiccup.
- NHL Live's own API server (`nhl/nhl-dashboard/api/server.js`) runs beside it, unchanged, for the NHL's data and the optional AI pieces.
- Protections: only reading is allowed (except NHL Live's three AI requests), a request limit per visitor address on everything that goes on to ESPN or the NHL (10 a second, bursts of 200), security headers on every response, a Content-Security-Policy on the front page, and it runs as a non-root user.
- Your favorite teams are kept in your browser, per device. Because every app shares one address here, Press Box Live sees the teams you pick in each app.
- `/healthz` answers 200 while the server is up (the image's health check uses it).

## Notes

- The data comes from ESPN's and the NHL's public but unofficial web APIs, and team names and logos belong to their owners. This project isn't affiliated with ESPN, the NHL or any league or team. See `LICENSE.md` at the repository root (PolyForm Noncommercial 1.0.0): it covers this code only.
- Each app still builds and runs on its own from its folder, if you'd rather run them as separate containers.
