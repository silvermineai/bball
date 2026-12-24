#!/bin/bash
# Rebuild the site and restart it under launchd.
set -euo pipefail
cd "$(dirname "$0")/../web"
nice -n 5 npm run build >/dev/null
launchctl kickstart -k "gui/$(id -u)/ai.silvermine.hoops.web"
for _ in $(seq 40); do curl -fs -o /dev/null http://127.0.0.1:3311/ && exit 0; sleep 0.5; done
echo "The site did not come back up; see .local/hoops/logs" >&2; exit 1
