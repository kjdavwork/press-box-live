# Installing Press Box Live on your own server

This guide sets up Press Box Live and all its scoreboards as **one Docker container** on a home server, a NAS or any always-on computer. It takes about 5 minutes: you download a ready-made image, so there's nothing to build.

When it's done you'll have, on one address:

- `/`: **Press Box Live**, today's games across every sport, your teams first
- `/nfl/` Gridiron Live, `/ncaaf/` NCAAF Live, `/nba/` Hardwood Live, `/nhl/` NHL Live, `/mlb/` Diamond Live, `/soccer/` Pitch Live, `/golf/` Fairway Live

How to use the apps once they're running: [the user guide](../USING.md).

## 1. What you need

- **A 64-bit computer that stays on**, running Linux, macOS or Windows, with **Docker** installed ([Docker's install guide](https://docs.docker.com/get-docker/)). An ordinary PC or mini PC is ideal. The image is also made for ARM computers (Raspberry Pi 4 or 5, many Synology NAS, Apple Silicon Macs), though it hasn't been tried on one yet.
- **About 200 MB of disk space** for the image. The container uses about 50 MB of memory.
- **Internet access from that computer** to ESPN's and the NHL's websites (see Troubleshooting if the server uses a VPN).

Check Docker works by running this in a terminal on the server:

```bash
docker --version
```

## 2. Start it

```bash
docker run -d --name press-box-live -p 8080:8080 --restart unless-stopped ghcr.io/kjdavwork/press-box-live
```

Docker downloads the image the first time (a minute or two), then starts it.

- `-p 8080:8080` makes it reachable on port 8080 of your server. To use another port, change the **first** number, for example `-p 3000:8080`.
- `--restart unless-stopped` starts it again after a reboot.

Open `http://<your-server>:8080/` in a browser, where `<your-server>` is the server's name or address on your network (for example `http://192.168.1.20:8080/`). On the server itself, `http://localhost:8080/` works.

## 3. Options

Add any of these to the `docker run` command, before the image name at the end:

| Option | What it does |
|---|---|
| `-e SPORTS=nba,nhl` | Only these sports. Names: `nfl ncaaf nba golf soccer mlb nhl`. Leave it out for all of them. |
| `-e GOOGLE_AI_API_KEY=your-key` | Turns on NHL Live's AI pieces: a daily brief about your team, matchup notes before games, playoff series previews. Get a key at [Google AI Studio](https://aistudio.google.com/apikey). Without it NHL Live works fully and the AI parts simply don't appear. |
| `-e AI_BRIEFS_PER_HOUR=30` | The most new AI write-ups NHL Live will ask Google for in an hour (default 30). Already-written ones don't count. |
| `-v press-box-live-ai:/app/cache` | Keeps NHL Live's AI write-ups when the container is replaced, so they aren't paid for twice. |

To change options later, remove the container and start it again with the new ones (your favourites aren't affected; they're kept in each browser):

```bash
docker rm -f press-box-live
docker run -d --name press-box-live -p 8080:8080 --restart unless-stopped -e SPORTS=nba,nhl ghcr.io/kjdavwork/press-box-live
```

## Using Docker Compose instead

If you manage your server with Docker Compose (or a tool that reads compose files, such as Portainer stacks, Synology Container Manager projects or CasaOS), use this as your `docker-compose.yml`:

```yaml
services:
  press-box-live:
    image: ghcr.io/kjdavwork/press-box-live
    container_name: press-box-live
    ports:
      - "8080:8080"
    environment:
      SPORTS: ""                       # e.g. "nba,nhl"; empty = every sport
      # GOOGLE_AI_API_KEY: "your-key"  # NHL Live's optional AI pieces
    volumes:
      - press-box-live-ai:/app/cache
    restart: unless-stopped

volumes:
  press-box-live-ai:
```

Then start it with:

```bash
docker compose up -d
```

## Updating to a new version

```bash
docker pull ghcr.io/kjdavwork/press-box-live
docker rm -f press-box-live
docker run -d --name press-box-live -p 8080:8080 --restart unless-stopped ghcr.io/kjdavwork/press-box-live
```

(With Compose: `docker compose pull` then `docker compose up -d`.) Add your options to the `docker run` line again. Pages pick up the new version on their next load; no clearing the browser's cache needed.

To free the disk space older versions use: `docker image prune`.

New versions are listed on the project's GitHub page under **Releases**. `latest` is always the newest; to stay on one version, use its number instead, for example `ghcr.io/kjdavwork/press-box-live:1.0.0`.

## Your favourite teams

Each app's **My Team** lets you pick up to 5 teams (golf: 5 players). They're saved in the browser you picked them in, so:

- each person, browser and device has their own picks;
- Press Box Live shows the teams picked in every app, because they share one address;
- picks don't move between devices (yet), and clearing the browser's site data removes them.

## Reaching it from outside your home

The container speaks plain HTTP and is meant for your home network. To use it away from home, put it behind something that adds HTTPS and controls who can get in, for example a VPN into your home network (Tailscale, WireGuard), a tunnel (such as Cloudflare Tunnel with access rules), or a reverse proxy you already run (Nginx Proxy Manager, Caddy, Traefik). Don't forward the port straight to the internet, especially with an AI key set: anyone who can reach it could use up your hourly AI allowance.

Behind a proxy or tunnel, every visitor arrives from the same address, so they share one request allowance (10 a second, bursts of 200). That's plenty for a household.

## NAS and home-server platforms

- **Synology (Container Manager), Portainer, CasaOS:** create a project or stack from the Docker Compose file above.
- **Unraid:** add a container with **Repository** `ghcr.io/kjdavwork/press-box-live`, port 8080 (container port 8080), and any options as variables.

## Troubleshooting

**See what it's doing:** `docker logs press-box-live`. A healthy start says something like `Press Box Live on port 8080: nfl ncaaf nba golf soccer mlb nhl (NHL AI off: no GOOGLE_AI_API_KEY)`. `docker ps` shows `(healthy)` once it's up; `http://<your-server>:8080/healthz` answers `{"ok":true}`.

**"Port is already allocated" when starting:** something else uses that port. Pick another, e.g. `-p 8090:8080`, and open `:8090` instead.

**Pages load but no scores appear (or some sports are missing):** check ESPN answers from the server:

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8080/espn/apis/site/v2/sports/basketball/nba/scoreboard
```

- `200`: ESPN is fine; reload the page.
- `403`: ESPN is refusing your server's internet address. Almost always this means the server's traffic goes out through a **VPN** (ESPN's network, Akamai, blocks many VPN addresses). Let the server reach ESPN directly, for example with a VPN exception for Akamai's address ranges (network AS20940).
- `502`: the server can't reach ESPN at all: check its internet connection and DNS.

**NHL Live shows errors after lots of reloading:** the NHL's servers limit how often one address may ask. Wait two or three minutes and it recovers. Keep NHL Live open in one tab rather than many.

**NHL Live has no AI Analyst:** that's expected without `GOOGLE_AI_API_KEY`. With a key, `docker logs press-box-live` should end its first line with `(NHL AI on)`.

**A sport's page says it "isn't turned on here":** it's left out by your `SPORTS` setting.

**`docker run` can't download the image:** check the server's internet access, and that the image name is typed exactly as above.

## Removing it

```bash
docker rm -f press-box-live
docker rmi ghcr.io/kjdavwork/press-box-live
docker volume rm press-box-live-ai    # only if you used the AI volume
```

## Building the image yourself

If you'd rather build from the source code (to change something, or on a computer the ready-made image doesn't cover), you need **Git** and about 3 GB of free disk space while building.

```bash
git clone https://github.com/kjdavwork/press-box-live.git
cd press-box-live
docker build -f pblive/Dockerfile -t press-box-live .
```

Don't miss the `.` at the end. The build downloads the tools and builds every app, so it takes several minutes (longer on a Raspberry Pi). No Git? On the project's GitHub page, choose **Code → Download ZIP**, unzip it, and run the `docker build` line in the unzipped folder.

Then use `press-box-live` instead of `ghcr.io/kjdavwork/press-box-live` in the commands above. In the Compose file, replace the `image:` line with:

```yaml
    build:
      context: .
      dockerfile: pblive/Dockerfile
    image: press-box-live
```

and start it with `docker compose up -d --build` from the `press-box-live` folder. To update: `git pull`, then build and start it again the same way. If the build fails on `npm ci` or with a network error, the computer couldn't download packages; check its internet access and run the build again.

## Good to know

- Times are shown in each viewer's own time zone; the server needs no time-zone setting.
- The data comes from ESPN's and the NHL's public website APIs, which are unofficial: they can change without notice, and an app may need an update when they do.
- Press Box Live isn't affiliated with ESPN, the NHL or any league or team. Team names and logos belong to their owners.
- License: [PolyForm Noncommercial 1.0.0](../LICENSE.md), free for personal and other noncommercial use.
