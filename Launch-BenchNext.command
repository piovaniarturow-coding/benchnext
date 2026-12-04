#!/bin/sh
set -eu
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  printf '%s\n' 'Install Node.js 22.13 or later, then reopen BenchNext.' >&2
  exit 1
fi
exec node src/server.mjs --open
