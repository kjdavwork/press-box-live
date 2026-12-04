#!/usr/bin/env bash
# The server half of deploy/push.sh (which copies this file to
# ~/server-update.sh there, with your deploy/config.local as
# ~/server-update.conf, and runs it). Can also be run by hand on the server
# after push.sh's copies:  bash ~/server-update.sh nba mlb
#
# For each app: staging -> build folder (rsync --delete), then one scoped
# `docker compose build --no-cache` and `up -d` for just those services
# (the shared compose file runs other, unrelated services too). NHL follows
# its own documented flow: src/ and dist/ into the test site, the Zamboni and
# Stanley Cup images from public/ into dist/, restart; then the same into
# prod (skipped for nhl-test). Its api/server.js is never touched here.
# Ends by checking each app's own port and every path through Press Box Live.
set -euo pipefail

CONF="${SERVER_UPDATE_CONF:-$HOME/server-update.conf}"
[ -f "$CONF" ] || { echo "No $CONF (deploy/push.sh sends it from deploy/config.local)." >&2; exit 1; }
# shellcheck source=/dev/null
. "$CONF"
: "${STAGING:?}" "${COMPOSE_DIR:?}" "${NHL_TEST_DIR:?}" "${NHL_PROD_DIR:?}"

declare -A DIR=([nfl]=nfl-dashboard [ncaaf]=ncaaf-dashboard [nba]=nba-dashboard [golf]=pga-dashboard
                [soccer]=pitch-live [mlb]=mlb-dashboard [pressbox]=press-box-live)
declare -A PORT=([nfl]=3010 [soccer]=3011 [ncaaf]=3012 [nba]=3013 [golf]=3014 [mlb]=3015 [pressbox]=3016)

APPS=("$@")
[ ${#APPS[@]} -eq 0 ] && { echo "Usage: server-update.sh app [app …]" >&2; exit 1; }

sudo -v   # ask for the password once, up front

services=()
nhl=""
for app in "${APPS[@]}"; do
  case "$app" in
    nhl|nhl-test) nhl="$app" ;;
    *)
      d=${DIR[$app]:?unknown app $app}
      out=$(rsync -ai --delete --exclude '.env.local' "$STAGING/$d/" "$COMPOSE_DIR/$d/")   # a failure stops the script
      n=$(printf '%s\n' "$out" | grep -c '^>f' || true)
      echo "-- $app: $n file(s) updated in $COMPOSE_DIR/$d"
      services+=("$d") ;;
  esac
done

cd "$COMPOSE_DIR"
if [ ${#services[@]} -gt 0 ]; then
  echo "== Building: ${services[*]}"
  sudo docker compose build --no-cache "${services[@]}"
  sudo docker compose up -d "${services[@]}"
fi

nhl_site() {   # $1 = site folder, $2 = container, $3 = compose folder
  sudo rsync -a --delete "$STAGING/nhltest/src/" "$1/src/"
  sudo rsync -a --delete "$STAGING/nhltest/dist/" "$1/dist/"
  # Since 2026-12-03 the build carries these (public/ in the repo); copying the
  # test site's own copies too changes nothing and keeps older setups working.
  sudo cp "$NHL_TEST_DIR"/public/zamboni-*.png "$1/dist/" 2>/dev/null || true
  sudo cp "$NHL_TEST_DIR"/public/stanleycup.png "$1/dist/" 2>/dev/null || true
  sudo docker stop "$2" >/dev/null && sudo docker rm "$2" >/dev/null
  (cd "$3" && sudo docker compose up -d "$2")
}
if [ -n "$nhl" ]; then
  echo "== NHL $(cat "$STAGING/nhltest/VERSION"): test site (:8082)"
  nhl_site "$NHL_TEST_DIR" nhl-scoreboard-test "$NHL_TEST_DIR"
  if [ "$nhl" = nhl ]; then
    echo "== NHL: prod (:8081)"
    nhl_site "$NHL_PROD_DIR" nhl-scoreboard "$COMPOSE_DIR"
  fi
fi

echo "== Checking (each should say 200)"
sleep 3
code() { curl -s -o /dev/null -w '%{http_code}' "$1"; }
for app in nfl soccer ncaaf nba golf mlb pressbox; do printf '  %-9s :%s/   %s\n' "$app" "${PORT[$app]}" "$(code "http://localhost:${PORT[$app]}/")"; done
printf '  %-9s :8081/   %s\n' nhl "$(code http://localhost:8081/)"
for p in nfl/ ncaaf/ nba/ golf/ soccer/ mlb/ nhl/ nhl/api/scores espn/apis/site/v2/sports/basketball/nba/scoreboard; do
  printf '  :3016/%-45s %s\n' "$p" "$(code "http://localhost:3016/$p")"
done
echo "== Done. Hard-refresh (Ctrl+Shift+R) the pages you have open."
