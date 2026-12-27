#!/usr/bin/env bash
# Deploys ./dist without risking the live site.
#   blue  = the version that is live now
#   green = the new version, tested on its own address first
#   red   = a green that failed; it never stays live
#
# Test green only:  blue-green-deploy.sh <green-branch>
# Test, then go live: blue-green-deploy.sh <green-branch> <live-branch> <live-url>
#
# Needs CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID and PAGES_PROJECT.
set -euo pipefail

GREEN_BRANCH="$1"
LIVE_BRANCH="${2:-}"
LIVE_URL="${3:-}"
SCRIPTS="$(cd "$(dirname "$0")" && pwd)"
COMMIT="$(git rev-parse HEAD)"

report() {
  echo "$1"
  echo "$1" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
}

# The time limits turn a stuck deploy red instead of leaving it hanging.
deploy() {
  timeout 300 npx --yes wrangler@3.90.0 pages deploy dist \
    --project-name="$PAGES_PROJECT" --branch="$1" \
    --commit-hash="$COMMIT" --commit-dirty=true
}
smoke_test() {
  timeout 360 node "$SCRIPTS/smoke-test.mjs" "$1" "$COMMIT" dist
}
branch_tip() {
  git ls-remote origin "refs/heads/$LIVE_BRANCH" | cut -f1
}

echo "::group::Deploy green"
LOG="$(mktemp)"
deploy "$GREEN_BRANCH" | tee "$LOG" || {
  report "🔴 Red: green could not be deployed. The live site was not touched."
  exit 1
}
echo "::endgroup::"
# Each upload has its own address, so two deploys can never test each other.
GREEN_URL="$(grep -oE 'https://[0-9a-f]+\.[a-z0-9-]+\.pages\.dev' "$LOG" | head -n 1 || true)"
GREEN_URL="${GREEN_URL:-https://$GREEN_BRANCH.$PAGES_PROJECT.pages.dev}"

if ! smoke_test "$GREEN_URL"; then
  report "🔴 Red: $GREEN_URL failed its tests. The live site was not touched."
  exit 1
fi
report "🟢 Green passed: $GREEN_URL"
[ -n "$LIVE_BRANCH" ] || exit 0

# Approving an old run late must not replace a newer version.
TIP="$(branch_tip)"
[ -n "$TIP" ] || { echo "::error::Could not read $LIVE_BRANCH"; exit 1; }
if [ "$TIP" != "$COMMIT" ]; then
  report "⏭️ Skipped: a newer version has been merged into $LIVE_BRANCH."
  exit 0
fi

# Cloudflare can only roll back production.
BLUE=""
if [ "$LIVE_BRANCH" = "main" ]; then
  BLUE="$(node "$SCRIPTS/pages-production.mjs" current)"
fi

if deploy "$LIVE_BRANCH" && smoke_test "$LIVE_URL"; then
  report "🔵 Live: $LIVE_URL now serves ${COMMIT:0:7}."
  exit 0
fi

# If the branch can't be read now, still roll back: that is the safe choice.
TIP="$(branch_tip || true)"
if [ -z "$BLUE" ]; then
  report "🔴 Red: $LIVE_URL failed after the switch. Merge a fix to replace it."
elif [ "${TIP:-$COMMIT}" != "$COMMIT" ]; then
  report "🔴 Red: this version failed, but a newer one is already deploying."
elif node "$SCRIPTS/pages-production.mjs" rollback "$BLUE"; then
  report "🔴 Red: the new version failed. $LIVE_URL is back on the previous version."
else
  report "🔴 Red: the new version failed and the rollback did too. Check $LIVE_URL now."
fi
exit 1
