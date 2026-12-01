# SPDX-License-Identifier: GPL-3.0-only
# MyPrepstock self-hosted image: the PWA as static files behind unprivileged nginx.
# One image for Umbrel, StartOS and Synology (ADR-0012). Build from the repository root:
#   docker build -f selfhost/Dockerfile -t myprepstock .
# Base images are pinned by multi-arch index digest; update both tag and digest together.

FROM --platform=$BUILDPLATFORM node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a AS build
WORKDIR /src/app
COPY app/package.json app/package-lock.json ./
# Optional extra CA for builds behind a TLS-inspecting proxy: --secret id=ca,src=<bundle.crt>.
# Without the secret Node warns once that the file is missing and carries on.
ENV NODE_EXTRA_CA_CERTS=/run/secrets/ca
RUN --mount=type=secret,id=ca,required=false npm ci --no-audit --no-fund
COPY app/ ./
# The output is plain static files, so one build serves every target architecture.
# VITE_SELF_HOSTED: the build names no MyPrepstock host; the privacy texts say "this server" and
# every file comes from this origin (ADR-0012 §5, app/src/hosting.ts).
ENV VITE_SELF_HOSTED=1
RUN --mount=type=secret,id=ca,required=false npm run build

FROM ghcr.io/nginx/nginx-unprivileged:stable-alpine@sha256:00dd7b9d89a7683b2681184cbaa9535aa98d93d3a138ddd9ad323a16f000e35c
ARG VERSION=dev
LABEL org.opencontainers.image.title="MyPrepstock" \
      org.opencontainers.image.description="Offline-first household emergency supplies app, self-hosted" \
      org.opencontainers.image.source="https://github.com/TheIcarusWings/MyPrepstock" \
      org.opencontainers.image.licenses="GPL-3.0-only" \
      org.opencontainers.image.version="${VERSION}"
COPY selfhost/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY selfhost/nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /src/app/dist /usr/share/nginx/html
COPY LICENSE LICENSE-APPSTORE-EXCEPTION.md /usr/share/doc/myprepstock/
USER 101
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
# Runs with a read-only root filesystem; only /tmp (pid file, temp files) must be writable, a tmpfs.
CMD ["nginx", "-g", "daemon off;"]
