#!/bin/bash
# Keep Hoops running on this Mac and reachable over Tailscale. Safe to run again.
#   scripts/install-mac.sh            build, start at login, refresh every 3 hours
#   scripts/install-mac.sh uninstall  undo all of it
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
AGENTS="$HOME/Library/LaunchAgents"
LOGS="$ROOT/.local/hoops/logs"
PORT="${HOOPS_PORT:-8444}"
TS="$(command -v tailscale || echo /Applications/Tailscale.app/Contents/MacOS/Tailscale)"
DOMAIN="gui/$(id -u)"

stop() { launchctl bootout "$DOMAIN/$1" 2>/dev/null || true; }

if [ "${1:-}" = uninstall ]; then
  for name in web refresh; do
    stop "ai.silvermine.hoops.$name"
    rm -f "$AGENTS/ai.silvermine.hoops.$name.plist"
  done
  "$TS" serve --https="$PORT" off
  exit
fi

mkdir -p "$LOGS" "$AGENTS"
NODE="$(command -v node)"
[ -d "$ROOT/web/node_modules" ] || (cd "$ROOT/web" && npm ci)
[ -f "$ROOT/data/hoops.sqlite3" ] || (cd "$ROOT" && .venv/bin/python -W ignore -m hoops refresh)
(cd "$ROOT/web" && npm run build)

agent() { # name, working directory, extra keys, program arguments...
  local label="ai.silvermine.hoops.$1" dir="$2" extra="$3" args=""
  local plist="$AGENTS/$label.plist"
  shift 3
  for a in "$@"; do args="$args<string>$a</string>"; done
  cat > "$plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$label</string>
  <key>ProgramArguments</key><array>$args</array>
  <key>WorkingDirectory</key><string>$dir</string>
  <key>StandardOutPath</key><string>$LOGS/$label.log</string>
  <key>StandardErrorPath</key><string>$LOGS/$label.log</string>
  <key>RunAtLoad</key><true/>
  $extra
</dict></plist>
PLIST
  plutil -lint -s "$plist"
  stop "$label"
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    launchctl bootstrap "$DOMAIN" "$plist" 2>/dev/null && return
    sleep 1 # launchd needs a moment to let go of the old copy
  done
  echo "Could not start $label" >&2
  return 1
}

agent web "$ROOT/web" "<key>KeepAlive</key><true/><key>ThrottleInterval</key><integer>10</integer>" \
  "$NODE" "$ROOT/web/node_modules/next/dist/bin/next" start -H 127.0.0.1 -p 3311
agent refresh "$ROOT" "<key>StartInterval</key><integer>10800</integer><key>Nice</key><integer>10</integer><key>EnvironmentVariables</key><dict><key>OMP_NUM_THREADS</key><string>4</string><key>POLARS_MAX_THREADS</key><string>4</string></dict>" \
  "$ROOT/.venv/bin/python" -W ignore -m hoops refresh

"$TS" serve --bg --https="$PORT" http://127.0.0.1:3311 >/dev/null
nohup "$ROOT/scripts/warm-images.sh" >"$LOGS/images.log" 2>&1 &
echo "Hoops: $("$ROOT/scripts/hoops-url.sh")"
