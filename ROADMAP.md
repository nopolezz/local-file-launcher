# Roadmap / 演进路线规划

## v1.0 (Current / 当前版本)
- [x] Minimalist inline MCP App file action card (filename-only, zero path clutter)
- [x] One-click **Open** (default OS app) & **Open Folder** (Windows Explorer foreground focus)
- [x] Zero-dependency single-file `dist/server.mjs` + `dist/app.html` bundles
- [x] Light/Dark theme & automatic Chinese/English (`zh`/`en`) locale switching
- [x] Security hardening (`visibility: ["app"]`, executable blocklist, UNC/protocol/symlink guards)
- [x] Automated verification suite (`npm test`), local sync script (`npm run deploy:local`), and GitHub Actions CI

## v1.1 (Near-Term / 近期计划)
- [ ] **macOS & Linux real-machine verification**: verify Finder reveal (`open -R`) and Linux desktop file manager (`xdg-open`) focus across Ubuntu/Fedora/macOS
- [ ] **Configurable extension policy**: allow power users to customize additional blocked/allowed extensions via environment variables (e.g., `LFL_EXTRA_BLOCKED_EXTS`)
- [ ] **Optional Copy Path action**: subtle copy-path icon button behind a clean secondary affordance (opt-in without adding visual clutter)
- [ ] **File timestamp & quick refresh**: show relative modified time and allow refreshing file existence/size inline

## v1.2 (Mid-Term / 中期探索)
- [ ] **Official Antigravity Agent Marketplace submission**: pass `agy plugin validate --strict` and submit to the official Marketplace directory
- [ ] **Multi-file folder grouping**: neatly group files across multiple output directories when an agent exports artifacts to different locations
- [ ] **Custom app profiles**: optional per-extension launch preset (e.g., open `.pptx` specifically in PowerPoint or WPS when multiple suites are installed)
