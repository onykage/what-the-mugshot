# What the Mugshot

A party game created by Brandan & Katie. This digital version was built by [The Super Geek](https://thesupergeek.com) and Claude, with Chlea as Design Administrator. Licensed GPL-3.0-or-later; see `NOTICE.md` for what the license does and doesn't cover.

A party game played on one shared device. One side describes the suspect on screen, and the other side draws and guesses from that description. Then the device changes hands. Play with 2 players head to head, or with 4 or more in two teams.

It's a static site with no build step and no dependencies. All sounds and music are synthesized in the browser with Web Audio, so there are no audio files.

## Launch

```sh
./start.sh            # serve on port 8080
./start.sh 9000       # use another port
./start.sh --open     # also open it in the default browser
```

It prints two addresses: one for this computer and one for phones or TVs on the same network. Stop it with Ctrl+C. The script needs `python3`, and it tells the browser not to cache anything, so a normal refresh always shows your latest edits.

## Desktop apps

```sh
./build-apps.sh            # Windows, Linux and macOS
./build-apps.sh win        # or just one: win, linux, mac
```

The apps land in `dist/`. Each one carries its own copy of Chromium (via [Electron](https://www.electronjs.org)), so it runs without WebView2, Edge, a browser, Node or internet on the target machine.

| File | Runs on | Notes |
|---|---|---|
| `WhatTheMugshot-Windows.exe` | Windows 10 and 11, 64-bit | One portable file, no install, no console. Settings are saved in a `WhatTheMugshot-data` folder next to it. |
| `WhatTheMugshot-Linux-x64.AppImage` | 64-bit Linux | One file: mark it executable and double-click. |
| `WhatTheMugshot-macOS-arm64.zip` | Apple Silicon Macs (M1 and newer) | Not notarized by Apple; the included "Read me first.txt" explains the first launch. |
| `WhatTheMugshot-macOS-x64.zip` | Intel Macs | Same as above. |

**Play on phones and tablets:** in the desktop app, open Settings and switch on **Share on this network**. It shows a QR code, the link, and the IP address and port (47247 by default). Phones on the same Wi-Fi scan the code or type the link and play the full game in their browser; each device runs its own game. Sharing is off every time the app starts, and it only serves the game's own files. On Windows, allow the app when the firewall asks the first time. Without the desktop app, `./start.sh` does the same job from this folder.

- F11 toggles full screen.
- The Windows `.exe` and the Mac app aren't code-signed, so Windows SmartScreen and macOS Gatekeeper warn on first launch. Removing those warnings needs paid Microsoft and Apple certificates.
- The Windows app doesn't run under Wine 9, because current Chromium needs Windows features Wine hasn't implemented yet. On Linux, use the AppImage instead.
- The build config is in `packaging/electron/`, and the icons are in `packaging/icons/`. All three apps use the What the Mugshot icon (the mugshot silhouette).
- On Linux, the AppImage adds `~/.local/share/applications/what-the-mugshot.desktop` and a matching icon when it starts, so the taskbar and app menu show its name and icon. Delete those two files to undo it.
- Building needs Node/npm and zip here. Wine is used only to put the icon on the `.exe`. Mac apps get an ad-hoc signature from `rcodesign`, which the script downloads on first use.

## Release

### itch.io web upload

For a free itch.io page with optional donations, build the itch-specific HTML5
ZIP:

```sh
./package-itch.sh
```

Upload `release/itch/what-the-mugshot-itch-web-<version>.zip` as an HTML5
project. This ZIP keeps paths relative to `index.html`; do not use the web ZIP
from `release/<version>/`, because that one is built for the website path on
thesupergeek.com.

```sh
./build-apps.sh          # desktop apps into dist/
./package-release.sh     # everything into release/<version>/
```

`release/<version>/` holds:

- `download-kit/`: the pieces the website zips on request, one zip per computer (Windows, macOS Apple Silicon, macOS Intel, Linux). `manifest.json` lists the packages; `common/` (license notices and the source without character images) goes in every zip; each package folder holds that app and its `README.txt`.
- `web/what-the-mugshot/` and `what-the-mugshot-web-<version>.zip`: the game for a web server, set up to live at `https://thesupergeek.com/games/what-the-mugshot`. It needs no server-side code; any static hosting works. For a different address, pass it as `./package-release.sh /other/path/`.
- `web/DEPLOY-NOTES.txt`: what the website needs changed to serve it. Keep it out of the public folder.

On thesupergeek.com, the web version shows a **Download** button in the top bar on computers only; phones and tablets never see it. It lists the packages from `/api/games/what-the-mugshot/downloads`, and the site builds the chosen zip on the fly and streams it (`app/api/games/[game]/downloads/` and `lib/zip-stream.ts` in the site project). The desktop apps never show the button.

### Updating the site

```sh
./deploy-to-site.sh
```

This packages the release and syncs the thesupergeek.com project: the game files into `public/games/what-the-mugshot/`, and the download kit into `storage/games/what-the-mugshot/current/`. `storage/` is gitignored, so on the live server the kit is copied there separately. Make changes here, not in the site's copy. If the site's copy was edited directly, the script stops and lists the changed files, so they can be brought back here first (`--force` overwrites anyway). It records what it deployed in `.deployed-from-mugshot` in that folder. Set `SITE_DIR` if the site project lives elsewhere.

### Putting it on thesupergeek.com (Next.js)

1. Copy `release/<version>/web/what-the-mugshot` to `public/games/what-the-mugshot` in the site.
2. In `proxy.ts`, add `"/games"` to `publicPaths`, or visitors get sent to the login page.
3. In `next.config.mjs`, serve the folder's `index.html` at the page address:

   ```js
   async rewrites() {
     return [{ source: "/games/what-the-mugshot", destination: "/games/what-the-mugshot/index.html" }]
   },
   ```

The web bundle pins its file paths to `/games/what-the-mugshot/` with a `<base>` tag, so the address works with or without a trailing slash. It fits the site's existing Content-Security-Policy as is.

## How a game runs

1. **Setup.** Set **Players** to **2** or **4+**. Pick the characters in the pool; the faces show by default, and "Hide faces" turns them to card backs. Set the number of suspects (always even, default 6) and the minutes per round (default 5). "Shuffle the pool" picks a new random pool of the same size.
2. **Lineup draw.** A start jingle plays. The pool cards flip face down and scramble, then a spotlight hops across them and books each suspect. The picked card swells toward the middle of the screen and shrinks away to nothing. A status box over the left panel counts the picks and offers "Skip the lineup".
   - **Blind draw on** (the default): the picks stay face down, so nobody knows who's coming.
   - **Blind draw off**: each pick flips over and shows the character's name before it flies out.
3. **Round start.** The game names who describes (they hold the device) and tells the other side to look away.
   - **4+ players:** it picks at random whether player 1 or player 2 on the guessing team draws. The drawer is shown in yellow, and the other player guesses.
   - **2 players:** Player 1 and Player 2 take turns. The one not describing draws and guesses.
4. **Round.** The describers see the suspect on the lineup wall, the banned words and the timer. Countdown music plays. In the last 10 seconds the music speeds up, the clock ticks and the siren lights come on. "Team X guessed it" gives the guessing team a point. When time runs out, a buzzer sounds and nobody scores.
5. **Swap.** The device passes to the other team, and the teams swap jobs every round.
6. **Winner.** After the last suspect, the final scores and the full lineup are shown, with who scored on each suspect and how long each guess took.

### Ties

The game times every correct guess, from the suspect appearing to "guessed it" being tapped (paused time doesn't count). If the points are tied, the side with the shorter total guessing time wins. Skipped rounds and rounds where time ran out add zero time. If the totals are equal too, it stays a tie.

### Rules for describers

- Describe the suspect as accurately as you can: hair, face, expression, clothes, build.
- Don't say any colors.
- Don't say where to find them: no show, movie or game.
- Don't say any of the suspect's banned words. The game lists them on screen: the words in the name, where the character comes from, and the details that would give them away, like "suit" or "dog". The lists are in `app.js` (`taboo`).
- It's the other team's point on the line, but you still have to describe them accurately.

"How to play" in the top bar shows these rules on any screen, for whichever player count is selected. If it's opened during a round, the timer pauses.

### Controls

- Space pauses and resumes a round.
- "End game", or tapping the game's name in the top bar, asks before ending a game in progress.
- **Settings** (top bar) has a volume slider and an on/off switch each for Master, Music and Sound effects, plus an About tab with the credits. The speaker icon beside it mutes or unmutes everything. Opening Settings mid-round pauses the timer.
- The player count, sound levels and Blind draw are remembered per browser.
- The Super Geek glasses in the bottom-left corner link to https://thesupergeek.com.

## Tuning

These settings are near the top of `app.js`:

- `LINEUP_SPEED` sets how fast the lineup draw runs. It's 3, meaning three times the original speed.
- `PORTRAIT_VERSION`: increase it after replacing any character image, so browsers load the new file.
- `taboo` holds the banned words for each character.
- `APP_VERSION` is the version shown in About. Keep it the same as `version` in `packaging/electron/package.json`.

## Files

- `index.html`, `styles.css`, `app.js`: the whole game.
- `start.sh`: the launch script.
- `build-apps.sh`, `package-release.sh`, `deploy-to-site.sh`, `packaging/`: the desktop builds and release packaging. `packaging/electron/share.js` is the network sharing server.
- `LICENSE`, `NOTICE.md`: GPL-3.0-or-later, and what it does and doesn't cover.
- `assets/fonts/`: the two fonts, bundled so nothing loads from the internet (both SIL Open Font License).
- `assets/characters/`: the character art. See [`assets/characters/README.md`](assets/characters/README.md). The art belongs to its owners, so the source repo and source downloads don't include it: put your own cutouts in `assets/characters/web/`, or play without them and the game shows each character's initials.
