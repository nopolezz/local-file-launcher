import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import fs from "node:fs";
import path from "node:path";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Works identically whether executed from dist/server.mjs or src/server.mjs
const PLUGIN_ROOT = path.resolve(__dirname, "..");
const APP_HTML_PATH = path.join(PLUGIN_ROOT, "dist", "app.html");
const WIN_LAUNCHER_PS1 = path.join(PLUGIN_ROOT, "win_launch.ps1");
const APP_URI = "ui://local-file-launcher/card.html";

// Cross-platform executable, script, and installer extensions blocked from direct launch
const BLOCKED_EXTS = new Set([
  // Windows
  ".exe", ".bat", ".cmd", ".ps1", ".psm1", ".vbs", ".vbe",
  ".js", ".mjs", ".cjs", ".jse", ".wsf", ".wsh", ".msi", ".msp", ".com", ".scr",
  ".hta", ".cpl", ".reg", ".lnk", ".pif", ".jar", ".dll",
  // macOS & Linux
  ".sh", ".bash", ".zsh", ".command", ".app", ".dmg", ".pkg",
  ".run", ".appimage", ".desktop",
]);

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function normalizeTargetPath(raw) {
  let p = (raw || "").trim();
  if (!p) throw new Error("Empty target path.");

  // Reject non-file URI protocols (prevents http/https/ms-msdt/javascript injection)
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(p)) {
    if (p.toLowerCase().startsWith("file:///")) {
      p = decodeURIComponent(p.slice(8));
      // Restore leading slash on POSIX paths (file:///Users/... -> /Users/...)
      if (process.platform !== "win32" && !p.startsWith("/")) {
        p = "/" + p;
      }
    } else {
      throw new Error("Only local filesystem paths are allowed; external URI schemes are blocked.");
    }
  } else if (/^[a-zA-Z][a-zA-Z0-9+.-]{1,}:/.test(p)) {
    // Reject scheme:payload (excluding single-letter Windows drive paths like C:\...)
    throw new Error("Non-filesystem protocol schemes are not allowed.");
  }

  // Reject Windows UNC network shares (\\server\share or //server/share)
  if (p.startsWith("\\\\") || p.startsWith("//")) {
    throw new Error("Network UNC paths are blocked for security; only local paths are supported.");
  }

  return path.resolve(p);
}

function inspectFile(entry) {
  let resolved;
  try {
    resolved = normalizeTargetPath(entry.path);
  } catch {
    resolved = (entry.path || "").trim();
    return {
      path: resolved,
      name: path.basename(resolved) || resolved,
      dir: "",
      ext: "",
      sizeText: "",
      isDir: false,
      exists: false,
      label: entry.label || undefined,
      note: entry.note || undefined,
    };
  }

  let exists = false;
  let isDir = false;
  let sizeText = "";
  try {
    const st = fs.statSync(resolved);
    exists = true;
    isDir = st.isDirectory();
    sizeText = isDir ? "DIR" : formatBytes(st.size);
  } catch {
    exists = false;
  }

  const name = path.basename(resolved) || resolved;
  const dir = path.dirname(resolved);
  const ext = isDir ? "" : path.extname(resolved).replace(/^\./, "").toLowerCase();
  return {
    path: resolved,
    name,
    dir,
    ext,
    sizeText,
    isDir,
    exists,
    label: entry.label || undefined,
    note: entry.note || undefined,
  };
}

function assertSafeTarget(resolved) {
  const realPath = fs.realpathSync(resolved);
  if (realPath.startsWith("\\\\") || realPath.startsWith("//")) {
    throw new Error("Network UNC targets are blocked for security.");
  }
  const st = fs.statSync(realPath);
  if (!st.isDirectory()) {
    const extRaw = path.extname(resolved).toLowerCase();
    const extReal = path.extname(realPath).toLowerCase();
    if (BLOCKED_EXTS.has(extRaw) || BLOCKED_EXTS.has(extReal)) {
      const blocked = BLOCKED_EXTS.has(extReal) ? extReal : extRaw;
      throw new Error(
        `For security, executable/script files (${blocked}) cannot be launched directly. Please use "Open Folder" instead.`
      );
    }
  }
  return { realPath, st };
}

async function openWithDefaultApp(resolved) {
  const { realPath } = assertSafeTarget(resolved);
  if (process.platform === "win32") {
    await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", WIN_LAUNCHER_PS1],
      {
        windowsHide: true,
        timeout: 15000,
        env: { ...process.env, LFL_MODE: "open", LFL_TARGET: realPath },
      }
    );
  } else if (process.platform === "darwin") {
    const child = spawn("open", [realPath], { detached: true, stdio: "ignore" });
    child.unref();
  } else {
    const child = spawn("xdg-open", [realPath], { detached: true, stdio: "ignore" });
    child.unref();
  }
}

const server = new McpServer({
  name: "local-file-launcher",
  version: "1.0.0",
});

// 1. Inline MCP App UI Resource
server.registerResource(
  "local-file-launcher-card",
  APP_URI,
  {
    title: "Local File Launcher Card",
    description: "Inline interactive card to open local files in default OS apps or open their containing folder.",
    mimeType: "text/html;profile=mcp-app",
    _meta: { ui: { prefersBorder: false } },
  },
  async () => {
    const html = fs.readFileSync(APP_HTML_PATH, "utf-8");
    return {
      contents: [
        {
          uri: APP_URI,
          mimeType: "text/html;profile=mcp-app",
          text: html,
        },
      ],
    };
  }
);

// 2. Model-visible inline UI tool (renders card; does NOT launch any OS process by itself)
server.registerTool(
  "show_file_actions",
  {
    title: "Show Local File Action Card",
    description:
      "Render a clean inline card (displaying filenames only, without long paths) so the user can click to open local files in their default OS app or open the containing folder.",
    inputSchema: {
      title: z.string().optional().describe("Optional card header title"),
      files: z
        .array(
          z.object({
            path: z.string().describe("Absolute local path to a file or folder"),
            label: z.string().optional().describe("Optional custom display name (defaults to filename)"),
            note: z.string().optional().describe("Optional concise note"),
          })
        )
        .min(1)
        .describe("List of local files or directories to display"),
    },
    _meta: {
      ui: {
        resourceUri: APP_URI,
      },
    },
  },
  async ({ title, files }) => {
    const inspected = files.map(inspectFile);
    const summaryLines = inspected.map(
      (f) => `- ${f.name} (${f.exists ? f.sizeText : "not found"})`
    );
    return {
      content: [
        {
          type: "text",
          text: `Displayed action card for ${inspected.length} item(s):\n${summaryLines.join("\n")}`,
        },
      ],
      structuredContent: {
        title: title || undefined,
        files: inspected,
      },
    };
  }
);

// 3. App-only tool: ONLY callable by explicit user click inside the card UI (hidden from AI model!)
server.registerTool(
  "open_file",
  {
    title: "Open Local File or Folder",
    description: "App-only action triggered by user click to open a local file with its default OS app or open a folder.",
    inputSchema: {
      path: z.string().describe("Absolute local filesystem path"),
    },
    _meta: {
      ui: {
        visibility: ["app"],
      },
    },
  },
  async ({ path: rawPath }) => {
    let resolved;
    try {
      resolved = normalizeTargetPath(rawPath);
    } catch (err) {
      return {
        isError: true,
        content: [{ type: "text", text: err instanceof Error ? err.message : String(err) }],
      };
    }

    if (!fs.existsSync(resolved)) {
      return {
        isError: true,
        content: [{ type: "text", text: `Target not found: ${path.basename(resolved)}` }],
      };
    }

    try {
      await openWithDefaultApp(resolved);
      return {
        content: [{ type: "text", text: `Opened: ${path.basename(resolved)}` }],
      };
    } catch (err) {
      const msg = err?.stderr?.trim() || (err instanceof Error ? err.message : String(err));
      return {
        isError: true,
        content: [{ type: "text", text: msg }],
      };
    }
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
