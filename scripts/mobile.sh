#!/bin/bash
# Open the phone app in Expo Go: run this, then scan the code with your phone.
# The phone must be on Tailscale. Extra arguments go to `expo start`.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
URL="$("$ROOT/scripts/hoops-url.sh")"
export EXPO_PUBLIC_HOOPS_URL="$URL"
HOST="${URL#https://}"
export REACT_NATIVE_PACKAGER_HOSTNAME="${HOST%%:*}"
cd "$ROOT/mobile"
[ -d node_modules ] || npm ci
exec npx expo start "$@"
