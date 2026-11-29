import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoDir = path.resolve(__dirname, "..");

let failures = 0;
function check(cond, msg) {
  if (!cond) {
    console.error("FAIL:", msg);
    failures++;
  } else {
    console.log("PASS:", msg);
  }
}

// 1. Strict plugin.json schema validation (zero unknown fields)
const allowedKeys = new Set([
  "name", "displayName", "version", "description", "logo",
  "suggestedPrompts", "author", "homepage", "repository", "disabled",
]);
const manifest = JSON.parse(fs.readFileSync(path.join(repoDir, "plugin.json"), "utf-8"));
const unknownKeys = Object.keys(manifest).filter((k) => !allowedKeys.has(k));
check(unknownKeys.length === 0, `plugin.json has no unknown top-level keys (${unknownKeys.join(",")})`);
check(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(manifest.name), `plugin.json name is kebab-case (${manifest.name})`);
check(/^\d+\.\d+\.\d+(-[a-zA-Z0-9.-]+)?$/.test(manifest.version || ""), `plugin.json version is semver (${manifest.version})`);
check(Boolean(manifest.logo) && fs.existsSync(path.join(repoDir, manifest.logo)), `logo file exists (${manifest.logo})`);
check(Array.isArray(manifest.suggestedPrompts) && manifest.suggestedPrompts.length > 0 && manifest.suggestedPrompts.length <= 3, "suggestedPrompts count in [1..3]");
if (manifest.homepage) check(manifest.homepage.startsWith("https://"), "homepage uses https://");
if (typeof manifest.repository === "string") check(manifest.repository.startsWith("https://"), "repository uses https://");

// 2. Required plugin bundle & docs files
const mcpCfg = JSON.parse(fs.readFileSync(path.join(repoDir, "mcp_config.json"), "utf-8"));
const srvEntry = mcpCfg.mcpServers?.["local-file-launcher"];
check(Boolean(srvEntry), "mcp_config.json declares local-file-launcher server");
check(Array.isArray(srvEntry?.args) && srvEntry.args.includes("${PLUGIN_ROOT}/dist/server.mjs"), "mcp_config.json targets ${PLUGIN_ROOT}/dist/server.mjs");

for (const rel of [
  "dist/server.mjs",
  "dist/app.html",
  "rules/AGENTS.md",
  "win_launch.ps1",
  "README.md",
  "CHANGELOG.md",
  "ROADMAP.md",
  "LICENSE",
]) {
  check(fs.existsSync(path.join(repoDir, rel)), `required file exists: ${rel}`);
}

// 3. On Windows, verify PowerShell launcher script syntax cleanly
if (process.platform === "win32") {
  const psPath = path.join(repoDir, "win_launch.ps1").replace(/'/g, "''");
  const psRes = spawnSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      `$err=$null; [void][System.Management.Automation.Language.Parser]::ParseFile('${psPath}', [ref]$null, [ref]$err); if ($err.Count -gt 0) { exit 1 }`,
    ],
    { encoding: "utf-8" }
  );
  check(psRes.status === 0, "win_launch.ps1 has 0 PowerShell syntax errors");
}

// 4. Live zero-dependency MCP stdio JSON-RPC smoke test + Security Tests
const cleanEnv = { PATH: process.env.PATH };
if (process.platform === "win32" && process.env.SystemRoot) {
  cleanEnv.SystemRoot = process.env.SystemRoot;
}

const proc = spawn(process.execPath, [path.join(repoDir, "dist", "server.mjs")], {
  stdio: ["pipe", "pipe", "pipe"],
  env: cleanEnv,
});

let buf = "";
const pending = new Map();
proc.stdout.on("data", (chunk) => {
  buf += chunk.toString("utf-8");
  let idx;
  while ((idx = buf.indexOf("\n")) !== -1) {
    const line = buf.slice(0, idx).trim();
    buf = buf.slice(idx + 1);
    if (!line) continue;
    const msg = JSON.parse(line);
    if (msg.id !== undefined && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  }
});
let stderrLog = "";
proc.stderr.on("data", (c) => {
  stderrLog += c.toString("utf-8");
});

let nextId = 1;
function rpc(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout on ${method}. stderr=${stderrLog}`)), 8000);
    pending.set(id, (res) => {
      clearTimeout(timer);
      resolve(res);
    });
    proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
}

try {
  const initRes = await rpc("initialize", {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "lfl-test-suite", version: "1.0.0" },
  });
  check(initRes.result?.serverInfo?.name === "local-file-launcher", "Zero-dependency MCP server initialized");
  proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");

  const toolsRes = await rpc("tools/list");
  const tools = toolsRes.result?.tools || [];
  const names = tools.map((t) => t.name);
  check(names.includes("show_file_actions") && names.includes("open_file") && names.length === 2, `tools/list exact (${names.join(", ")})`);
  for (const name of names) {
    const fullLen = `mcp_local-file-launcher_local-file-launcher_${name}`.length;
    check(fullLen <= 64, `Tool name length within 64-char limit (${name}: ${fullLen})`);
  }

  const openTool = tools.find((t) => t.name === "open_file");
  check(JSON.stringify(openTool?._meta?.ui?.visibility) === '["app"]', 'open_file is strictly app-only (visibility: ["app"])');

  const resRead = await rpc("resources/read", { uri: "ui://local-file-launcher/card.html" });
  const c0 = resRead.result?.contents?.[0];
  check(
    c0?.mimeType === "text/html;profile=mcp-app" && c0?.text?.length > 10000 && c0?.text?.length < 10 * 1024 * 1024,
    `UI HTML resource readable (${c0?.text?.length} chars)`
  );

  // Test show_file_actions with both an existing file and a non-existent file
  const showRes = await rpc("tools/call", {
    name: "show_file_actions",
    arguments: {
      title: "Test Card",
      files: [
        { path: path.join(repoDir, "README.md"), note: "Docs" },
        { path: path.join(repoDir, "does-not-exist.pdf") },
      ],
    },
  });
  const scFiles = showRes.result?.structuredContent?.files || [];
  check(!showRes.result?.isError && scFiles.length === 2 && scFiles[0].exists === true && scFiles[1].exists === false, "show_file_actions handles existing and missing files");

  // Security block tests on open_file
  const secCases = [
    ["external URL", "https://example.com/evil.pdf"],
    ["protocol scheme", "ms-msdt:/id"],
    ["UNC network share", "\\\\evil-server\\share\\report.pdf"],
    ["POSIX UNC share", "//evil-server/share/report.pdf"],
    ["PowerShell .ps1", path.join(repoDir, "win_launch.ps1")],
    ["Node .mjs", path.join(repoDir, "dist", "server.mjs")],
    ["non-existent file", path.join(repoDir, "missing.pdf")],
  ];
  if (process.platform === "win32") {
    secCases.push(["Windows .exe", "C:\\Windows\\System32\\cmd.exe"]);
  }
  for (const [label, badPath] of secCases) {
    const r = await rpc("tools/call", { name: "open_file", arguments: { path: badPath } });
    check(r.result?.isError === true, `Security/error block [${label}] rejected cleanly`);
  }
} finally {
  proc.kill();
}

if (failures > 0) {
  console.error(`\nFAILED: ${failures} test check(s) failed.`);
  process.exit(1);
}
console.log("\nALL CHECKS PASSED (0 failures)!");
