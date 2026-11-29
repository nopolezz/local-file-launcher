# Local File Launcher — Workspace Engineering Guide

This repository is a standalone **Antigravity MCP App plugin**. When developing in this workspace, preserve these invariants:

## Architecture
- `plugin.json` — Official plugin manifest (`https://antigravity.google/schemas/v1/plugin.json`). **Never add unknown top-level keys** (allowed: `$schema`, `name`, `displayName`, `version`, `description`, `logo`, `suggestedPrompts`, `skills`, `author`, `homepage`, `repository`, `license`, `keywords`, `disabled`, `extensions`).
- `mcp_config.json` — Runs `node ${PLUGIN_ROOT}/dist/server.mjs` so end users need **zero `npm install`**.
- `src/server.mjs` — MCP stdio server (`McpServer`, `show_file_actions` model-visible inline UI tool, `open_file` strictly `visibility: ["app"]`).
- `src/app.ts` — Inline MCP App UI using `@modelcontextprotocol/ext-apps` (Light/Dark theme + `zh`/`en` locale auto-detection).
- `win_launch.ps1` — Windows Win32 `ShellExecuteW` + Explorer foreground focus helper (PowerShell 5.1 compatible: use `[System.IO.Path]::GetDirectoryName()`, never `Split-Path -LiteralPath ... -Parent`).
- `scripts/build.mjs` — Bundles both `dist/app.html` and zero-dependency `dist/server.mjs`.
- `dist/` — **Must stay committed to Git** so `agy plugin install https://github.com/nopolezz/local-file-launcher` works out-of-the-box without `npm install`.

## Critical Constraints
1. **64-character namespaced tool name limit**: Antigravity namespaces tools as `mcp_local-file-launcher_local-file-launcher_<tool>` (44-char prefix), so every MCP tool name MUST be `<= 20` characters.
2. **Human-in-the-loop security**: Keep `open_file` strictly `visibility: ["app"]`. Preserve executable/script blocklists, URI protocol rejection, UNC share rejection, and `fs.realpathSync` symlink checks.
3. **Inline rendering**: Do not add an `aux_pane` entrypoint to `show_file_actions` unless explicitly requested, so cards render inline inside chat.

## Standard Commands
- `npm run build` — Rebuild `dist/app.html` and `dist/server.mjs`.
- `npm test` — Run schema, PowerShell syntax, zero-dependency MCP stdio, and security block tests.
- `npm run deploy:local` — Deploy clean runtime files to `~/.gemini/config/plugins/local-file-launcher` and hot-refresh the live MCP server when inside Antigravity.
