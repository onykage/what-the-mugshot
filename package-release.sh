#!/usr/bin/env bash
# Collect everything for a release into release/<version>/:
#
#   download-kit/                  what the website zips per request: manifest.json,
#                                  common/ (license notices + source, minus character
#                                  images) and one folder per computer (app + README)
#   web/what-the-mugshot/          the game for a web server, ready to upload
#   web/DEPLOY-NOTES.txt           what the website needs changed to serve it
#   what-the-mugshot-web-<v>.zip   web/ zipped
#
#   ./package-release.sh                          web path /games/what-the-mugshot/
#   ./package-release.sh /some/other/path/        web path of your choosing
#
# Run ./build-apps.sh first so dist/ holds current desktop builds.

set -euo pipefail

cd "$(dirname "$0")"
root="$PWD"

web_path="${1:-/games/what-the-mugshot/}"
case "$web_path" in /*/) ;; *) echo "Web path must start and end with /: $web_path" >&2; exit 1 ;; esac

version="$(grep -o '"version": "[^"]*"' packaging/electron/package.json | head -1 | cut -d'"' -f4)"
app_version="$(grep -o 'APP_VERSION = "[^"]*"' app.js | cut -d'"' -f2)"
if [ "$version" != "$app_version" ]; then
  echo "Version mismatch: package.json says $version, app.js says $app_version" >&2
  exit 1
fi

out="$root/release/$version"
rm -rf "$out"
mkdir -p "$out/web"

# ---- Download kit: the pieces the website zips on request (one zip per computer).
# Layout matches the site's storage/games/<game>/current/ (see lib/game-downloads.ts there):
#   manifest.json, common/ (in every zip), and one folder per package.
kit="$out/download-kit"
src="$kit/common/source"
mkdir -p "$src/assets/characters"
cp index.html styles.css app.js start.sh build-apps.sh package-release.sh deploy-to-site.sh README.md LICENSE NOTICE.md "$src/"
cp -r packaging "$src/"
cp -r assets/fonts assets/brand "$src/assets/"
cp assets/characters/README.md "$src/assets/characters/"
if find "$src" \( -name '*.webp' -o -name '*.jpg' \) -path '*characters*' | grep -q .; then
  echo "Character images leaked into source/" >&2
  exit 1
fi
cp LICENSE "$kit/common/LICENSE.txt"
cp NOTICE.md "$kit/common/"

packages_json=""
# id | folder | file in dist/ | label | detail | README line
while IFS='|' read -r id folder file label detail line; do
  [ -f "dist/$file" ] || { echo "Missing dist/$file: run ./build-apps.sh first" >&2; exit 1; }
  mkdir -p "$kit/$id/$folder"
  cp "dist/$file" "$kit/$id/$folder/"
  case "$file" in *.AppImage) chmod 755 "$kit/$id/$folder/$file" ;; *) chmod 644 "$kit/$id/$folder/$file" ;; esac
  printf '  %s\n' "$line" > "$kit/contents.txt"
  sed -e "s/{{VERSION}}/$version/g" -e "/{{CONTENTS}}/{r $kit/contents.txt" -e "d}" packaging/dist-README.txt > "$kit/$id/README.txt"
  packages_json="$packages_json${packages_json:+,}
    { \"id\": \"$id\", \"label\": \"$label\", \"detail\": \"$detail\" }"
done <<LIST
windows-x64|Windows|WhatTheMugshot-Windows.exe|Windows|64-bit PC|Windows/  WhatTheMugshot-Windows.exe          (Windows 10 or 11, 64-bit)
macos-arm64|macOS|WhatTheMugshot-macOS-arm64.zip|macOS|Apple Silicon (M1 or newer)|macOS/    WhatTheMugshot-macOS-arm64.zip      (Apple Silicon: M1 and newer)
macos-x64|macOS|WhatTheMugshot-macOS-x64.zip|macOS|Intel processor|macOS/    WhatTheMugshot-macOS-x64.zip        (Intel Macs)
linux-x64|Linux|WhatTheMugshot-Linux-x64.AppImage|Linux|64-bit AppImage|Linux/    WhatTheMugshot-Linux-x64.AppImage   (64-bit Linux)
LIST
rm -f "$kit/contents.txt"
printf '{\n  "name": "What the Mugshot",\n  "version": "%s",\n  "packages": [%s\n  ]\n}\n' "$version" "$packages_json" > "$kit/manifest.json"
python3 -m json.tool "$kit/manifest.json" >/dev/null || { echo "Bad manifest.json" >&2; exit 1; }

# ---- Web version: same game, with its address pinned so relative paths work
# with or without a trailing slash on the page URL.
web="$out/web/what-the-mugshot"
mkdir -p "$web/assets/characters"
cp styles.css app.js "$web/"
cp -r assets/fonts assets/brand "$web/assets/"
cp -r assets/characters/web "$web/assets/characters/"
cp LICENSE NOTICE.md "$web/"
sed "s#<head>#<head>\n    <base href=\"$web_path\" />#" index.html > "$web/index.html"
grep -q "<base href=\"$web_path\"" "$web/index.html" || { echo "Failed to set base href" >&2; exit 1; }
# Deployment notes sit beside the game folder, not inside it (public/ is served to visitors).
sed -e "s#{{VERSION}}#$version#g" -e "s#{{WEB_PATH}}#$web_path#g" packaging/web-deploy-notes.txt > "$out/web/DEPLOY-NOTES.txt"
(cd "$out/web" && zip -qr "../what-the-mugshot-web-$version.zip" what-the-mugshot DEPLOY-NOTES.txt)

echo "Release $version in release/$version/:"
(cd "$out" && find . -maxdepth 2 -mindepth 1 \( -type f -o -type d -name what-the-mugshot \) | sort | while read -r f; do
  printf "  %-48s %s\n" "${f#./}" "$(du -sh "$f" | cut -f1)"
done)
echo "Web version expects to live at: $web_path"
echo "Download kit: release/$version/download-kit/ (./deploy-to-site.sh puts it in the site's storage/)."
