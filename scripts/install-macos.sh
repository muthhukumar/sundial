#!/usr/bin/env bash
# Build the release .app, sign it with the shared "Local Code Signing" cert, install to /Applications.
# Usage: ./scripts/install-macos.sh ["App Name"]   (default: productName from tauri.conf.json)
set -euo pipefail

cd "$(dirname "$0")/.."

IDENTITY="Local Code Signing"

NAME="${1:-}"
if [ -z "$NAME" ]; then
  NAME="$(python3 -c 'import json;print(json.load(open("src-tauri/tauri.conf.json"))["productName"])')"
fi

BUNDLE="src-tauri/target/release/bundle/macos/${NAME}.app"

if security find-identity -p codesigning 2>/dev/null | grep -q "$IDENTITY"; then
  export APPLE_SIGNING_IDENTITY="$IDENTITY"
else
  echo "warning: '$IDENTITY' certificate not found — signing ad-hoc." >&2
  echo "         Run ~/.claude/skills/install-mac-app/create-signing-cert.sh once to fix it." >&2
  export APPLE_SIGNING_IDENTITY="-"
fi

npm run app

if [ ! -d "$BUNDLE" ]; then
  echo "build did not produce $BUNDLE — check productName in src-tauri/tauri.conf.json" >&2
  exit 1
fi

BUNDLE_ID="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$BUNDLE/Contents/Info.plist")"
EXEC="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$BUNDLE/Contents/Info.plist")"

pkill -x "$EXEC" 2>/dev/null || true
# Let the old instance exit before relaunching (avoids LaunchServices error -600).
for _ in 1 2 3 4 5 6 7 8 9 10; do pgrep -x "$EXEC" >/dev/null || break; sleep 0.3; done
rm -rf "/Applications/${NAME}.app"
cp -R "$BUNDLE" "/Applications/${NAME}.app"
open "/Applications/${NAME}.app"

echo "Installed /Applications/${NAME}.app (${BUNDLE_ID}, exec ${EXEC}), signed with: ${APPLE_SIGNING_IDENTITY}"
