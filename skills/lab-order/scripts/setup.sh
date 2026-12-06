#!/usr/bin/env bash
# Get the lab-order skill ready on this computer. Safe to run every time.
#
# Usage:  bash scripts/setup.sh [working-folder]
#
# 1. Checks Node.js 22 or newer.
# 2. Installs and builds the `lab` command inside this skill's app/ folder (first run only; needs internet).
# 3. Creates the working folder (default ~/lab-orders) from starter/, without overwriting anything
#    already there. Lists, prices, preferences and supplier settings live in the working folder,
#    so they survive an update of the skill.
#
# Prints READY and the two paths the skill needs, or NOT READY with the fix. Never uses sudo.
set -u

SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP="$SKILL_DIR/app"
WORK="${1:-${LAB_ROOT:-$HOME/lab-orders}}"

fail() { echo "NOT READY: $1"; echo "fix: $2"; exit 1; }

command -v node >/dev/null 2>&1 || fail "Node.js is not installed" "install Node.js 22 or newer from https://nodejs.org"
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 22 ] || fail "Node.js $(node -v) is too old" "install Node.js 22 or newer from https://nodejs.org"
command -v npm >/dev/null 2>&1 || fail "npm is not installed" "reinstall Node.js from https://nodejs.org (npm comes with it)"

if [ ! -f "$APP/packages/cli/dist/main.js" ]; then
  echo "First run: installing and building the lab command (a minute or two)..."
  (cd "$APP" && npm ci --no-audit --no-fund >/dev/null 2>"$APP/setup-error.log" && npm run build >/dev/null 2>>"$APP/setup-error.log") \
    || fail "the lab command could not be installed" "check the internet connection, then read $APP/setup-error.log"
  rm -f "$APP/setup-error.log"
fi

mkdir -p "$WORK/lists" "$WORK/data/replies" "$WORK/data/summaries" || fail "cannot create $WORK" "choose another folder: bash scripts/setup.sh <folder>"
cp -rn "$SKILL_DIR/starter/." "$WORK/" 2>/dev/null

(cd "$WORK" && node "$APP/packages/cli/dist/main.js" lists >/dev/null 2>"$WORK/data/setup-error.log") \
  || fail "the lab command does not run" "read $WORK/data/setup-error.log"
rm -f "$WORK/data/setup-error.log"

echo "READY"
echo "working folder: $WORK"
echo "lab command: node $APP/packages/cli/dist/main.js"
if grep -q '\[Science prep room, your school' "$WORK/config/finance-layout.yaml" 2>/dev/null; then
  echo "note: the delivery address is not set yet (config/finance-layout.yaml in the working folder)"
fi
