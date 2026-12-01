#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-only
# Smoke test for the self-hosted image. Runs it as the platforms do (read-only root filesystem,
# tmpfs /tmp, no capabilities, non-root) and checks headers, routing, MIME types and health.
#   selfhost/test/smoke.sh [image]   (default: myprepstock:test)
set -eu

IMAGE="${1:-myprepstock:test}"
PORT="${PORT:-18080}"
NAME="mps-smoke-$$"
BASE="http://127.0.0.1:${PORT}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
fail=0

cleanup() { docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT

docker run -d --name "$NAME" -p "127.0.0.1:${PORT}:8080" \
  --read-only --tmpfs /tmp:rw,size=16m --cap-drop ALL --security-opt no-new-privileges \
  "$IMAGE" >/dev/null

i=0
until [ "$(docker inspect -f '{{.State.Health.Status}}' "$NAME")" = healthy ]; do
  i=$((i + 1))
  if [ "$i" -gt 30 ]; then echo "FAIL container never became healthy"; docker logs "$NAME"; exit 1; fi
  sleep 1
done
echo "ok   healthy"

check() { # description, command that must succeed
  if eval "$2" >/dev/null 2>&1; then echo "ok   $1"; else echo "FAIL $1"; fail=1; fi
}
hdr() { curl -fsS -o /dev/null -D - "$BASE$1" | tr -d '\r'; }

check "runs as non-root" "[ \"\$(docker exec $NAME id -u)\" != 0 ]"
check "/ is 200" "curl -fsS -o /dev/null $BASE/"
check "/ revalidates" "hdr / | grep -qi '^cache-control: public, max-age=0, must-revalidate'"
check "client route falls back to the shell" "curl -fsS $BASE/inventory/abc | grep -qi '<div id=\"root\"\\|<html'"
check "missing file is 404" "[ \$(curl -s -o /dev/null -w '%{http_code}' $BASE/nope.js) = 404 ]"
check "missing asset is 404" "[ \$(curl -s -o /dev/null -w '%{http_code}' $BASE/assets/nope) = 404 ]"
check "sw.js revalidates" "hdr /sw.js | grep -qi '^cache-control: public, max-age=0, must-revalidate'"
check "manifest type and revalidate" "hdr /manifest.webmanifest | grep -qi '^content-type: application/manifest+json' && hdr /manifest.webmanifest | grep -qi 'must-revalidate'"
check "nosniff" "hdr / | grep -qi '^x-content-type-options: nosniff'"
check "referrer policy" "hdr / | grep -qi '^referrer-policy: no-referrer'"
check "camera allowed for self" "hdr / | grep -qi '^permissions-policy: camera=(self)'"
check "no server version" "! hdr / | grep -qi '^server: nginx/'"

WASM="$(docker exec "$NAME" sh -c 'cd /usr/share/nginx/html && ls assets/*.wasm | head -1')"
check "scanner wasm present ($WASM)" "[ -n '$WASM' ]"
check "wasm MIME and immutable" "hdr /$WASM | grep -qi '^content-type: application/wasm' && hdr /$WASM | grep -qi 'immutable'"
check "wasm keeps security headers" "hdr /$WASM | grep -qi '^content-security-policy:'"

# The CSP must equal the one in app/vercel.json (architecture §15.2).
want="$(node -e "const v=require('$ROOT/app/vercel.json');const h=v.headers.find(x=>x.source==='/(.*)').headers.find(x=>x.key==='Content-Security-Policy');process.stdout.write(h.value)")"
got="$(hdr / | sed -n 's/^[Cc]ontent-[Ss]ecurity-[Pp]olicy: //p')"
check "CSP equals app/vercel.json" "[ \"\$got\" = \"\$want\" ]"

# No MyPrepstock host is named in the app (ADR-0012 §5): no request to our servers and no
# app.myprepstock.com in the privacy texts. The image is BusyBox: its grep has no --include, so
# selfhost/test/no-host.sh lists the files with find, and only grep's "no match" (exit 1) passes;
# a hit (0) or an error (2) fails. The contact address in the Open Food Facts User-Agent
# (hello@…) is not a host and is allowed.
if hits="$(docker exec -i "$NAME" sh -s /usr/share/nginx/html < "$ROOT/selfhost/test/no-host.sh" 2>&1)"; then
  echo "ok   no myprepstock.com host in the built JS, JSON or HTML"
else
  echo "FAIL no myprepstock.com host in the built JS, JSON or HTML"
  printf '%s\n' "$hits" | sed 's/^/     /'
  fail=1
fi

check "root filesystem is read-only" "! docker exec $NAME touch /usr/share/nginx/html/x"

if [ "$fail" -ne 0 ]; then echo "SMOKE TEST FAILED"; exit 1; fi
echo "all checks passed"
