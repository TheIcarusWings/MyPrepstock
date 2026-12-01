#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-only
# Writes a published image version and its multi-arch digest into every self-hosted manifest
# (ADR-0012). Run from the repository root after the image is on GHCR:
#   selfhost/set-image.sh 0.1.0 sha256:<64 hex>
# Get the digest with: docker buildx imagetools inspect ghcr.io/theicaruswings/myprepstock:<version>
set -eu

VERSION="${1:?usage: set-image.sh <version> <sha256:digest>}"
DIGEST="${2:?usage: set-image.sh <version> <sha256:digest>}"
echo "$DIGEST" | grep -Eq '^sha256:[0-9a-f]{64}$' || { echo "bad digest: $DIGEST" >&2; exit 1; }
echo "$VERSION" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$' || { echo "bad version: $VERSION" >&2; exit 1; }

REF="ghcr.io/theicaruswings/myprepstock:${VERSION}@${DIGEST}"
TMP="$(mktemp)"

# Replaces the image line in a file, keeping everything else. Portable (no sed -i, which differs
# between GNU and macOS).
set_image() {
  awk -v ref="$REF" '{ sub(/ghcr\.io\/theicaruswings\/myprepstock:[0-9.]+@sha256:[0-9a-f]+/, ref); print }' "$1" > "$TMP"
  cat "$TMP" > "$1"
  grep -q "$REF" "$1" || { echo "no image line updated in $1" >&2; exit 1; }
  echo "updated $1"
}

set_image selfhost/umbrel/myprepstock/docker-compose.yml
set_image selfhost/synology/compose.yaml

# The Umbrel manifest version follows the app version.
awk -v v="$VERSION" '/^version: / { print "version: \"" v "\""; next } { print }' \
  selfhost/umbrel/myprepstock/umbrel-app.yml > "$TMP"
cat "$TMP" > selfhost/umbrel/myprepstock/umbrel-app.yml

# StartOS packs the image into the .s9pk at build time from this tag.
awk -v v="$VERSION" '{ sub(/ghcr\.io\/theicaruswings\/myprepstock:[0-9.]+/, "ghcr.io/theicaruswings/myprepstock:" v); print }' \
  selfhost/startos/startos/manifest/index.ts > "$TMP"
cat "$TMP" > selfhost/startos/startos/manifest/index.ts
grep -q "myprepstock:${VERSION}'" selfhost/startos/startos/manifest/index.ts || { echo "StartOS tag not updated" >&2; exit 1; }
echo "updated selfhost/startos/startos/manifest/index.ts"

rm -f "$TMP"
echo "Now add the StartOS package version (selfhost/startos/UPDATING.md) and the release notes."
