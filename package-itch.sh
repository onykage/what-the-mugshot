#!/usr/bin/env bash
# Build the web upload for an itch.io HTML5 project.
#
# Unlike package-release.sh, this leaves asset paths relative to index.html;
# itch.io serves the game from its own iframe path, not from our website path.

set -euo pipefail

cd "$(dirname "$0")"
root="$PWD"
version="$(grep -o 'APP_VERSION = "[^"]*"' app.js | cut -d'"' -f2)"
out="$root/release/itch"
stage="$out/what-the-mugshot"
zipfile="$out/what-the-mugshot-itch-web-$version.zip"

rm -rf "$stage" "$zipfile"
mkdir -p "$stage/assets/characters"

cp index.html styles.css app.js LICENSE NOTICE.md "$stage/"
cp -r assets/fonts assets/brand "$stage/assets/"
cp -r assets/characters/web "$stage/assets/characters/"

(cd "$out" && zip -qr "$(basename "$zipfile")" "what-the-mugshot")

echo "Created $zipfile"
du -h "$zipfile"
