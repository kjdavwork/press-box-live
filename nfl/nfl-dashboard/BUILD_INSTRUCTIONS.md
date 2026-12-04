# NFL Dashboard Docker Build Instructions

## Files Created:
- Dockerfile
- nginx.conf  
- .dockerignore

## Setup:

1. **Copy files to your nfl-dashboard directory:**
   - Place Dockerfile, nginx.conf, .dockerignore in the same directory as package.json

2. **Add to docker-compose.yml:**
   ```yaml
   nfl-dashboard:
     build:
       context: ./nfl-dashboard
     container_name: nfl-dashboard
     ports:
       - "3010:3000"
     restart: unless-stopped
   ```

## Build & Run:

```bash
# Build and start
docker-compose up -d nfl-dashboard

# View logs
docker-compose logs -f nfl-dashboard

# Access app
http://localhost:3010
```

## Rebuild (if needed):
```bash
docker-compose build --no-cache nfl-dashboard
docker-compose up -d nfl-dashboard
```

## Redeploying a code update from the build machine (confirmed working 2026-08-10, V15)

The server has no direct SSH access from Claude Code's session on the build machine — every command below is run by hand, in a terminal/SSH session already open to the server (`you@your-server`). The flow is a two-hop rsync through a staging directory; no zip/scp step is required even though this project keeps zip snapshots for history (see the repo's `CLAUDE.md`).

1. **From the build machine**, sync the `nfl-dashboard/` source (in this repo since 2026-11-11) straight to the server's staging dir over SSH:
   ```bash
   rsync -av --delete --exclude '.env.local' \
     <repo>/nfl/nfl-dashboard/ \
     you@your-server:<staging>/nfl-dashboard/
   ```
2. **On the server**, stop the service before touching the live build context:
   ```bash
   cd <docker>
   sudo docker compose down nfl-dashboard
   ```
3. **On the server**, sync staging into the actual build context (`sudo` required — `<docker>/nfl-dashboard` is root-owned like the rest of the shared compose tree):
   ```bash
   sudo rsync -av --delete --exclude '.env.local' <staging>/nfl-dashboard/ <docker>/nfl-dashboard/
   ```
4. **On the server**, scoped rebuild + restart — never run `docker compose build`/`up` bare, `<docker>`'s compose file hosts other unrelated services:
   ```bash
   sudo docker compose build --no-cache nfl-dashboard
   sudo docker compose up -d nfl-dashboard
   ```

`--exclude '.env.local'` matters at *both* rsync hops: as of the pre-game AI removal, the app no longer reads any API keys at build or runtime, so `<docker>/nfl-dashboard/.env.local` is a pure stale leftover — excluding it just avoids any confusion.

### Verifying a deploy actually landed
- Grep the deployed source for a string unique to the version you just shipped, e.g. for V15: `grep -n 'currentDrivePlays' <docker>/nfl-dashboard/services/espnService.ts` — a hit proves the new file is really in the build context, not just that the container restarted.
- Cross-check the image build timestamp: `sudo docker compose images nfl-dashboard` (get the repo:tag) then `sudo docker inspect --format='{{.Created}}' <repo:tag>` — should match when you ran step 4.
