const { app, BrowserWindow, dialog, ipcMain, net, shell } = require("electron");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { Readable, pipeline } = require("node:stream");
const { pathToFileURL } = require("node:url");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");

const execFileAsync = promisify(execFile);
const PORT = 20000 + ([...app.getName()].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 0) % 12000);
const HOST = `127.0.0.1:${PORT}`;
const DIST = path.join(__dirname, "dist");
const SERVER = ["index.mjs", "index.js"].map((file) => path.join(DIST, "server", file)).find((file) => fs.existsSync(file));
const CLIENT = SERVER ? path.join(DIST, "client") : DIST;

async function fileResponse(file, range) {
  const { size } = fs.statSync(file);
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(range ?? "") ?? [];
  const start = from ? Number(from) : Math.max(size - Number(to || size), 0);
  const end = from && to ? Math.min(Number(to), size - 1) : size - 1;
  const partial = Boolean(from || to) && start <= end;
  const response = await net.fetch(pathToFileURL(file).href, partial ? { headers: { range: `bytes=${start}-${end}` } } : undefined);
  const type = response.headers.get("content-type") ?? "application/octet-stream";
  const headers = { "content-type": type, "accept-ranges": "bytes", "content-length": String(partial ? end - start + 1 : size) };
  if (partial) headers["content-range"] = `bytes ${start}-${end}/${size}`;
  return new Response(response.body, { status: partial ? 206 : 200, headers });
}

let appServer;
async function respond(req) {
  const url = new URL(req.url, `http://${HOST}`);
  const file = path.join(CLIENT, decodeURIComponent(url.pathname));
  if (file.startsWith(CLIENT + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) return fileResponse(file, req.headers.range);
  if (!SERVER) return fileResponse(path.join(CLIENT, "index.html"));
  appServer ??= (await import(pathToFileURL(SERVER).href)).default;
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) headers.set(name, String(value));
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const request = new Request(url, { method: req.method, headers, body });
  const response = await appServer.fetch(request, {}, { waitUntil() {}, passThroughOnException() {} });
  const responseHeaders = new Headers(response.headers);
  for (const name of ["content-encoding", "content-length", "transfer-encoding"]) responseHeaders.delete(name);
  return new Response(response.body, { status: response.status, headers: responseHeaders });
}

const server = http.createServer(async (req, res) => {
  const site = req.headers["sec-fetch-site"];
  const navigation = req.method === "GET" && req.headers["sec-fetch-mode"] === "navigate" && req.headers["sec-fetch-dest"] === "document";
  if (req.headers.host !== HOST || (site && site !== "same-origin" && site !== "none" && !navigation)) return res.writeHead(403).end();
  try {
    const response = await respond(req);
    const headers = Object.fromEntries(response.headers);
    const cookies = response.headers.getSetCookie();
    if (cookies.length) headers["set-cookie"] = cookies;
    res.writeHead(response.status, headers);
    if (response.body) pipeline(Readable.fromWeb(response.body), res, () => {});
    else res.end();
  } catch (error) {
    console.error(error);
    res.writeHead(500).end(String(error));
  }
});

function ascii(value, max = 200) {
  return String(value ?? "").normalize("NFKD").replace(/[^\x20-\x7E]/g, "").slice(0, max);
}

function receiptMoney(cents) {
  return (Number(cents) / 100).toFixed(2);
}

function receiptBytes(receipt, openDrawer) {
  if (!receipt || !Array.isArray(receipt.lines) || receipt.lines.length > 200) throw new Error("Invalid receipt data.");
  const width = 42;
  const divider = "-".repeat(width);
  const parts = [Buffer.from([27, 64, 27, 97, 1, 27, 69, 1]), Buffer.from(`${ascii(receipt.shopName, 40)}\n`, "ascii"), Buffer.from([27, 69, 0]), Buffer.from(`CASH RECEIPT\n${divider}\n`, "ascii"), Buffer.from([27, 97, 0])];
  parts.push(Buffer.from(`${ascii(receipt.receiptNo, 40)}\n${ascii(new Date(receipt.createdAt).toLocaleString("en-US"), 40)}\nCashier: ${ascii(receipt.cashierName, 40)}\n${divider}\n`, "ascii"));
  for (const line of receipt.lines) {
    const name = ascii(line.name, 80);
    const quantity = Math.max(1, Math.min(10000, Number(line.quantity) || 1));
    const left = `${quantity} x ${receiptMoney(line.unitPriceCents)}`;
    const right = receiptMoney(line.totalCents);
    parts.push(Buffer.from(`${name}\n${left}${" ".repeat(Math.max(1, width - left.length - right.length))}${right}\n`, "ascii"));
  }
  const total = receiptMoney(receipt.totalCents);
  const cash = receiptMoney(receipt.tenderedCents);
  const change = receiptMoney(receipt.changeCents);
  parts.push(Buffer.from(`${divider}\n`, "ascii"), Buffer.from([27, 69, 1]), Buffer.from(`TOTAL${" ".repeat(Math.max(1, width - 5 - total.length))}${total}\n`, "ascii"), Buffer.from([27, 69, 0]));
  parts.push(Buffer.from(`Cash${" ".repeat(Math.max(1, width - 4 - cash.length))}${cash}\nChange${" ".repeat(Math.max(1, width - 6 - change.length))}${change}\n${divider}\n`, "ascii"));
  parts.push(Buffer.from([27, 97, 1]), Buffer.from(`Thank you for shopping with us.\n${ascii(receipt.receiptNo, 40)}\n\n\n`, "ascii"));
  if (openDrawer) parts.push(Buffer.from([27, 112, 0, 50, 250]));
  parts.push(Buffer.from([29, 86, 65, 0]));
  return Buffer.concat(parts);
}

async function sendRaw(printerName, bytes) {
  if (process.platform !== "win32") throw new Error("Raw receipt printing is available on Windows only.");
  if (typeof printerName !== "string" || !printerName.trim() || printerName.length > 200) throw new Error("Choose a valid Windows receipt printer.");
  const script = path.join(__dirname, "raw-print.ps1");
  await execFileAsync("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", script, printerName, bytes.toString("base64")], { windowsHide: true, timeout: 20000 });
}

function createWindow() {
  const win = new BrowserWindow({ width: 1440, height: 900, minWidth: 1024, minHeight: 700, backgroundColor: "#173c32", webPreferences: { contextIsolation: true, nodeIntegration: false, preload: path.join(__dirname, "preload.cjs") } });
  win.setMenuBarVisibility(false);
  win.loadURL(`http://${HOST}/`);
}

ipcMain.handle("pos:list-printers", async (event) => {
  const printers = await event.sender.getPrintersAsync();
  return printers.map((printer) => ({ name: printer.name, isDefault: printer.isDefault }));
});
ipcMain.handle("pos:print-receipt", async (_event, input) => {
  await sendRaw(input?.printerName, receiptBytes(input?.receipt, Boolean(input?.openDrawer)));
  return { ok: true };
});
ipcMain.handle("pos:open-drawer", async (_event, printerName) => {
  await sendRaw(printerName, Buffer.from([27, 64, 27, 112, 0, 50, 250]));
  return { ok: true };
});

app.on("web-contents-created", (_event, contents) => {
  contents.setWindowOpenHandler(({ url }) => {
    const own = `${URL.parse(contents.getURL())?.origin}/`;
    if (url === "about:blank" || url.startsWith(own) || url.startsWith(`blob:${own}`)) return { action: "allow" };
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
});

if (!app.requestSingleInstanceLock()) app.exit(0);
app.on("second-instance", () => {
  const [win] = BrowserWindow.getAllWindows();
  if (win?.isMinimized()) win.restore();
  win?.focus();
});
app.on("window-all-closed", () => app.quit());
app.whenReady().then(() => {
  server.once("error", (error) => {
    dialog.showErrorBox(app.getName(), `Could not start: port ${PORT} is in use (${error.code}).`);
    app.quit();
  });
  server.listen(PORT, "127.0.0.1", createWindow);
});
