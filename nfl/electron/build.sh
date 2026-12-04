#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_SOURCE="$SCRIPT_DIR/../nfl-dashboard"
APP_DEST="$SCRIPT_DIR/app"

echo "Building nfl-dashboard from $APP_SOURCE"
(cd "$APP_SOURCE" && npm install && npm run build)

rm -rf "$APP_DEST"
mkdir -p "$APP_DEST"
cp -r "$APP_SOURCE"/dist/. "$APP_DEST"/

echo "Copied build output to $APP_DEST"
