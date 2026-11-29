# Changelog

All notable changes to **Local File Launcher** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.1] - 2026-11-29

### Changed
- Aligned `plugin.json` with the official Antigravity Marketplace schema (`$schema`, `license`, `keywords`, concise 148-char Marketplace card description, and clean `displayName`).
- Removed secondary `note` text from rendered card rows to keep cards strictly minimalist (badge, filename, and file size only).
- Upgraded `README.md` with full Chinese/English bilingual explanations and 2x Retina previews.

## [1.1.0] - 2026-11-29

### Added
- **Smart file-type routing**: code, text, config, and script files (`.ts`, `.js`, `.py`, `.ps1`, `.txt`, `.md`, `.json`, etc.) now open in Antigravity's side pane (`com.google.antigravity/toggle-aux-pane`) by default, with automatic fallback to detected local editors for files outside the workspace.
- **Auto-detected local editor picker ("Open With / 打开方式")**: inline expandable tray on code/text/script rows (and directory rows) offering Antigravity side pane, detected local editors (VS Code, Cursor, Windsurf, Notepad++, Sublime Text, Notepad / TextEdit), and System Default where safe.
- **Broader auto-trigger rule**: updated `rules/AGENTS.md` to surface key created, modified, exported, or delivered code, text, and document files in chat.

### Fixed & Hardened
- **NTFS ADS guard**: explicitly blocks alternate data streams and invalid Windows colon paths (e.g., `file.ps1::$DATA`) inside `server.mjs` before launching any external process.
- **Expanded default-launch blocklist**: added `.url`, `.scf`, `.chm`, `.msc`, `.inf`, `.appref-ms`, `.vb`, `.ps2`, `.psd1`, `.iso`, `.vhd`, `.vhdx`, `.py`, `.pyw` to `BLOCKED_EXTS` for `mode="default"`, while allowing safe read/edit viewing of text scripts via allowlisted editors.
- **Dark mode badge contrast**: added `:root[data-theme="dark"]` palette tokens for `.badge-img`, `.badge-zip`, `.badge-other`, and new `.badge-code`, `.badge-txt`, `.badge-data`, `.badge-exec` classes.
- **Missing directory button state**: disables the header "Open Folder" button when the parent directory does not exist.

## [1.0.0] - 2026-11-28

### Added
- Inline Antigravity MCP App card (`show_file_actions`) displaying clean file badges, filenames, sizes, and short notes without raw directory path clutter.
- App-only launch tool (`open_file`, `visibility: ["app"]`) ensuring files/folders can only be opened on explicit user clicks.
- One-click **Open / 默认打开** (default OS application) and **Open Folder / 打开所在目录** (with Win32 foreground window focus on Windows).
- Zero-dependency pre-bundled artifacts (`dist/server.mjs` and `dist/app.html`) powered by `esbuild`.
- Automatic Antigravity Light/Dark theme sync and Chinese (`zh`) / English (`en`) locale adaptation.
- Cross-platform security hardening: executable/script extension blocklist (Windows/macOS/Linux), URI scheme rejection, UNC network path rejection, and symlink resolution verification.
- Bundled `rules/AGENTS.md` auto-trigger rule for office, PDF, archive, and image outputs.
- Cross-platform test suite (`npm test`), local deploy script (`npm run deploy:local`), and GitHub Actions CI workflow.
