import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoDir = path.resolve(__dirname, "..");
const targetDir = path.join(os.homedir(), ".gemini", "config", "plugins", "local-file-launcher");

// Only deploy clean runtime plugin artifacts (no node_modules, no tests, no .git)
const RUNTIME_FILES = [
  "plugin.json",
  "mcp_config.json",
  "win_launch.ps1",
  "README.md",
  "LICENSE",
  "assets/logo.svg",
  "rules/AGENTS.md",
  "dist/server.mjs",
  "dist/app.html",
];

// Clean up any legacy dev files left over from earlier non-bundled local installs
const LEGACY_ENTRIES = [
  "server.mjs",
  "build.mjs",
  "package.json",
  "package-lock.json",
  "src",
  "node_modules",
];

for (const rel of RUNTIME_FILES) {
  const src = path.join(repoDir, rel);
  if (!fs.existsSync(src)) {
    console.error(`Missing runtime file: ${rel}. Run "npm run build" first.`);
    process.exit(1);
  }
}

fs.mkdirSync(targetDir, { recursive: true });

for (const rel of RUNTIME_FILES) {
  const src = path.join(repoDir, rel);
  const dst = path.join(targetDir, rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}

for (const legacy of LEGACY_ENTRIES) {
  const p = path.join(targetDir, legacy);
  if (fs.existsSync(p)) {
    fs.rmSync(p, { recursive: true, force: true });
    console.log(`Removed legacy entry: ${legacy}`);
  }
}

console.log(`Deployed zero-dependency plugin cleanly to: ${targetDir}`);

// If running inside an Antigravity environment, trigger a live MCP server refresh automatically
const lsAddr = process.env.ANTIGRAVITY_LS_ADDRESS;
const csrf = process.env.ANTIGRAVITY_CSRF_TOKEN;
if (lsAddr && csrf) {
  try {
    const res = await fetch(
      `http://${lsAddr}/exa.language_server_pb.LanguageServerService/RefreshMcpServers`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-codeium-csrf-token": csrf,
        },
        body: JSON.stringify({ serverName: "local-file-launcher_local-file-launcher" }),
      }
    );
    if (res.ok) {
      console.log("Refreshed live MCP server: local-file-launcher_local-file-launcher");
    } else {
      console.log(`Note: MCP server refresh returned HTTP ${res.status}; reload in Antigravity MCP settings if needed.`);
    }
  } catch (err) {
    console.log("Note: Could not reach local Antigravity LS for hot reload; reload MCP server in settings if needed.");
  }
} else {
  console.log("Tip: Restart or refresh 'local-file-launcher' in Antigravity MCP Servers settings to pick up changes.");
}
