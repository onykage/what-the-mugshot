// Copyright (C) 2026 The Super Geek — https://thesupergeek.com — GPL-3.0-or-later (see LICENSE).
// The only desktop features the game page can reach: sharing it on the local network.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("mugshotDesktop", {
  startSharing: () => ipcRenderer.invoke("share:start"),
  stopSharing: () => ipcRenderer.invoke("share:stop"),
  copyText: (text) => ipcRenderer.invoke("share:copy", String(text))
});
