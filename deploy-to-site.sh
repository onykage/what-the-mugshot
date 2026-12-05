#!/usr/bin/env bash
# Update the copy of the game inside the thesupergeek.com project from this folder.
#
#   ./deploy-to-site.sh            package, then sync the game files (public/) and the
#                                  download kit (storage/, zipped per request by the site)
#   ./deploy-to-site.sh --force    overwrite even if the site copy was edited there
#
# The site's copy should only change through this script. If someone edited it
# directly, the script stops and lists what differs, so those edits can be
# brought back here first instead of being overwritten.
#
# Needs dist/ to hold current desktop builds (./build-apps.sh) for the downloads.

set -euo pipefail

cd "$(dirname "$0")"
root="$PWD"
site="${SITE_DIR:-$HOME/projects/thesupergeek.com}"
target="$site/public/games/what-the-mugshot"
force=false
[ "${1:-}" = "--force" ] && force=true

[ -d "$site/public" ] || { echo "Site project not found at $site (set SITE_DIR)" >&2; exit 1; }

./package-release.sh >/dev/null
version="$(grep -o 'APP_VERSION = "[^"]*"' app.js | cut -d'"' -f2)"
build="$root/release/$version/web/what-the-mugshot"
kit="$root/release/$version/download-kit"
storage="$site/storage/games/what-the-mugshot/current"

# Direct edits on the site show up as differences in the files this project owns,
# measured against the last deploy (recorded below).
stamp="$target/.deployed-from-mugshot"
if [ -d "$target" ] && ! $force; then
  if [ -f "$stamp" ]; then
    edited="$(cd "$target" && sha256sum -c --quiet "$stamp" 2>/dev/null | cut -d: -f1 || true)"
  else
    edited="$(diff -rq --exclude=downloads --exclude=.deployed-from-mugshot "$build" "$target" 2>/dev/null | grep -v "^Only in $build" | sed "s#^Files $build/##; s# and .*##" || true)"
  fi
  if [ -n "$edited" ]; then
    echo "The site's copy has changes that didn't come from this project:" >&2
    echo "$edited" | sed 's/^/  /' >&2
    echo "Bring them into this project first, or run with --force to overwrite." >&2
    exit 1
  fi
fi

mkdir -p "$target" "$storage"
rsync -a --delete --exclude=downloads/ --exclude=.deployed-from-mugshot "$build/" "$target/"
rsync -a --delete "$kit/" "$storage/"
# Pre-made zips from before the site zipped on request: no longer used.
if [ -d "$target/downloads" ]; then
  find "$target/downloads" -maxdepth 1 -name 'what-the-mugshot-*.zip' -delete
  rmdir "$target/downloads" 2>/dev/null || true
fi
(cd "$target" && find . -type f ! -path './downloads/*' ! -name .deployed-from-mugshot -print0 | sort -z | xargs -0 sha256sum > .deployed-from-mugshot)

echo "Site updated to What the Mugshot $version:"
echo "  $target"
echo "  download kit: $storage"
echo "Commit or deploy the site as usual. storage/ is gitignored, so copy the"
echo "download kit to the server's storage/games/what-the-mugshot/current/ separately."
