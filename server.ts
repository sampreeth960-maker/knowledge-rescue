/**
 * Google AI Studio Runtime Entrypoint for Knowledge Rescue.
 *
 * - Serves the compiled unmodified React SPA from /frontend/dist with SPA fallback.
 * - Mounts the isolated preview-only API compatibility adapter (/aistudio-preview/apiRouter.ts)
 *   because Google AI Studio runs Node.js 22 and cannot directly run the Python/FastAPI/SQLite
 *   backend in /backend.
 * - Listens on 0.0.0.0:3000 as required by Google AI Studio Build.
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cookieParser from "cookie-parser";
import express from "express";
import type { Request, Response } from "express";
import { createPreviewApiRouter } from "./aistudio-preview/apiRouter.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = "0.0.0.0";
const FRONTEND_DIST_DIR = path.resolve(__dirname, "frontend", "dist");
const FRONTEND_INDEX_HTML = path.join(FRONTEND_DIST_DIR, "index.html");

if (!fs.existsSync(FRONTEND_INDEX_HTML)) {
  console.log(
    "[Knowledge Rescue — AI Studio Preview Server] frontend/dist missing; building frontend bundle..."
  );
  const buildResult = spawnSync("npm", ["run", "build"], {
    cwd: __dirname,
    stdio: "inherit",
    env: process.env,
  });
  if (buildResult.status !== 0) {
    console.error(
      `[Knowledge Rescue — AI Studio Preview Server] Automatic frontend build exited with code ${buildResult.status ?? "unknown"}.`
    );
  }
}

const app = express();

app.use((_req, res, next) => {
  res.setHeader("Permissions-Policy", "microphone=(self)");
  next();
});

app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());

// Isolated AI Studio preview-only API compatibility layer (in-memory, ephemeral)
app.use("/api", createPreviewApiRouter());

// Read-only allowlisted download & preview endpoints for exported showcase video assets
const EXPORT_ASSETS: Record<string, { file: string; mime: string }> = {
  "Knowledge_Rescue_FINAL_SYNC_FIXED.mp4": {
    file: path.resolve(__dirname, "Knowledge_Rescue_FINAL_SYNC_FIXED.mp4"),
    mime: "video/mp4",
  },
  "Knowledge_Rescue_FINAL_SEAMLESS_SHOWCASE.mp4": {
    file: path.resolve(__dirname, "Knowledge_Rescue_FINAL_SEAMLESS_SHOWCASE.mp4"),
    mime: "video/mp4",
  },
  "Knowledge_Rescue_FINAL_SEAMLESS_SHOWCASE.srt": {
    file: path.resolve(__dirname, "Knowledge_Rescue_FINAL_SEAMLESS_SHOWCASE.srt"),
    mime: "application/x-subrip; charset=utf-8",
  },
};

app.get("/downloads/:filename", (req: Request, res: Response) => {
  const filename = String(req.params.filename || "");
  const asset = EXPORT_ASSETS[filename];
  if (!asset || !fs.existsSync(asset.file)) {
    res.status(404).type("text/plain").send("File not found.");
    return;
  }

  const stat = fs.statSync(asset.file);
  const fileSize = stat.size;
  const isInline = req.query.inline === "1";

  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Cache-Control", "no-store");

  if (!isInline) {
    res.setHeader("Content-Type", asset.mime);
    res.setHeader("Content-Length", String(fileSize));
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    fs.createReadStream(asset.file).pipe(res);
    return;
  }

  const rangeHeader = req.headers.range;
  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (!match) {
      res.status(416).setHeader("Content-Range", `bytes */${fileSize}`).end();
      return;
    }
    const start = match[1] ? Number(match[1]) : 0;
    const MAX_CHUNK = 2 * 1024 * 1024; // 2 MiB chunks keep every Cloud Run response tiny & fast
    const requestedEnd = match[2] ? Number(match[2]) : Math.min(start + MAX_CHUNK - 1, fileSize - 1);
    const end = Math.min(requestedEnd, fileSize - 1, start + MAX_CHUNK - 1);

    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= fileSize) {
      res.status(416).setHeader("Content-Range", `bytes */${fileSize}`).end();
      return;
    }

    res.status(206);
    res.setHeader("Content-Range", `bytes ${start}-${end}/${fileSize}`);
    res.setHeader("Content-Length", String(end - start + 1));
    res.setHeader("Content-Type", asset.mime);
    fs.createReadStream(asset.file, { start, end }).pipe(res);
    return;
  }

  res.status(200);
  res.setHeader("Content-Type", asset.mime);
  res.setHeader("Content-Length", String(fileSize));
  fs.createReadStream(asset.file).pipe(res);
});

app.get("/downloads", (_req: Request, res: Response) => {
  const mp4Path = EXPORT_ASSETS["Knowledge_Rescue_FINAL_SYNC_FIXED.mp4"].file;
  const sizeMb = fs.existsSync(mp4Path)
    ? (fs.statSync(mp4Path).size / (1024 * 1024)).toFixed(1)
    : "20.5";

  res.type("html").send(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Knowledge Rescue — Final Sync Fixed Showcase Download</title>
<style>
  body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #092226; color: #f4f6f1; display: flex; justify-content: center; padding: 40px 20px; }
  .card { max-width: 960px; width: 100%; background: #0f3238; border: 1px solid rgba(223,208,134,0.28); border-radius: 16px; padding: 28px; box-shadow: 0 20px 50px rgba(0,0,0,0.35); }
  h1 { margin: 0 0 8px; font-size: 24px; letter-spacing: 0.03em; }
  p { margin: 0 0 20px; color: #c7d6d4; font-size: 14px; }
  video { width: 100%; aspect-ratio: 16 / 9; border-radius: 10px; background: #000; border: 1px solid rgba(255,255,255,0.12); display: block; }
  .actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 20px; }
  a.btn { display: inline-block; padding: 12px 20px; border-radius: 10px; text-decoration: none; font-weight: 600; font-size: 14px; }
  .primary { background: #dfd086; color: #092226; }
  .secondary { background: rgba(255,255,255,0.08); color: #f4f6f1; border: 1px solid rgba(223,208,134,0.35); }
</style>
</head>
<body>
  <div class="card">
    <h1>Knowledge Rescue — Final Sync Fixed Showcase</h1>
    <p>Knowledge_Rescue_FINAL_SYNC_FIXED.mp4 &middot; 1920 &times; 1080 &middot; 60 FPS &middot; 1:54 &middot; ${sizeMb} MB</p>
    <video controls playsinline preload="auto" src="/downloads/Knowledge_Rescue_FINAL_SYNC_FIXED.mp4?inline=1"></video>
    <div class="actions">
      <a class="btn primary" href="/downloads/Knowledge_Rescue_FINAL_SYNC_FIXED.mp4" download="Knowledge_Rescue_FINAL_SYNC_FIXED.mp4">Download Final Sync Fixed MP4 (${sizeMb} MB)</a>
      <a class="btn secondary" href="/downloads/Knowledge_Rescue_FINAL_SEAMLESS_SHOWCASE.srt" download="Knowledge_Rescue_FINAL_SEAMLESS_SHOWCASE.srt">Download Subtitles (.srt)</a>
    </div>
  </div>
</body>
</html>`);
});

// Serve compiled React + Vite application from /frontend/dist
app.use(express.static(FRONTEND_DIST_DIR, { index: false }));

// SPA fallback for React Router client-side routes (Express 5 compatible)
app.use((req: Request, res: Response) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.status(404).json({ error: { code: "not_found", message: "Route not found." } });
    return;
  }
  if (!fs.existsSync(FRONTEND_INDEX_HTML)) {
    res
      .status(503)
      .type("text/plain")
      .send("Frontend build output not found at frontend/dist/index.html. Run `npm run build` first.");
    return;
  }
  res.sendFile(FRONTEND_INDEX_HTML);
});

app.listen(PORT, HOST, () => {
  console.log(
    `[Knowledge Rescue — AI Studio Preview Server] Listening on http://${HOST}:${PORT}`
  );
  console.log(
    `[Knowledge Rescue — AI Studio Preview Server] Serving unmodified /frontend/dist with ephemeral in-memory /api preview adapter (original /backend FastAPI is NOT running).`
  );
});
