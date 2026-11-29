import * as esbuild from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const outDir = path.join(rootDir, "dist");
fs.mkdirSync(outDir, { recursive: true });

// Allow resolving node_modules either from this repo or an external NODE_PATH when rebuilding
const nodePaths = (process.env.NODE_PATH || "")
  .split(path.delimiter)
  .filter(Boolean);

// 1. Bundle single-file MCP App UI HTML (dist/app.html)
const uiBuild = await esbuild.build({
  entryPoints: [path.join(rootDir, "src", "app.ts")],
  bundle: true,
  minify: true,
  format: "iife",
  platform: "browser",
  target: ["es2020"],
  nodePaths,
  write: false,
});

const jsCode = uiBuild.outputFiles[0].text;

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Local File Launcher</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    background: transparent;
    color: var(--color-text-primary, #1f2329);
    font-family: var(--font-sans, "Microsoft YaHei", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif);
    font-size: 13px;
    line-height: 1.45;
    -webkit-font-smoothing: antialiased;
  }
  #root { padding: 4px 2px 6px; }
  .card {
    background: var(--color-background-primary, #ffffff);
    border: 1px solid var(--color-border-primary, #e2e8f0);
    border-radius: 12px;
    overflow: hidden;
  }
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 9px 14px;
    background: var(--color-background-secondary, #f8fafc);
    border-bottom: 1px solid var(--color-border-primary, #e2e8f0);
  }
  .header-title {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-size: 12.5px;
    font-weight: 600;
    color: var(--color-text-secondary, #475569);
  }
  .list { display: flex; flex-direction: column; }
  .row-wrap {
    border-bottom: 1px solid var(--color-border-secondary, #f1f5f9);
  }
  .row-wrap:last-child { border-bottom: none; }
  .row {
    display: flex;
    align-items: center;
    gap: 11px;
    padding: 10px 14px;
    transition: background 0.12s ease;
  }
  .row:hover { background: var(--color-background-secondary, #f8fafc); }
  .row-missing { opacity: 0.6; }
  .badge {
    flex: 0 0 auto;
    width: 40px;
    height: 26px;
    border-radius: 7px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.3px;
  }
  .badge-ppt { background: rgba(217, 72, 15, 0.12); color: #c2410c; }
  .badge-doc { background: rgba(29, 78, 216, 0.12); color: #1d4ed8; }
  .badge-xls { background: rgba(21, 128, 61, 0.12); color: #15803d; }
  .badge-pdf { background: rgba(185, 28, 28, 0.12); color: #b91c1c; }
  .badge-img { background: rgba(126, 34, 206, 0.12); color: #7e22ce; }
  .badge-zip { background: rgba(161, 98, 7, 0.12); color: #a16207; }
  .badge-dir { background: rgba(0, 63, 136, 0.12); color: #003f88; }
  .badge-code { background: rgba(13, 148, 136, 0.12); color: #0f766e; }
  .badge-txt { background: rgba(79, 70, 229, 0.12); color: #4338ca; }
  .badge-data { background: rgba(217, 119, 6, 0.12); color: #b45309; }
  .badge-exec { background: rgba(225, 29, 72, 0.12); color: #be123c; }
  .badge-other { background: rgba(71, 85, 105, 0.12); color: #475569; }
  :root[data-theme="dark"] .badge-ppt { background: rgba(251, 146, 60, 0.2); color: #fdba74; }
  :root[data-theme="dark"] .badge-doc { background: rgba(96, 165, 250, 0.2); color: #93c5fd; }
  :root[data-theme="dark"] .badge-xls { background: rgba(74, 222, 128, 0.2); color: #86efac; }
  :root[data-theme="dark"] .badge-pdf { background: rgba(248, 113, 113, 0.2); color: #fca5a5; }
  :root[data-theme="dark"] .badge-img { background: rgba(192, 132, 252, 0.2); color: #d8b4fe; }
  :root[data-theme="dark"] .badge-zip { background: rgba(250, 204, 21, 0.2); color: #fde047; }
  :root[data-theme="dark"] .badge-dir { background: rgba(147, 197, 253, 0.2); color: #93c5fd; }
  :root[data-theme="dark"] .badge-code { background: rgba(45, 212, 191, 0.2); color: #5eead4; }
  :root[data-theme="dark"] .badge-txt { background: rgba(129, 140, 248, 0.2); color: #a5b4fc; }
  :root[data-theme="dark"] .badge-data { background: rgba(251, 191, 36, 0.2); color: #fcd34d; }
  :root[data-theme="dark"] .badge-exec { background: rgba(251, 113, 133, 0.2); color: #fda4af; }
  :root[data-theme="dark"] .badge-other { background: rgba(148, 163, 184, 0.2); color: #cbd5e1; }
  .info { flex: 1 1 auto; min-width: 0; }
  .name-line { display: flex; align-items: center; gap: 6px; }
  .fname {
    font-weight: 600;
    font-size: 13.5px;
    color: var(--color-text-primary, #0f172a);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .missing {
    font-size: 11px;
    color: var(--color-text-danger, #dc2626);
    background: var(--color-background-danger, #fef2f2);
    padding: 1px 6px;
    border-radius: 4px;
  }
  .meta {
    margin-top: 2px;
    font-size: 11.5px;
    color: var(--color-text-tertiary, #64748b);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .actions { flex: 0 0 auto; display: inline-flex; align-items: center; gap: 6px; }
  .btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 30px;
    padding: 0 11px;
    border-radius: 7px;
    font-size: 12px;
    font-weight: 600;
    font-family: inherit;
    cursor: pointer;
    border: 1px solid transparent;
    transition: opacity 0.12s, background 0.12s, transform 0.08s;
    white-space: nowrap;
  }
  .btn:active:not(:disabled) { transform: scale(0.98); }
  .btn:disabled { opacity: 0.45; cursor: not-allowed; }
  .btn-primary { background: #003f88; color: #ffffff; }
  .btn-primary:hover:not(:disabled) { background: #0a52a8; }
  :root[data-theme="dark"] .btn-primary { background: #2563eb; }
  :root[data-theme="dark"] .btn-primary:hover:not(:disabled) { background: #3b82f6; }
  .btn-secondary {
    background: var(--color-background-secondary, #f1f5f9);
    color: var(--color-text-primary, #1e293b);
    border-color: var(--color-border-primary, #cbd5e1);
  }
  .btn-secondary:hover:not(:disabled) { background: var(--color-background-tertiary, #e2e8f0); }
  .btn-caret { padding: 0 9px; gap: 4px; }
  .btn-caret .chev { transition: transform 0.15s ease; }
  .btn-caret.active { border-color: #2563eb; }
  .btn-caret.active .chev { transform: rotate(180deg); }
  .btn-sm { height: 24px; font-size: 11.5px; padding: 0 8px; }
  .tray {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    padding: 8px 14px 10px 65px;
    background: var(--color-background-secondary, #f8fafc);
    border-top: 1px dashed var(--color-border-primary, #e2e8f0);
  }
  .tray-label {
    font-size: 11.5px;
    font-weight: 600;
    color: var(--color-text-tertiary, #64748b);
    margin-right: 2px;
  }
  .tray-pills {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .pill {
    display: inline-flex;
    align-items: center;
    height: 25px;
    padding: 0 10px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 600;
    font-family: inherit;
    cursor: pointer;
    border: 1px solid var(--color-border-primary, #cbd5e1);
    background: var(--color-background-primary, #ffffff);
    color: var(--color-text-primary, #1e293b);
    transition: background 0.12s, border-color 0.12s, transform 0.08s;
  }
  .pill:hover:not(:disabled) {
    background: var(--color-background-tertiary, #e2e8f0);
    border-color: var(--color-border-inverse, #94a3b8);
  }
  .pill:active:not(:disabled) { transform: scale(0.97); }
  .pill:disabled { opacity: 0.45; cursor: not-allowed; }
  .pill-accent {
    border-color: rgba(37, 99, 235, 0.35);
    color: #1d4ed8;
    background: rgba(37, 99, 235, 0.07);
  }
  .pill-accent:hover:not(:disabled) {
    background: rgba(37, 99, 235, 0.14);
  }
  :root[data-theme="dark"] .pill-accent {
    border-color: rgba(96, 165, 250, 0.4);
    color: #93c5fd;
    background: rgba(37, 99, 235, 0.18);
  }
  :root[data-theme="dark"] .pill-accent:hover:not(:disabled) {
    background: rgba(37, 99, 235, 0.28);
  }
  .loading, .empty { padding: 16px; text-align: center; color: var(--color-text-tertiary, #64748b); }
  .status-bar {
    display: none;
    padding: 7px 14px;
    font-size: 12px;
    font-weight: 600;
    border-top: 1px solid var(--color-border-secondary, #e2e8f0);
    word-break: break-all;
  }
  .status-bar.show { display: block; }
  .status-bar.ok { background: rgba(15, 118, 110, 0.10); color: #0f766e; }
  .status-bar.err { background: rgba(185, 28, 28, 0.10); color: #b91c1c; }
  :root[data-theme="dark"] .status-bar.ok { background: rgba(45, 212, 191, 0.14); color: #5eead4; }
  :root[data-theme="dark"] .status-bar.err { background: rgba(248, 113, 113, 0.16); color: #fca5a5; }
</style>
</head>
<body>
  <div id="root"></div>
  <script>${jsCode}</script>
</body>
</html>`;

const htmlPath = path.join(outDir, "app.html");
fs.writeFileSync(htmlPath, html, "utf-8");
console.log("Built dist/app.html:", Buffer.byteLength(html, "utf-8"), "bytes");

// 2. Bundle zero-dependency standalone MCP Server (dist/server.mjs)
const serverPath = path.join(outDir, "server.mjs");
await esbuild.build({
  entryPoints: [path.join(rootDir, "src", "server.mjs")],
  bundle: true,
  minify: false,
  format: "esm",
  platform: "node",
  target: ["node18"],
  nodePaths,
  outfile: serverPath,
  banner: {
    js: 'import { createRequire as __lflCreateRequire } from "node:module"; const require = __lflCreateRequire(import.meta.url);',
  },
});
console.log("Built dist/server.mjs:", fs.statSync(serverPath).size, "bytes");
