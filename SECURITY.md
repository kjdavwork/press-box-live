# Security policy

## Supported versions

Fixes go into the latest release and the image `ghcr.io/kjdavwork/press-box-live:latest`. Older releases aren't patched; to get a fix, pull the latest image (or rebuild from `main`).

## Reporting a vulnerability

Please don't open a public issue for a security problem. Report it privately instead:

1. Go to the repo's **Security** tab.
2. Click **Report a vulnerability**.
3. Describe what you found, how to reproduce it, and which version or image you ran.

Only the maintainer sees the report. This is a hobby project run by one person, so replies may take a few days. If the report is confirmed, a fixed release follows, and you'll be credited in the advisory unless you'd rather not be.

## In scope

- The single container: `pblive/server.mjs` and the image built by `pblive/Dockerfile`
- Each app's own container (its nginx config and Dockerfile)
- NHL Live's API server (`nhl/nhl-dashboard/api/`)
- The apps' front-end code

## Out of scope

- ESPN's and the NHL's APIs and data: report those to them
- Your own server, network, reverse proxy or firewall setup
- `nfl/electron/`, the old desktop app, which isn't maintained
- Reports that the server can be overloaded with a flood of requests (it has per-address request limits, but it's meant to run on a home network, not facing the open internet)
