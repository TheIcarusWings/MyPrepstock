#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-only
# Fails when a built web app names a MyPrepstock host (ADR-0012 §5). POSIX sh and BusyBox only
# (no `grep --include`), so smoke.sh can run it inside the image:
#   selfhost/test/no-host.sh <dist folder>
# Exit 0: no host named. Exit 1: the files that name one are printed. Exit 2: nothing to check or
# grep failed. An e-mail address (`hello@myprepstock.com`, the Open Food Facts contact) is not a host.
set -u
dir="${1:?usage: no-host.sh <dist folder>}"
files="$(find "$dir" -type f \( -name '*.js' -o -name '*.mjs' -o -name '*.json' -o -name '*.html' -o -name '*.webmanifest' \))"
if [ -z "$files" ]; then
  echo "no JS, JSON or HTML files under $dir"
  exit 2
fi
# A host: myprepstock.com, alone or under a subdomain, not right after an @.
re='(^|[^@a-zA-Z0-9.-])([a-zA-Z0-9-]+[.])*myprepstock[.]com'
# The file list has no spaces (hashed asset names), so word splitting is safe here.
# shellcheck disable=SC2086
grep -lE "$re" $files
status=$?
case "$status" in
  1) exit 0 ;;
  0) echo "the files above name a myprepstock.com host"; exit 1 ;;
  *) echo "grep failed ($status)"; exit 2 ;;
esac
