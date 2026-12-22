import "dotenv/config";
import express from "express";
import fs from "fs";
import http from "http";
import path from "path";
import { ChildProcess, spawn, spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { mountNodeApi } from "./server/nodeApi";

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

function checkFlaskHealth(): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${FLASK_PORT}/api/health`, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on("error", () => resolve(false));
    req.setTimeout(3000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function startAndWaitForFlask(timeoutMs = 20000): Promise<boolean> {
  const backendEntry = path.join(__dirname, "backend", "app.py");
  if (!fs.existsSync(backendEntry)) {
    return false;
  }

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

  const spawnEnv: NodeJS.ProcessEnv = {
    ...process.env,
    FLASK_PORT: String(FLASK_PORT),
    PYTHONUNBUFFERED: "1",
    ...(pythonPath ? { PYTHONPATH: pythonPath } : {}),
  };

  // Silent preflight check: verify Python & required Flask/SQLAlchemy/Werkzeug packages exist
  const probe = spawnSync(
    pythonBin,
    ["-c", "import flask, sqlalchemy, werkzeug, pymysql, PIL"],
    { env: spawnEnv, stdio: "ignore", timeout: 4000 }
  );
  if (probe.error || probe.status !== 0) {
    console.log(
      "[PillSync] Python Flask dependencies not installed in this runtime; starting with embedded Node.js API."
    );
    return false;
  }

  let spawnFailed = false;
  try {
    flaskProcess = spawn(pythonBin, [backendEntry], {
      cwd: path.join(__dirname, "backend"),
      env: spawnEnv,
      stdio: "inherit",
    });
  } catch (err) {
    console.warn(
      `[PillSync] Could not spawn Python backend (${(err as Error).message}); switching to embedded Node API.`
    );
    return false;
  }

  flaskProcess.on("error", (err) => {
    spawnFailed = true;
    flaskProcess = null;
    console.warn(
      `[PillSync] Python runtime unavailable (${err.message}); switching to embedded Node API.`
    );
  });

  flaskProcess.on("exit", (code) => {
    if (code !== null && code !== 0) {
      spawnFailed = true;
      console.warn(
        `[PillSync] Flask backend exited with code ${code}; using embedded Node API fallback if not ready.`
      );
    }
    flaskProcess = null;
  });

  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (spawnFailed) {
      return false;
    }
    if (await checkFlaskHealth()) {
      return true;
    }
    await new Promise((r) => setTimeout(r, 250));
  }

  console.warn(
    "[PillSync] Flask backend health check timed out; switching to embedded Node API."
  );
  if (flaskProcess && !flaskProcess.killed) {
    flaskProcess.kill("SIGTERM");
    flaskProcess = null;
  }
  return false;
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
  const flaskReady = await startAndWaitForFlask();

  const app = express();

  if (flaskReady) {
    // Proxy all /api/* traffic directly to Python Flask + SQLAlchemy API
    app.use("/api", proxyApiToFlask);
  } else {
    // Cloud Run / Node-only runtime: serve full API directly from Express
    mountNodeApi(app);
  }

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
    const modeLabel = flaskReady
      ? `Flask API on :${FLASK_PORT}`
      : "Embedded Node.js API";
    console.log(
      `[PillSync] Server listening on http://localhost:${PORT} (${modeLabel})`
    );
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
