// Copyright (C) 2026 The Super Geek — https://thesupergeek.com — GPL-3.0-or-later (see LICENSE).
// "Play on phones": serve the game folder read-only on the local network so
// phones and tablets on the same Wi-Fi can open it in their browser.
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const QRCode = require("qrcode");

const PREFERRED_PORT = 47247;

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon"
};

let server = null;

// Private IPv4 addresses first (home Wi-Fi), skipping loopback and virtual adapters where possible.
function lanAddresses() {
  const found = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const addr of list || []) {
      if (addr.family !== "IPv4" || addr.internal) continue;
      const virtual = /vethernet|virtualbox|vmware|docker|wsl|hyper-v|tailscale|zerotier|utun|^br-|veth|virbr/i.test(name);
      const privateLan = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(addr.address);
      found.push({ address: addr.address, virtual, rank: (privateLan ? 0 : 2) + (virtual ? 1 : 0) });
    }
  }
  // Virtual adapters (Docker, VMs, VPNs) only count when there's nothing else.
  const real = found.filter((a) => !a.virtual);
  return (real.length ? real : found).sort((a, b) => a.rank - b.rank).map((a) => a.address);
}

function handler(root) {
  return (req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405).end();
      return;
    }
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, "http://x").pathname);
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (pathname.endsWith("/")) pathname += "index.html";
    const file = path.join(root, path.normalize(pathname));
    if (!file.startsWith(root + path.sep)) {
      res.writeHead(403).end();
      return;
    }
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404, { "Content-Type": "text/plain" }).end("Not found");
        return;
      }
      res.writeHead(200, {
        "Content-Type": types[path.extname(file).toLowerCase()] || "application/octet-stream",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      });
      res.end(req.method === "HEAD" ? undefined : data);
    });
  };
}

function listen(srv, port) {
  return new Promise((resolve, reject) => {
    const onError = (err) => { srv.off("listening", onListening); reject(err); };
    const onListening = () => { srv.off("error", onError); resolve(srv.address().port); };
    srv.once("error", onError);
    srv.once("listening", onListening);
    srv.listen(port, "0.0.0.0");
  });
}

async function start(root) {
  if (!server) {
    const srv = http.createServer(handler(root));
    let port;
    try {
      port = await listen(srv, PREFERRED_PORT);
    } catch (err) {
      if (err.code !== "EADDRINUSE") throw err;
      port = await listen(srv, 0); // preferred port taken: any free one
    }
    server = { srv, port };
  }
  const addresses = lanAddresses();
  if (!addresses.length) {
    await stop();
    throw new Error("This computer isn't connected to a network.");
  }
  const urls = addresses.map((address) => `http://${address}:${server.port}`);
  const qr = await QRCode.toDataURL(urls[0], {
    margin: 1,
    width: 360,
    errorCorrectionLevel: "M",
    color: { dark: "#17123aff", light: "#ffffffff" }
  });
  return { url: urls[0], otherUrls: urls.slice(1), address: addresses[0], port: server.port, qr };
}

function stop() {
  return new Promise((resolve) => {
    if (!server) return resolve();
    const { srv } = server;
    server = null;
    srv.close(() => resolve());
    srv.closeAllConnections?.();
  });
}

module.exports = { start, stop };
