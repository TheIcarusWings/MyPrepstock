#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-only
# Writes the MyPrepstock Umbrel community app store into a checkout of its public repository.
# selfhost/umbrel/myprepstock/ stays the source of truth (it is also what goes to the official
# Umbrel App Store PR); this script derives the community copy from it (ADR-0012):
#   selfhost/umbrel/make-community-store.sh ../myprepstock-umbrel
# Community app ids must start with the store id, so the app id becomes myprepstock-app. The port
# stays 7737: the browser keeps each household's data per address, so it must never change.
set -eu

OUT="${1:?usage: make-community-store.sh <store-checkout>}"
SRC="$(cd "$(dirname "$0")" && pwd)/myprepstock"
# The icon is copied into the public store repository and served from there, so it does not
# depend on this repository being public.
ICON_URL="https://raw.githubusercontent.com/TheIcarusWings/myprepstock-umbrel/main/icon.svg"

mkdir -p "$OUT/myprepstock-app"
cp "$(dirname "$SRC")/../assets/icon.svg" "$OUT/icon.svg"
cp "$(dirname "$SRC")/../../LICENSE" "$OUT/LICENSE"
cat > "$OUT/umbrel-app-store.yml" <<'EOF'
id: myprepstock
name: MyPrepstock
EOF

# awk, not sed: BSD sed on macOS cannot insert a line this way.
awk -v icon="$ICON_URL" '
  $0 == "id: myprepstock" { print "id: myprepstock-app"; next }
  $0 == "gallery: []"     { print "icon: " icon }
  { print }
' "$SRC/umbrel-app.yml" > "$OUT/myprepstock-app/umbrel-app.yml"
sed -e 's/APP_HOST: myprepstock_web_1/APP_HOST: myprepstock-app_web_1/' \
    "$SRC/docker-compose.yml" > "$OUT/myprepstock-app/docker-compose.yml"

cat > "$OUT/README.md" <<'EOF'
# MyPrepstock community app store for Umbrel

Generated from `selfhost/umbrel/` in https://github.com/TheIcarusWings/MyPrepstock; do not edit
here. In umbrelOS 2.0 or later: App Store, the three dots, Community App Stores, paste this
repository's URL. Then install MyPrepstock. Setup and HTTPS: docs/selfhost/umbrel.md in the main
repository.
EOF

grep -q 'id: myprepstock-app' "$OUT/myprepstock-app/umbrel-app.yml"
grep -q 'APP_HOST: myprepstock-app_web_1' "$OUT/myprepstock-app/docker-compose.yml"
echo "Community store written to $OUT"
