#!/bin/bash
# Save school logos and player photos ahead of time so pages open with every image ready.
# Safe to run again: images already on disk are served from there.
set -euo pipefail
cd "$(dirname "$0")/.."
DB=data/hoops.sqlite3
{
  sqlite3 "$DB" "SELECT 'logo/'||id FROM teams UNION ALL SELECT 'dark/'||id FROM teams UNION ALL SELECT 'big/'||id FROM teams WHERE div>0"
  sqlite3 "$DB" "SELECT 'face/'||id FROM players ORDER BY ovr DESC"
} | nice -n 10 xargs -P 6 -I{} curl -s -o /dev/null "http://127.0.0.1:3311/img/{}"
du -sh data/img
