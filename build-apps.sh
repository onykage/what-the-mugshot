#!/usr/bin/env bash
# Build the desktop apps into dist/:
#
#   WhatTheMugshot-Windows.exe          portable, single file, no console
#   WhatTheMugshot-Linux-x64.AppImage   single file
#   WhatTheMugshot-macOS-x64.zip        Intel Macs  (unsigned)
#   WhatTheMugshot-macOS-arm64.zip      Apple Silicon Macs (unsigned)
#
# Each app carries its own copy of Chromium (Electron), so it doesn't depend
# on WebView2, Edge or any browser on the target machine.
#
#   ./build-apps.sh            all platforms
#   ./build-apps.sh win        just one: win, linux or mac
#
# Needs on this (build) machine: Node/npm and zip. The Windows build uses Wine
# to set the .exe icon. Mac apps get an ad-hoc signature (required on Apple
# Silicon) from rcodesign, which is downloaded into build/ on first use.

set -euo pipefail

cd "$(dirname "$0")"
root="$PWD"
stage="$root/build/electron"

targets=()
for arg in "${@:-win linux mac}"; do
  for t in $arg; do
    case "$t" in
      win) targets+=(--win) ;;
      linux) targets+=(--linux) ;;
      mac) targets+=(--mac) ;;
      *) echo "Unknown platform: $t (use win, linux or mac)" >&2; exit 1 ;;
    esac
  done
done

echo "Staging the game..."
mkdir -p "$stage"
rm -rf "$stage/game" "$stage/icons" "$stage/out"
mkdir -p "$stage/game/assets/characters"
cp packaging/electron/main.js packaging/electron/preload.js packaging/electron/share.js packaging/electron/package.json LICENSE NOTICE.md "$stage/"
cp -r packaging/icons "$stage/icons"
cp index.html styles.css app.js packaging/icons/window-icon.png "$stage/game/"
cp -r assets/fonts assets/brand "$stage/game/assets/"
cp -r assets/characters/web "$stage/game/assets/characters/"

cd "$stage"
if [ ! -d node_modules/electron-builder ] || [ ! -d node_modules/qrcode ]; then
  echo "Installing Electron and dependencies..."
  npm install --no-audit --no-fund --loglevel=error
fi

echo "Building: ${targets[*]}"
npx electron-builder "${targets[@]}" --publish never

mkdir -p "$root/dist"
find out -maxdepth 1 -type f \( -name '*.exe' -o -name '*.AppImage' \) -exec cp {} "$root/dist/" \;

# Mac: ad-hoc sign each app, then zip it with its symlinks intact
# (electron-builder's own zip on Linux copies them, tripling the size).
if [ -d out/mac ] || [ -d out/mac-arm64 ]; then
  rcodesign="$root/build/rcodesign"
  if [ ! -x "$rcodesign" ]; then
    echo "Fetching rcodesign..."
    curl -sSL https://github.com/indygreg/apple-platform-rs/releases/download/apple-codesign/0.29.0/apple-codesign-0.29.0-x86_64-unknown-linux-musl.tar.gz \
      | tar -xz -C "$root/build" --strip-components=1 --wildcards '*/rcodesign'
  fi
  for dir in out/mac out/mac-arm64; do
    [ -d "$dir" ] || continue
    arch=x64; [ "$dir" = out/mac-arm64 ] && arch=arm64
    echo "Signing and zipping macOS $arch..."
    "$rcodesign" sign "$dir/What the Mugshot.app" >/dev/null 2>&1
    cp "$root/packaging/mac-read-me.txt" "$dir/Read me first.txt"
    zipfile="$root/dist/WhatTheMugshot-macOS-$arch.zip"
    rm -f "$zipfile"
    (cd "$dir" && zip -qry "$zipfile" "What the Mugshot.app" "Read me first.txt")
  done
fi
echo
echo "Done:"
ls -lh "$root/dist" | awk 'NR > 1 { print "  " $NF "  (" $5 ")" }'
