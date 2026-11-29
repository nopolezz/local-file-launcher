# Changelog

All notable changes to **Local File Launcher** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
