WHAT THE MUGSHOT {{VERSION}}
A describe, draw and guess party game.

Created by Brandan & Katie.
Digital version built by The Super Geek and Claude. Design Administrator: Chlea.
https://thesupergeek.com
Play in your browser: https://thesupergeek.com/games/what-the-mugshot


WHAT'S IN THIS DOWNLOAD
-----------------------

{{CONTENTS}}
  source/   The source code (see "Source code" below)
  README.txt, LICENSE.txt, NOTICE.md

The app is the whole game in one file. Nothing to install, and no internet
needed to play. Other computers have their own downloads at
https://thesupergeek.com/games/what-the-mugshot


RUNNING IT
----------

Windows 10 or 11 (64-bit)
  Double-click WhatTheMugshot-Windows.exe.
  The first time, Windows may say it protected your PC: click "More info",
  then "Run anyway". Your settings are saved in a "WhatTheMugshot-data"
  folder next to the .exe, so the game carries them on a USB stick.

Linux (64-bit)
  Make the AppImage executable (right-click > Properties > Permissions, or
  run: chmod +x WhatTheMugshot-Linux-x64.AppImage), then double-click it.
  It adds itself to your app menu the first time it runs.

macOS
  Unzip the file for your Mac, move "What the Mugshot" to Applications,
  then right-click it and choose Open the first time. If macOS says the app
  is damaged, open Terminal and run:
    xattr -cr "/Applications/What the Mugshot.app"
  then open it again.

F11 toggles full screen (handy on a TV).


HOW TO PLAY
-----------

Players: 2, or 4 and up in two teams.

  4+ players: one team looks at the screen and describes the suspect. On the
  other team, one player draws what they hear and the other guesses who it is.
  2 players: one describes, the other draws and guesses.

  A correct guess before time runs out scores a point for the guessers. When
  time runs out, a buzzer sounds and nobody scores. Pass the device and swap
  jobs every round. Most points wins.

  Ties: the side whose correct guesses took the least total time wins.
  Skipped rounds and rounds where time ran out add no time.

When you describe, don't say any colors, where to find the character (no
show, movie or game), or any of the banned words the game lists on screen.

"How to play" in the game has the full rules.


PLAY ON PHONES AND TABLETS
--------------------------

In the app, open Settings and switch on "Share on this network". Phones and
tablets on the same Wi-Fi scan the QR code (or type the link) and play in
their browser. On Windows, allow the app through the firewall when asked.
Sharing turns off when you close the app.


SOURCE CODE
-----------

The source/ folder is the complete source of this version, minus the
character images (they belong to their owners and aren't part of the open
license). Without them, the game shows each character's initials instead.
source/assets/characters/README.md explains how to add your own images.

  source/start.sh           run the web version locally (needs Python 3)
  source/build-apps.sh      build the desktop apps (needs Node.js)
  source/README.md          the developer notes


LICENSE
-------

The digital version of What the Mugshot is free software under the GNU
General Public License, version 3 or later (LICENSE.txt). The game itself was
created by Brandan & Katie. Character names and images belong to their
respective owners and aren't covered by that license; the fonts are under the
SIL Open Font License. NOTICE.md has the details.
