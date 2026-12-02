#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-only
# Prepares everything the renderer needs that is not kept in git. Run from the repo root:
#   bash marketing/prepare.sh
# Then put the b-roll clips in marketing/broll-in/ as broll-<name>.mp4 and run it again.
set -euo pipefail
cd "$(dirname "$0")/.."
M=marketing
# 1. The app, built with test flags (sample household, fake lookups), and its screens.
if [ ! -d "$M/build/dist" ]; then
  (cd app && npm ci --no-audit --no-fund && VITE_TEST_FLAGS=1 node node_modules/vite/bin/vite.js build --outDir "../$M/build/dist" --emptyOutDir --logLevel warn)
fi
[ -f "$M/shots/en/dash.png" ] || node "$M/src/capture.mjs" dash,dashTall,expiring,gobag,item,inventory,scan,privacy,essentials,tall2 en
# 2. Stills, the icon and the label-reading screenshots.
mkdir -p "$M/assets"
cp docs/site/gear-originals/*.png "$M/assets/"
cp app/public/icons/icon-512.png "$M/assets/icon.png"
cp app/tests/screenshots/label-ocr/phone-light-4-result.png "$M/assets/"
# 3. B-roll clips to graded 1080x1920 frame sequences (145 frames at 24 fps expected by stage.html).
for f in "$M"/broll-in/broll-*.mp4; do
  [ -e "$f" ] || continue
  name=$(basename "$f" .mp4); name=${name#broll-}
  rm -rf "$M/broll/$name"; mkdir -p "$M/broll/$name"
  ffmpeg -y -loglevel error -i "$f" -vf "huesaturation=hue=28:saturation=-0.12:intensity=-0.22:colors=g,scale=1080:1964:flags=lanczos,crop=1080:1920,unsharp=5:5:0.5" -q:v 3 "$M/broll/$name/%03d.jpg"
  echo "$name: $(ls "$M/broll/$name" | wc -l) frames"
done
