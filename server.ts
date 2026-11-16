import express from "express";
import http from "http";
import path from "path";
import { spawn, ChildProcess } from "child_process";
import { fileURLToPath } from "url";

import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const FLASK_PORT = Number(process.env.FLASK_PORT || 5001);

let flaskProcess: ChildProcess | null = null;

function resolvePythonExecutable(): string {
  if (process.env.PYTHON_BIN) return process.env.PYTHON_BIN;
  const venvWin = path.join(__dirname, ".venv", "Scripts", "python.exe");
  const venvUnix = path.join(__dirname, ".venv", "bin", "python");
  if (fs.existsSync(venvWin)) return venvWin;
  if (fs.existsSync(venvUnix)) return venvUnix;
  return process.platform === "win32" ? "python" : "python3";
}

function startFlaskBackend(): void {
  const backendEntry = path.join(__dirname, "backend", "app.py");
  const pythonBin = resolvePythonExecutable();
  const pydepsDir = path.join(__dirname, ".pydeps");
  const usingVenv =
    Boolean(process.env.VIRTUAL_ENV) || pythonBin.includes(".venv");
  const useBundledLinuxDeps =
    process.platform === "linux" && !usingVenv && fs.existsSync(pydepsDir);
  const existingPyPath = process.env.PYTHONPATH
    ? `${path.delimiter}${process.env.PYTHONPATH}`
    : "";
  const pythonPath = useBundledLinuxDeps
    ? `${pydepsDir}${existingPyPath}`
    : process.env.PYTHONPATH;
  flaskProcess = spawn(pythonBin, [backendEntry], {
    cwd: path.join(__dirname, "backend"),
    env: {
      ...process.env,
      FLASK_PORT: String(FLASK_PORT),
      PYTHONUNBUFFERED: "1",
      ...(pythonPath ? { PYTHONPATH: pythonPath } : {}),
    },
    stdio: "inherit",
  });

  flaskProcess.on("exit", (code) => {
    if (code !== null && code !== 0) {
      console.error(`[PillSync] Flask backend exited with code ${code}`);
    }
  });
}

async function waitForFlask(timeoutMs = 15000): Promise<void> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    try {
      const ok = await new Promise<boolean>((resolve) => {
        const req = http.get(`http://127.0.0.1:${FLASK_PORT}/api/health`, (res) => {
          res.resume();
          resolve(res.statusCode === 200);
        });
        req.on("error", () => resolve(false));
        req.setTimeout(1000, () => {
          req.destroy();
          resolve(false);
        });
      });
      if (ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  console.warn("[PillSync] Flask backend health check timed out; continuing server startup.");
}

function proxyApiToFlask(req: express.Request, res: express.Response): void {
  const options: http.RequestOptions = {
    hostname: "127.0.0.1",
    port: FLASK_PORT,
    path: req.originalUrl,
    method: req.method,
    headers: {
      ...req.headers,
      host: `127.0.0.1:${FLASK_PORT}`,
    },
  };

  const proxyReq = http.request(options, (proxyRes) => {
    res.writeHead(proxyRes.statusCode || 500, proxyRes.headers);
    proxyRes.pipe(res, { end: true });
  });

  proxyReq.on("error", (err) => {
    if (!res.headersSent) {
      res.status(502).json({
        error: "PillSync Python API is starting or unavailable",
        detail: err.message,
      });
    }
  });

  req.pipe(proxyReq, { end: true });
}

async function bootstrap() {
  startFlaskBackend();
  await waitForFlask();

  const app = express();

  // Proxy all /api/* traffic directly to Python Flask + SQLAlchemy API
  app.use("/api", proxyApiToFlask);

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== "true",
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`[PillSync] Server listening on http://0.0.0.0:${PORT} (Flask API on :${FLASK_PORT})`);
  });

  const shutdown = () => {
    if (flaskProcess && !flaskProcess.killed) {
      flaskProcess.kill("SIGTERM");
    }
    server.close(() => process.exit(0));
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

bootstrap().catch((err) => {
  console.error("[PillSync] Fatal startup error:", err);
  process.exit(1);
});
