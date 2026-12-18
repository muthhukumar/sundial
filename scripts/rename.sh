#!/usr/bin/env bash
# Rename the template: product name, bundle identifier, crate name.
# Usage: ./scripts/rename.sh "App Name" <bundleId> [crate-name]
#   e.g. ./scripts/rename.sh "Cairn" dev.cairn.desktop cairn
set -euo pipefail

NAME="${1:-}"
BUNDLE_ID="${2:-}"
CRATE="${3:-}"

if [ -z "$NAME" ] || [ -z "$BUNDLE_ID" ]; then
  echo "usage: $0 \"<App Name>\" <bundleId> [crate-name]   e.g. $0 \"Cairn\" dev.cairn.desktop cairn" >&2
  exit 1
fi

if [ -z "$CRATE" ]; then
  CRATE="$(printf '%s' "$NAME" | tr '[:upper:]' '[:lower:]' | tr -cd 'a-z0-9')"
  [ -n "$CRATE" ] || CRATE="app"
fi

if ! printf '%s' "$CRATE" | grep -Eq '^[a-z][a-z0-9_-]*$'; then
  echo "crate name must be lowercase letters, digits, - or _ and start with a letter" >&2
  exit 1
fi

if ! printf '%s' "$BUNDLE_ID" | grep -Eq '^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$'; then
  echo "bundleId must look like dev.example.app (lowercase, dots)" >&2
  exit 1
fi

cd "$(dirname "$0")/.."

# tauri.conf.json: product name, bundle id, window title, window label stays "main".
python3 - "$NAME" "$BUNDLE_ID" <<'PY'
import json, sys
name, bundle_id = sys.argv[1], sys.argv[2]
path = "src-tauri/tauri.conf.json"
conf = json.load(open(path))
conf["productName"] = name
conf["identifier"] = bundle_id
for window in conf.get("app", {}).get("windows", []):
    if window.get("label") == "main":
        window["title"] = name
open(path, "w").write(json.dumps(conf, indent=2) + "\n")
PY

# Cargo package name (binary/app name used by the bundle and pkill).
python3 - "$CRATE" <<'PY'
import re, sys
crate = sys.argv[1]
path = "src-tauri/Cargo.toml"
text = open(path).read()
text = re.sub(r'(?m)^name = ".*"$', f'name = "{crate}"', text, count=1)
open(path, "w").write(text)
PY

# npm package name and page title.
python3 - "$CRATE" "$NAME" <<'PY'
import html, json, re, sys
crate, name = sys.argv[1], sys.argv[2]
path = "package.json"
pkg = json.load(open(path))
pkg["name"] = crate
open(path, "w").write(json.dumps(pkg, indent=2) + "\n")
page = open("index.html").read()
page = re.sub(r"<title>.*?</title>", lambda m: f"<title>{html.escape(name)}</title>", page, count=1)
open("index.html", "w").write(page)
PY

echo "Renamed to ${NAME} (${BUNDLE_ID}, crate ${CRATE})."
echo "Next: npm install && npm run tauri dev"
