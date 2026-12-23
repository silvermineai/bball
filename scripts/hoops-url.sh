#!/bin/bash
# Print this Mac's private Hoops address.
set -euo pipefail
TS="$(command -v tailscale || echo /Applications/Tailscale.app/Contents/MacOS/Tailscale)"
HOST="$("$TS" status --json | /usr/bin/python3 -c 'import json,sys; print(json.load(sys.stdin)["Self"]["DNSName"].rstrip("."))')"
echo "https://$HOST:${HOOPS_PORT:-8444}"
