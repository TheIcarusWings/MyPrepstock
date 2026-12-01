# Updating the upstream version

Upstream is the MyPrepstock self-hosted image, built from `selfhost/Dockerfile` in this same
repository and published to `ghcr.io/theicaruswings/myprepstock` for amd64 and arm64. The
package version follows the image version.

## Determining the upstream version

- The current pin is `images.myprepstock.source.dockerTag` in `startos/manifest/index.ts`.
- The latest image is the newest `v*` release of
  <https://github.com/TheIcarusWings/MyPrepstock>
  (`gh release view -R TheIcarusWings/MyPrepstock --json tagName -q .tagName`); the image tag is
  that version without the leading `v`.
- Confirm the tag is published for both architectures:
  `docker manifest inspect ghcr.io/theicaruswings/myprepstock:<version>`.

## Applying the bump

Set `images.myprepstock.source.dockerTag` in `startos/manifest/index.ts` to
`ghcr.io/theicaruswings/myprepstock:<version>`. Once the image is published, append its
multi-arch index digest (`:<version>@sha256:<digest>`, printed by `selfhost/publish-image.sh`)
and move tag and digest together. The package version's upstream part matches `<version>`.
