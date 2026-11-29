# Local File Launcher (本地文件打开器)

[![License: MIT](https://img.shields.io/badge/License-MIT-003F88.svg)](./LICENSE)
[![Node.js >= 18](https://img.shields.io/badge/Node.js-%3E%3D18-339933.svg)](https://nodejs.org/)
[![MCP App](https://img.shields.io/badge/Antigravity-MCP%20App-2563EB.svg)](https://antigravity.google/)
[![Platforms](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-475569.svg)](#features--核心特性)

An inline **Antigravity MCP App plugin** that renders minimalist file action cards directly inside chat conversations — letting you open generated `.pptx`, `.docx`, `.xlsx`, `.pdf`, `.zip`, and image files in your system's default application (PowerPoint, WPS, Word, Excel, Preview, Acrobat, etc.) or open their containing folder in one click, bypassing Antigravity Desktop's *"Preview is not available for this file type"* screen.

> 一款适用于 **Google Antigravity** 的内嵌 MCP App 插件：在对话内渲染极简文件操作卡片（仅显示文件名，不堆冗长路径），支持一键调用系统默认软件打开 `.pptx`/`.docx`/`.xlsx`/`.pdf`/图片等文件，或一键打开所在目录，彻底绕开桌面端“此文件类型无法预览”页面。

![Local File Launcher Preview](./assets/card-preview.png)

---

## Features / 核心特性

- **Zero-Dependency Out of the Box**：Both `dist/server.mjs` and `dist/app.html` are pre-bundled via `esbuild` — end users need **zero `npm install`** (requires only Node.js 18+).
- **Minimalist Inline Card**：Shows file-type badge, clean filename, file size, and concise note — no raw directory path clutter.
- **One-Click Native Launch**：
  - **Open / 默认打开**：Opens the file with your OS default associated application (Windows `ShellExecuteW`, macOS `open`, Linux `xdg-open`).
  - **Open Folder / 打开所在目录**：Opens the containing directory and brings Explorer cleanly to the foreground on Windows.
- **Auto Theme & Locale Adaptation**：Automatically syncs with Antigravity Light/Dark themes and switches between Chinese (`zh`) and English (`en`) UI labels.
- **Automatic Trigger Rule**：Bundled [`rules/AGENTS.md`](./rules/AGENTS.md) prompts the agent to present the card whenever it creates, edits, merges, or exports office, PDF, archive, or image files.

---

## Security Model / 安全设计

1. **Human-in-the-Loop Only (`visibility: ["app"]`)**：The `open_file` tool is strictly hidden from the AI model. The model can only display the card (`show_file_actions`); **no local file or folder can ever be opened unless the user explicitly clicks a button**.
2. **Executable & Script Blocklist**：Direct execution of risky extensions (`.exe`, `.bat`, `.cmd`, `.ps1`, `.js`, `.mjs`, `.cjs`, `.vbs`, `.msi`, `.reg`, `.lnk`, `.sh`, `.command`, `.app`, `.dmg`, `.pkg`, etc.) is blocked — users are guided to inspect them safely via **Open Folder**.
3. **Local Filesystem Guard**：Rejects external URI schemes (`http://`, `https://`, `ms-msdt:`, etc.), Windows/POSIX UNC network shares (`\\server\share`, `//server/share`), and checks resolved symlink targets via `fs.realpathSync`.

---

## Installation / 安装方式

### Option 1: Install from GitHub via Antigravity CLI
```bash
agy plugin install https://github.com/nopolezz/local-file-launcher
```

### Option 2: Manual Local Install
Clone or copy this folder directly into your global Antigravity plugins directory:
- **Windows**: `C:\Users\<YourUser>\.gemini\config\plugins\local-file-launcher`
- **macOS / Linux**: `~/.gemini/config/plugins/local-file-launcher`

Antigravity automatically discovers `plugin.json` without manual registration.

---

## Project Structure / 项目结构

```text
local-file-launcher/
├── plugin.json              # Antigravity plugin manifest
├── mcp_config.json          # Points to zero-dependency dist/server.mjs
├── win_launch.ps1           # Windows ShellExecuteW + Explorer foreground focus helper
├── rules/AGENTS.md          # Always-on trigger rule for office/binary/image outputs
├── assets/
│   ├── logo.svg             # Square plugin icon
│   └── card-preview.png     # Light/Dark inline card preview
├── src/
│   ├── server.mjs           # MCP stdio server source
│   └── app.ts               # Inline MCP App UI source (auto theme & zh/en locale)
├── scripts/
│   ├── build.mjs            # Bundles dist/app.html & dist/server.mjs
│   └── deploy-local.mjs     # Syncs clean runtime files to local Antigravity plugin dir
├── dist/                    # Committed zero-dependency bundles (no npm install needed)
│   ├── server.mjs
│   └── app.html
├── tests/
│   └── verify.mjs           # Schema, PS1 syntax, MCP stdio & security verification suite
├── .github/workflows/ci.yml # Ubuntu + Windows CI build & test matrix
├── CHANGELOG.md
├── ROADMAP.md
└── LICENSE
```

---

## Development Workflow / 本地开发与调试

```bash
# 1. Install build devDependencies
npm install

# 2. Bundle dist/app.html and zero-dependency dist/server.mjs
npm run build

# 3. Run full manifest, MCP stdio smoke, and security tests
npm test

# 4. Sync clean runtime files to ~/.gemini/config/plugins/local-file-launcher
#    (and auto-refresh live MCP server when run inside Antigravity)
npm run deploy:local
```

---

## Roadmap & Changelog

- See [ROADMAP.md](./ROADMAP.md) for upcoming v1.1 / v1.2 features and Marketplace submission plans.
- See [CHANGELOG.md](./CHANGELOG.md) for version history.

## Contributing & Feedback / 反馈与贡献

Issues and pull requests are welcome at [github.com/nopolezz/local-file-launcher](https://github.com/nopolezz/local-file-launcher).

## License

[MIT](./LICENSE)
