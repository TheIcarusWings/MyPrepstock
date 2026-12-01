#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-only
# Builds and pushes the self-hosted image for amd64 and arm64 from the owner's Mac, while GitHub
# Actions is unavailable (ADR-0012). Run from the repository root after `docker login ghcr.io`
# (the owner logs in themselves; this script never reads or stores a token):
#   selfhost/publish-image.sh            # version from app/package.json
# It prints the multi-arch digest to put into the platform manifests (selfhost/set-image.sh).
set -eu

OWNER="${OWNER:-theicaruswings}"
VERSION="${VERSION:-$(node -p "require('./app/package.json').version")}"
IMAGE="ghcr.io/${OWNER}/myprepstock"

if [ -n "$(git status --porcelain)" ]; then
  echo "The working tree has changes; publish from a clean checkout of the release commit." >&2
  exit 1
fi

docker buildx build --load -f selfhost/Dockerfile -t myprepstock:test .
selfhost/test/smoke.sh myprepstock:test

docker buildx build --push --platform linux/amd64,linux/arm64 \
  --build-arg VERSION="$VERSION" -f selfhost/Dockerfile -t "$IMAGE:$VERSION" .

DIGEST="$(docker buildx imagetools inspect "$IMAGE:$VERSION" --format '{{json .Manifest.Digest}}' | tr -d '"')"
echo
echo "Published $IMAGE:$VERSION@$DIGEST"
echo "Next: selfhost/set-image.sh $VERSION $DIGEST"
