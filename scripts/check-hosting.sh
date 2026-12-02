#!/usr/bin/env sh
# SPDX-License-Identifier: GPL-3.0-only
# Checks a deployment of the website and the PWA (docs/ops/coolify-hosting.md).
# Usage: scripts/check-hosting.sh https://<site-host> https://<app-host>
# Exits non-zero if any check fails. Read-only: it only sends GET and HEAD requests.
# Right after a DNS change, a local resolver may still cache the old answer: pass curl options in
# CURL_ARGS, e.g. CURL_ARGS="--resolve staging.example.com:443:<VPS_IPV4>".
set -u
CURL_ARGS=${CURL_ARGS:-}
curl() { command curl $CURL_ARGS "$@"; }
SITE=${1:?site base URL}
APP=${2:?app base URL}
fail=0

# check <url> <expected status> <header regex>...
check() {
  url=$1; want=$2; shift 2
  head=$(curl -sS -I --max-time 15 "$url" | tr -d '\r')
  status=$(printf '%s\n' "$head" | awk 'NR==1{print $2}')
  if [ "$status" != "$want" ]; then echo "FAIL $url: status $status, want $want"; fail=1; return; fi
  for re in "$@"; do
    if ! printf '%s\n' "$head" | grep -qiE "$re"; then echo "FAIL $url: no header /$re/"; fail=1; return; fi
  done
  echo "ok   $url"
}

NOCACHE='^cache-control: public, max-age=0, must-revalidate$'
IMMUTABLE='^cache-control: public, max-age=31536000, immutable$'
HTML='^content-type: text/html'
SEC='^content-security-policy: .*frame-ancestors .none.'
NOSNIFF='^x-content-type-options: nosniff$'

echo "# Website: every page in all 10 languages"
for lang in en pt es fr de it pl ru ja zh; do
  for page in '' backpack photos privacy support; do
    if [ "$lang" = en ]; then p="/$page"; elif [ -z "$page" ]; then p="/$lang"; else p="/$lang/$page"; fi
    check "$SITE$p" 200 "$HTML" "$NOCACHE" "$SEC" "$NOSNIFF" '^referrer-policy: strict-origin-when-cross-origin$'
  done
done
check "$SITE/pt.html" 308 '^location: /pt$'
check "$SITE/pt/" 308 '^location: /pt$'
check "$SITE/index.html" 308 '^location: /$'
check "$SITE/no-such-page" 404 "$HTML" "$SEC"
check "$SITE/site.webmanifest" 200 '^content-type: application/manifest\+json'
check "$SITE/sitemap.xml" 200 'xml'
astro=$(curl -sS "$SITE/" | grep -oE '/_astro/[^"]+\.(js|css)' | head -1)
[ -n "$astro" ] && check "$SITE$astro" 200 "$IMMUTABLE"

echo "# Web app"
for p in / /index.html /inventory /item/12 /settings/about; do
  check "$APP$p" 200 "$HTML" "$NOCACHE" "$SEC" "$NOSNIFF" '^permissions-policy: camera=\(self\)' '^referrer-policy: no-referrer$'
done
for p in /sw.js /registerSW.js /theme-init.js; do
  curl -sfI "$APP$p" >/dev/null && check "$APP$p" 200 "$NOCACHE" 'javascript'
done
check "$APP/manifest.webmanifest" 200 "$NOCACHE" '^content-type: application/manifest\+json'
sw=$(curl -sS "$APP/sw.js")
wb=$(printf '%s' "$sw" | grep -oE 'workbox-[a-z0-9]+\.js' | head -1)
[ -n "$wb" ] && check "$APP/$wb" 200 "$NOCACHE"
wasm=$(printf '%s' "$sw" | grep -oE 'assets/[A-Za-z0-9_.-]+\.wasm' | head -1)
if [ -n "$wasm" ]; then check "$APP/$wasm" 200 "$IMMUTABLE" '^content-type: application/wasm$'
else echo "FAIL no .wasm in the sw.js precache list"; fail=1; fi
js=$(printf '%s' "$sw" | grep -oE 'assets/index-[A-Za-z0-9_-]+\.js' | head -1)
[ -n "$js" ] && check "$APP/$js" 200 "$IMMUTABLE"
check "$APP/assets/no-such-file.js" 404 '^cache-control: no-store$'
if [ "$(curl -sS "$APP/" | grep -ic donat)" != 0 ]; then echo "FAIL the app page mentions donations"; fail=1; fi

[ $fail = 0 ] && echo "All checks passed." || echo "Some checks failed."
exit $fail
