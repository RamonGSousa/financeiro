/**
 * Electron: serve SPA a partir de dist/client (fallback index.html) ou ELECTRON_DEV_URL em dev.
 */
import { app, BrowserWindow, ipcMain } from "electron";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import http from "node:http";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".txt": "text/plain; charset=utf-8",
};

function clientDir() {
  return path.normalize(path.join(__dirname, "..", "dist", "client"));
}

function safeResolve(root, urlPath) {
  const decoded = decodeURIComponent(urlPath.split("?")[0] ?? "");
  const rel = decoded === "/" ? "index.html" : path.normalize(decoded.replace(/^\//, ""));
  if (rel.includes("..")) return null;
  const full = path.join(root, rel);
  return full.startsWith(root) ? full : null;
}

/** @returns {Promise<{ server: import('node:http').Server; port: number }>} */
function startStaticServer(publicDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (req.method !== "GET" && req.method !== "HEAD") {
        res.statusCode = 405;
        res.end();
        return;
      }
      const urlPath = req.url ?? "/";
      const candidate = safeResolve(publicDir, urlPath);

      const serveFile = (absolute) => {
        const ext = path.extname(absolute);
        res.setHeader("Content-Type", MIME[ext] ?? "application/octet-stream");
        fs.createReadStream(absolute)
          .on("error", () => {
            res.statusCode = 500;
            res.end();
          })
          .pipe(res);
      };

      const fallbackIndex = () => {
        const idx = path.join(publicDir, "index.html");
        res.setHeader("Content-Type", MIME[".html"]);
        fs.createReadStream(idx)
          .on("error", () => {
            res.statusCode = 500;
            res.end(`Falta dist/client/index.html. Execute: npm run build`);
          })
          .pipe(res);
      };

      if (!candidate) {
        fallbackIndex();
        return;
      }

      fs.stat(candidate, (err, st) => {
        if (!err && st.isFile()) {
          serveFile(candidate);
          return;
        }
        fallbackIndex();
      });
    });

    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr?.port != null ? addr.port : 43128;
      resolve({ server, port });
    });
  });
}

let staticServer = null;
let staticPort = null;

async function ensureLocalServer() {
  if (staticServer && staticPort != null) return staticPort;
  const { server, port } = await startStaticServer(clientDir());
  staticServer = server;
  staticPort = port;
  return port;
}

function stopLocalServer() {
  if (staticServer) {
    staticServer.close();
    staticServer = null;
    staticPort = null;
  }
}

function financeHubDir() {
  return path.join(app.getPath("userData"), "finance-hub");
}

function appDataPath() {
  return path.join(financeHubDir(), "app-data.json");
}

function writeStartupMarker() {
  try {
    const dir = financeHubDir();
    fs.mkdirSync(dir, { recursive: true });
    const marker = path.join(dir, "app-started.txt");
    const lines = [
      `startedAt: ${new Date().toISOString()}`,
      `userData: ${app.getPath("userData")}`,
      `appDataFile: ${appDataPath()}`,
      `execPath: ${process.execPath}`,
      `isPackaged: ${app.isPackaged}`,
      "",
    ];
    fs.writeFileSync(marker, lines.join("\n"), "utf8");
  } catch (e) {
    console.error("[startup-marker] falhou:", e);
  }
}

function safeParseJSON(text) {
  try {
    // fix: parsing JSON do disco com try/catch explícito (evita throw em arquivo corrompido)
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function atomicWriteJSON(filePath, data) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${filePath}.${process.pid}.tmp`;
  let serialized;
  try {
    // fix: JSON.stringify pode falhar (referência circular); não deixar .tmp órfão
    serialized = JSON.stringify(data);
  } catch (e) {
    console.error("[atomicWriteJSON] serialização:", e);
    throw e;
  }
  fs.writeFileSync(tmp, serialized, "utf8");
  fs.renameSync(tmp, filePath);
}

ipcMain.handle("finance:loadAppData", () => {
  const filePath = appDataPath();
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, "utf8");
    return safeParseJSON(raw);
  } catch (e) {
    console.error("[finance:loadAppData] falhou:", e);
    return null;
  }
});

ipcMain.handle("finance:saveAppData", (_event, data) => {
  const filePath = appDataPath();
  try {
    atomicWriteJSON(filePath, data);
    return { ok: true };
  } catch (e) {
    console.error("[finance:saveAppData] falhou:", e);
    return { ok: false, error: String(e?.message ?? e) };
  }
});

ipcMain.handle("finance:resetAppData", () => {
  const filePath = appDataPath();
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    return { ok: true };
  } catch (e) {
    console.error("[finance:resetAppData] falhou:", e);
    return { ok: false, error: String(e?.message ?? e) };
  }
});

ipcMain.handle("finance:getStorageInfo", () => ({
  userData: app.getPath("userData"),
  financeHubDir: financeHubDir(),
  appDataFile: appDataPath(),
  startedMarker: path.join(financeHubDir(), "app-started.txt"),
}));

async function createWindow() {
  const preloadPath = path.resolve(__dirname, "preload.cjs");
  if (!fs.existsSync(preloadPath)) {
    console.error("[electron] preload ausente em:", preloadPath);
  }

  // fix: ícone da janela/barra de tarefas a partir de assets (mesmo ficheiro usado no electron-builder)
  const iconPath = path.join(__dirname, "..", "assets", "icon.ico");

  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: "#070a0f",
    title: "Finance Hub — Organização financeira",
    ...(fs.existsSync(iconPath) ? { icon: iconPath } : {}),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      // sandbox:true quebra preload/contextBridge em vários cenários empacotados; desktop local não precisa.
      sandbox: false,
      preload: preloadPath,
    },
    show: false,
  });

  win.once("ready-to-show", () => win.show());

  try {
    const devUrl = process.env.ELECTRON_DEV_URL;
    if (devUrl) {
      await win.loadURL(devUrl);
      return;
    }

    const port = await ensureLocalServer();
    await win.loadURL(`http://127.0.0.1:${port}/`);
  } catch (err) {
    // fix: loadURL async sem try/catch — falha de rede/porta derrubava sem diagnóstico claro
    console.error("[electron] falha ao carregar URL:", err);
    win.destroy();
    throw err;
  }
}

app.whenReady().then(() => {
  writeStartupMarker();
  createWindow().catch((err) => {
    console.error(err);
    app.quit();
  });
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      // fix: createWindow é async — sem .catch o activate podia gerar rejection não tratada
      createWindow().catch((e) => console.error("[electron] activate createWindow:", e));
    }
  });
});

app.on("window-all-closed", () => {
  stopLocalServer();
  if (process.platform !== "darwin") app.quit();
});
