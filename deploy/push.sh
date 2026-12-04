#!/usr/bin/env bash
# Deploys apps from this repo to your server in one command, run on the
# machine that holds the repo (the separate-containers setup; the single
# container in pblive/ doesn't need this):
#
#   deploy/push.sh                 # every app
#   deploy/push.sh nba mlb         # just these
#
# Apps: nfl ncaaf nba golf soccer mlb nhl pressbox  (nhl = NHL test site and
# prod; nhl-test = the test site only). For each app it copies the source to
# its staging folder on the server (the same rsync as the manual steps), then
# logs in and runs deploy/server-update.sh there (copied to ~/), which moves
# the files into place, rebuilds and restarts only those apps, and checks
# every address. sudo on the server asks for your password once.
#
# The server's address and folders come from deploy/config.local (not in git;
# copy deploy/config.example and fill it in). It's sent along to the server
# for server-update.sh.
set -euo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONF="$REPO/deploy/config.local"
[ -f "$CONF" ] || { echo "No deploy/config.local: copy deploy/config.example to it and fill it in." >&2; exit 1; }
# shellcheck source=/dev/null
. "$CONF"
: "${SERVER:?set SERVER in deploy/config.local}" "${STAGING:?set STAGING in deploy/config.local}"
ALL=(nfl ncaaf nba golf soccer mlb nhl pressbox)
APPS=("$@"); [ ${#APPS[@]} -eq 0 ] && APPS=("${ALL[@]}")

src_of() {
  case "$1" in
    nfl) echo nfl/nfl-dashboard ;; ncaaf) echo ncaaf/ncaaf-dashboard ;; nba) echo nba/nba-dashboard ;;
    golf) echo pga/pga-dashboard ;; soccer) echo soccer/pitch-live ;; mlb) echo mlb/mlb-dashboard ;;
    pressbox) echo hub/hub-dashboard ;; nhl|nhl-test) echo nhl/nhl-dashboard ;;
    *) echo "Unknown app: $1 (use: ${ALL[*]} nhl-test)" >&2; exit 1 ;;
  esac
}
staging_of() {
  case "$1" in
    nfl) echo nfl-dashboard ;; ncaaf) echo ncaaf-dashboard ;; nba) echo nba-dashboard ;; golf) echo pga-dashboard ;;
    soccer) echo pitch-live ;; mlb) echo mlb-dashboard ;; pressbox) echo press-box-live ;; nhl|nhl-test) echo nhltest ;;
  esac
}

for app in "${APPS[@]}"; do src_of "$app" >/dev/null; done   # fail early on a typo

# One SSH connection for the whole deploy: every rsync and the server half go
# through it, so the server asks for your password once (not once per app;
# the first version opened a login per rsync, and the server refused the 7th).
SOCK="${XDG_RUNTIME_DIR:-/tmp}/lss-deploy-$$.sock"
SSH=(ssh -o ControlPath="$SOCK")
echo "== Connecting to $SERVER"
ssh -o ControlMaster=yes -o ControlPath="$SOCK" -o ControlPersist=900 -fN "$SERVER"
trap 'ssh -o ControlPath="$SOCK" -O exit "$SERVER" 2>/dev/null || true' EXIT

echo "== Copying to the server's staging folders: ${APPS[*]}"
for app in "${APPS[@]}"; do
  src="$REPO/$(src_of "$app")/"
  dest="$SERVER:$STAGING/$(staging_of "$app")/"
  if [ "$app" = nhl ] || [ "$app" = nhl-test ]; then
    # NHL's front end is built here; nginx on the server serves dist/ as is.
    echo "-- nhl: building dist/"
    (cd "$REPO/nhl/nhl-dashboard" && npm run build --silent >/dev/null)
    # Same excludes as NHL's documented hop 1 (png/largepng exist only in staging),
    # except that api/package-lock.json is sent (the API server's Dockerfile
    # installs from it since v1.13.0v); only the page's top-level one is left out.
    out=$(rsync -ai -e "${SSH[*]}" --delete --exclude 'node_modules' --exclude '.env' --exclude '/package-lock.json' \
          --exclude 'png' --exclude 'largepng' "$src" "$dest")
  else
    out=$(rsync -ai -e "${SSH[*]}" --delete --exclude 'node_modules/' --exclude 'dist/' --exclude '.env.local' "$src" "$dest")
  fi
  # (A failed rsync stops the script above; this only counts what was sent.)
  n=$(printf '%s\n' "$out" | grep -c '^<f' || true)
  echo "-- $app: $n file(s) sent"
done

# The server half travels with the apps, so the server always runs this repo's
# version, with the same settings.
rsync -a -e "${SSH[*]}" "$REPO/deploy/server-update.sh" "$SERVER:server-update.sh"   # into your home folder there
rsync -a -e "${SSH[*]}" "$CONF" "$SERVER:server-update.conf"

echo "== On the server (sudo may ask for your password)"
"${SSH[@]}" -t "$SERVER" "bash ~/server-update.sh ${APPS[*]}"
