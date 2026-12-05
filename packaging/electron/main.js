// Desktop shell for What the Mugshot: one window running the game from local files.
// Copyright (C) 2026 The Super Geek — https://thesupergeek.com — GPL-3.0-or-later (see LICENSE).
const { app, BrowserWindow, Menu, clipboard, ipcMain, nativeImage, shell } = require("electron");
const fs = require("fs");
const os = require("os");
const path = require("path");
const share = require("./share");

const gameDir = path.join(__dirname, "game");
// Read through Electron's archive support: a plain file path inside app.asar
// doesn't load as a window icon.
const iconPng = fs.readFileSync(path.join(gameDir, "window-icon.png"));

// Linux AppImage: register a desktop entry and icon in the user's home so taskbars
// (Cinnamon, GNOME, KDE) show the game's name and icon. Rewritten each launch so
// it follows the AppImage if it moves. Delete the two files to undo.
function integrateAppImage() {
  const appImage = process.env.APPIMAGE;
  if (process.platform !== "linux" || !appImage) return;
  try {
    const share = process.env.XDG_DATA_HOME || path.join(os.homedir(), ".local", "share");
    const iconDir = path.join(share, "icons", "hicolor", "512x512", "apps");
    const appsDir = path.join(share, "applications");
    fs.mkdirSync(iconDir, { recursive: true });
    fs.mkdirSync(appsDir, { recursive: true });
    const iconFile = path.join(iconDir, "what-the-mugshot.png");
    fs.writeFileSync(iconFile, iconPng);
    const quoted = `"${appImage.replace(/(["`$\\])/g, "\\$1")}"`;
    fs.writeFileSync(path.join(appsDir, "what-the-mugshot.desktop"), [
      "[Desktop Entry]",
      "Type=Application",
      "Name=What the Mugshot",
      "Comment=Describe, draw and guess party game",
      `Exec=${quoted} %U`,
      `Icon=${iconFile}`,
      "Terminal=false",
      "Categories=Game;",
      "StartupWMClass=what-the-mugshot",
      ""
    ].join("\n"));
  } catch { /* read-only home or similar: the game still runs */ }
}

// The Windows portable build keeps its settings next to the .exe when it can,
// so a USB stick carries them along. Read-only media falls back to the default.
const portableDir = process.env.PORTABLE_EXECUTABLE_DIR;
if (portableDir) {
  const dataDir = path.join(portableDir, "WhatTheMugshot-data");
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.accessSync(dataDir, fs.constants.W_OK);
    app.setPath("userData", dataDir);
  } catch { /* not writable: keep the default location */ }
}

if (!app.requestSingleInstanceLock()) app.quit();

Menu.setApplicationMenu(null);

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 420,
    minHeight: 560,
    show: false,
    title: "What the Mugshot",
    backgroundColor: "#17123a",
    // X11 drops window icons as large as 512px; 128px shows up in taskbars.
    icon: nativeImage.createFromBuffer(iconPng).resize({ width: 128, height: 128, quality: "best" }),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, "preload.js")
    }
  });

  win.once("ready-to-show", () => { win.maximize(); win.show(); });
  win.loadFile(path.join(gameDir, "index.html"));

  // F11 toggles full screen, handy on a TV.
  win.webContents.on("before-input-event", (event, input) => {
    if (input.type === "keyDown" && input.key === "F11") {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
    }
  });

  // The game never leaves its own files; web links (thesupergeek.com) open in
  // the system browser instead.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith("file:")) event.preventDefault();
  });

  app.on("second-instance", () => {
    if (win.isMinimized()) win.restore();
    win.focus();
  });
}

// Sharing on the local network, switched from Settings. Always off at launch.
ipcMain.handle("share:start", async () => {
  try {
    return { ok: true, ...(await share.start(gameDir)) };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});
ipcMain.handle("share:stop", async () => { await share.stop(); return { ok: true }; });
ipcMain.handle("share:copy", (_event, text) => { clipboard.writeText(text); return { ok: true }; });

app.whenReady().then(() => {
  integrateAppImage();
  createWindow();
});
app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => { share.stop(); });
