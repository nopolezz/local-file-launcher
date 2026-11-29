import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import fs from "node:fs";
import path from "node:path";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath, pathToFileURL } from "node:url";

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Works identically whether executed from dist/server.mjs or src/server.mjs
const PLUGIN_ROOT = path.resolve(__dirname, "..");
const APP_HTML_PATH = path.join(PLUGIN_ROOT, "dist", "app.html");
const WIN_LAUNCHER_PS1 = path.join(PLUGIN_ROOT, "win_launch.ps1");
const APP_URI = "ui://local-file-launcher/card.html";

// Pure binary executables / installers / shell shortcuts: blocked from BOTH direct execution AND text editors
const BINARY_EXECUTABLE_EXTS = new Set([
  ".exe", ".msi", ".msp", ".com", ".scr", ".hta", ".cpl", ".lnk", ".pif", ".jar", ".dll",
  ".url", ".scf", ".chm", ".msc", ".appref-ms", ".iso", ".vhd", ".vhdx",
  ".app", ".dmg", ".pkg", ".run", ".appimage", ".desktop",
]);

// Script/code extensions that would EXECUTE if passed to OS shell "open", so blocked from mode="default"
// (but safe to view/edit in Antigravity fileView or allowlisted text/code editors!)
const SCRIPT_EXEC_EXTS = new Set([
  ".bat", ".cmd", ".ps1", ".psm1", ".psd1", ".ps2", ".vbs", ".vbe", ".vb",
  ".js", ".mjs", ".cjs", ".jse", ".wsf", ".wsh", ".reg", ".inf",
  ".py", ".pyw", ".sh", ".bash", ".zsh", ".command",
]);

// Combined blocklist for mode="default" (ShellExecuteW / open / xdg-open)
const BLOCKED_EXTS = new Set([...BINARY_EXECUTABLE_EXTS, ...SCRIPT_EXEC_EXTS]);

// Code, text, markup, config, and script source extensions suited for IDE/editor opening
const TEXT_CODE_EXTS = new Set([
  // Plain text & docs
  ".txt", ".md", ".mdx", ".rst", ".log", ".tex", ".org", ".adoc",
  // Config & structured data
  ".json", ".jsonc", ".json5", ".yaml", ".yml", ".toml", ".ini", ".cfg", ".conf",
  ".env", ".properties", ".xml", ".csv", ".tsv", ".sql", ".graphql", ".gql", ".prisma",
  ".gitignore", ".gitattributes", ".editorconfig", ".npmrc", ".eslintrc", ".prettierrc",
  // Web & UI
  ".html", ".htm", ".css", ".scss", ".sass", ".less", ".vue", ".svelte", ".astro", ".jsx", ".tsx", ".svg",
  // Programming languages
  ".js", ".mjs", ".cjs", ".ts", ".mts", ".cts", ".py", ".pyw", ".rb", ".php",
  ".java", ".kt", ".kts", ".scala", ".go", ".rs", ".c", ".h", ".cpp", ".cc", ".cxx", ".hpp",
  ".cs", ".swift", ".m", ".mm", ".dart", ".lua", ".r", ".jl", ".ex", ".exs", ".erl", ".hs",
  ".clj", ".pl", ".pm", ".groovy", ".zig", ".nim", ".v", ".sol",
  // Shell, build, and script sources
  ".ps1", ".psm1", ".psd1", ".ps2", ".bat", ".cmd", ".sh", ".bash", ".zsh", ".fish",
  ".command", ".vbs", ".vb", ".mk", ".cmake", ".gradle", ".reg", ".inf", ".dockerfile",
]);

const TEXT_BASENAMES = new Set([
  "dockerfile", "makefile", "license", "readme", "changelog", "authors",
  "procfile", "gemfile", "jenkinsfile", "caddyfile", ".gitignore", ".env",
  ".editorconfig", ".dockerignore", ".npmignore",
]);

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function assertNoInvalidColon(p) {
  if (process.platform === "win32") {
    // Allow only a single Windows drive prefix (e.g. C:\ or D:/)
    const rest = /^[a-zA-Z]:/.test(p) ? p.slice(2) : p;
    if (rest.includes(":")) {
      throw new Error("Alternate data streams and invalid colon paths are blocked for security.");
    }
  }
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

  assertNoInvalidColon(p);
  return path.resolve(p);
}

function classifyItem(resolved, isDir) {
  if (isDir) {
    return { kind: "dir", canDefaultOpen: true, canEditorOpen: false };
  }
  const dotExt = path.extname(resolved).toLowerCase();
  const baseLower = path.basename(resolved).toLowerCase();
  const isText = TEXT_CODE_EXTS.has(dotExt) || (!dotExt && TEXT_BASENAMES.has(baseLower));
  const isBlockedDefault = BLOCKED_EXTS.has(dotExt);
  const isBinaryExec = BINARY_EXECUTABLE_EXTS.has(dotExt);

  if (isBinaryExec) {
    return { kind: "executable", canDefaultOpen: false, canEditorOpen: false };
  }
  if (isText) {
    return { kind: "text", canDefaultOpen: !isBlockedDefault, canEditorOpen: true };
  }
  return { kind: "binary", canDefaultOpen: !isBlockedDefault, canEditorOpen: false };
}

function inspectFile(entry) {
  let resolved;
  try {
    resolved = normalizeTargetPath(entry.path);
  } catch {
    resolved = (entry.path || "").trim();
    return {
      path: resolved,
      fileUri: "",
      name: path.basename(resolved) || resolved,
      dir: "",
      dirExists: false,
      ext: "",
      sizeText: "",
      isDir: false,
      exists: false,
      kind: "binary",
      canDefaultOpen: false,
      canEditorOpen: false,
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
  let dirExists = false;
  try {
    dirExists = Boolean(dir) && fs.existsSync(dir);
  } catch {
    dirExists = false;
  }
  const ext = isDir ? "" : path.extname(resolved).replace(/^\./, "").toLowerCase();
  const { kind, canDefaultOpen, canEditorOpen } = classifyItem(resolved, isDir);
  let fileUri = "";
  try {
    fileUri = pathToFileURL(resolved).href;
  } catch {
    fileUri = "";
  }

  return {
    path: resolved,
    fileUri,
    name,
    dir,
    dirExists,
    ext,
    sizeText,
    isDir,
    exists,
    kind,
    canDefaultOpen,
    canEditorOpen,
    label: entry.label || undefined,
    note: entry.note || undefined,
  };
}

// --- Auto-detect installed local text/code editors (cached once per server lifecycle) ---
function findFirstExisting(paths) {
  for (const p of paths) {
    if (!p) continue;
    try {
      if (fs.existsSync(p)) return p;
    } catch {
      // ignore permission errors
    }
  }
  return null;
}

function findInPathDirs(pathDirs, fileNames, parentExeName) {
  for (const d of pathDirs) {
    for (const fn of fileNames) {
      const candidate = path.join(d, fn);
      try {
        if (fs.existsSync(candidate)) {
          if (parentExeName) {
            const parentExe = path.resolve(d, "..", parentExeName);
            if (fs.existsSync(parentExe)) return parentExe;
            const sameDirExe = path.join(d, parentExeName);
            if (fs.existsSync(sameDirExe)) return sameDirExe;
          } else {
            return candidate;
          }
        }
      } catch {
        // ignore
      }
    }
  }
  return null;
}

function detectLocalEditors() {
  const found = [];
  const pathDirs = (process.env.PATH || "").split(path.delimiter).filter(Boolean);

  if (process.platform === "win32") {
    const localApp = process.env.LOCALAPPDATA || "";
    const progFiles = process.env.ProgramFiles || "C:\\Program Files";
    const progFiles86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
    const sysRoot = process.env.SystemRoot || "C:\\Windows";

    const vscodeExe =
      findInPathDirs(pathDirs, ["code.cmd", "code.exe", "Code.exe"], "Code.exe") ||
      findFirstExisting([
        localApp && path.join(localApp, "Programs", "Microsoft VS Code", "Code.exe"),
        path.join(progFiles, "Microsoft VS Code", "Code.exe"),
      ]);
    if (vscodeExe) {
      found.push({ id: "vscode", name: "VS Code", nameZh: "VS Code", cmd: vscodeExe, args: [], supportsDir: true });
    }

    const cursorExe =
      findInPathDirs(pathDirs, ["cursor.cmd", "cursor.exe", "Cursor.exe"], "Cursor.exe") ||
      findFirstExisting([
        localApp && path.join(localApp, "Programs", "cursor", "Cursor.exe"),
        path.join(progFiles, "cursor", "Cursor.exe"),
      ]);
    if (cursorExe) {
      found.push({ id: "cursor", name: "Cursor", nameZh: "Cursor", cmd: cursorExe, args: [], supportsDir: true });
    }

    const windsurfExe =
      findInPathDirs(pathDirs, ["windsurf.cmd", "windsurf.exe", "Windsurf.exe"], "Windsurf.exe") ||
      findFirstExisting([
        localApp && path.join(localApp, "Programs", "Windsurf", "Windsurf.exe"),
      ]);
    if (windsurfExe) {
      found.push({ id: "windsurf", name: "Windsurf", nameZh: "Windsurf", cmd: windsurfExe, args: [], supportsDir: true });
    }

    const nppExe =
      findInPathDirs(pathDirs, ["notepad++.exe"], null) ||
      findFirstExisting([
        path.join(progFiles, "Notepad++", "notepad++.exe"),
        path.join(progFiles86, "Notepad++", "notepad++.exe"),
      ]);
    if (nppExe) {
      found.push({ id: "notepadpp", name: "Notepad++", nameZh: "Notepad++", cmd: nppExe, args: [], supportsDir: false });
    }

    const sublExe =
      findInPathDirs(pathDirs, ["subl.exe", "sublime_text.exe"], null) ||
      findFirstExisting([
        path.join(progFiles, "Sublime Text", "sublime_text.exe"),
        path.join(progFiles, "Sublime Text 3", "sublime_text.exe"),
      ]);
    if (sublExe) {
      found.push({ id: "sublime", name: "Sublime Text", nameZh: "Sublime Text", cmd: sublExe, args: [], supportsDir: true });
    }

    const notepadExe = findFirstExisting([path.join(sysRoot, "System32", "notepad.exe")]);
    if (notepadExe) {
      found.push({ id: "notepad", name: "Notepad", nameZh: "记事本", cmd: notepadExe, args: [], supportsDir: false });
    }
  } else if (process.platform === "darwin") {
    const macApps = [
      { id: "vscode", name: "VS Code", nameZh: "VS Code", app: "/Applications/Visual Studio Code.app", macName: "Visual Studio Code", supportsDir: true },
      { id: "cursor", name: "Cursor", nameZh: "Cursor", app: "/Applications/Cursor.app", macName: "Cursor", supportsDir: true },
      { id: "sublime", name: "Sublime Text", nameZh: "Sublime Text", app: "/Applications/Sublime Text.app", macName: "Sublime Text", supportsDir: true },
    ];
    for (const a of macApps) {
      if (fs.existsSync(a.app)) {
        found.push({ id: a.id, name: a.name, nameZh: a.nameZh, cmd: "open", args: ["-a", a.macName], supportsDir: a.supportsDir });
      }
    }
    found.push({ id: "textedit", name: "TextEdit", nameZh: "文本编辑", cmd: "open", args: ["-a", "TextEdit"], supportsDir: false });
  } else {
    const linuxBins = [
      { id: "vscode", name: "VS Code", nameZh: "VS Code", bins: ["code"], supportsDir: true },
      { id: "cursor", name: "Cursor", nameZh: "Cursor", bins: ["cursor"], supportsDir: true },
      { id: "sublime", name: "Sublime Text", nameZh: "Sublime Text", bins: ["subl"], supportsDir: true },
      { id: "gedit", name: "Text Editor", nameZh: "文本编辑器", bins: ["gnome-text-editor", "gedit", "kate", "mousepad"], supportsDir: false },
    ];
    for (const item of linuxBins) {
      const binPath = findInPathDirs(pathDirs, item.bins, null);
      if (binPath) {
        found.push({ id: item.id, name: item.name, nameZh: item.nameZh, cmd: binPath, args: [], supportsDir: item.supportsDir });
      }
    }
  }

  return found;
}

const DETECTED_EDITORS = detectLocalEditors();
const EDITOR_MAP = new Map(DETECTED_EDITORS.map((e) => [e.id, e]));
const PUBLIC_EDITORS = DETECTED_EDITORS.map(({ id, name, nameZh, supportsDir }) => ({
  id,
  name,
  nameZh,
  supportsDir,
}));

function assertSafeTarget(resolved) {
  assertNoInvalidColon(resolved);
  const realPath = fs.realpathSync(resolved);
  assertNoInvalidColon(realPath);
  if (realPath.startsWith("\\\\") || realPath.startsWith("//")) {
    throw new Error("Network UNC targets are blocked for security.");
  }
  const st = fs.statSync(realPath);
  if (!st.isDirectory()) {
    const extRaw = path.extname(resolved).toLowerCase();
    const extReal = path.extname(realPath).toLowerCase();
    if (BLOCKED_EXTS.has(extRaw) || BLOCKED_EXTS.has(extReal)) {
      const blocked = BLOCKED_EXTS.has(extReal) ? extReal : extRaw;
      const hint = SCRIPT_EXEC_EXTS.has(blocked)
        ? `For security, script files (${blocked}) cannot be executed directly. Please open with an editor or "Open Folder" instead.`
        : `For security, executable/script files (${blocked}) cannot be launched directly. Please use "Open Folder" instead.`;
      throw new Error(hint);
    }
  }
  return { realPath, st };
}

function assertSafeEditorTarget(resolved, editor) {
  assertNoInvalidColon(resolved);
  const realPath = fs.realpathSync(resolved);
  assertNoInvalidColon(realPath);
  if (realPath.startsWith("\\\\") || realPath.startsWith("//")) {
    throw new Error("Network UNC targets are blocked for security.");
  }
  const st = fs.statSync(realPath);
  if (st.isDirectory()) {
    if (!editor.supportsDir) {
      throw new Error(`${editor.name} does not support opening folders directly.`);
    }
    return { realPath, st };
  }
  const extRaw = path.extname(resolved).toLowerCase();
  const extReal = path.extname(realPath).toLowerCase();
  if (BINARY_EXECUTABLE_EXTS.has(extRaw) || BINARY_EXECUTABLE_EXTS.has(extReal)) {
    const blocked = BINARY_EXECUTABLE_EXTS.has(extReal) ? extReal : extRaw;
    throw new Error(`For security, binary executables (${blocked}) cannot be opened in an editor. Use "Open Folder" instead.`);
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

async function openWithEditor(resolved, editorId) {
  const editor = editorId ? EDITOR_MAP.get(editorId) : DETECTED_EDITORS[0];
  if (!editor) {
    throw new Error(
      editorId
        ? `Requested editor "${editorId}" is not available on this machine.`
        : "No local text editor was detected on this machine."
    );
  }
  const { realPath } = assertSafeEditorTarget(resolved, editor);
  // Spawn the allowlisted GUI editor directly (shell: false) — never executes target file
  const child = spawn(editor.cmd, [...editor.args, realPath], {
    detached: true,
    stdio: "ignore",
    windowsHide: false,
  });
  child.unref();
  return editor;
}

const server = new McpServer({
  name: "local-file-launcher",
  version: "1.1.0",
});

// 1. Inline MCP App UI Resource
server.registerResource(
  "local-file-launcher-card",
  APP_URI,
  {
    title: "Local File Launcher Card",
    description: "Inline interactive card to open local files in Antigravity, detected local editors, default OS apps, or their containing folder.",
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
      "Render a clean inline card (displaying filenames only, without long paths) so the user can open code/text files in Antigravity or detected local editors, open office/PDF/image/archive files in their default OS app, or open the containing folder.",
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
        editors: PUBLIC_EDITORS,
      },
    };
  }
);

// 3. App-only tool: ONLY callable by explicit user click inside the card UI (hidden from AI model!)
server.registerTool(
  "open_file",
  {
    title: "Open Local File or Folder",
    description: "App-only action triggered by user click to open a local file with its default OS app, an allowlisted local editor, or open a folder.",
    inputSchema: {
      path: z.string().describe("Absolute local filesystem path"),
      mode: z.enum(["default", "editor"]).optional().describe("Launch mode: 'default' (OS default app) or 'editor' (safe local text/code editor)"),
      editorId: z.string().optional().describe("Allowlisted local editor ID when mode is 'editor'"),
    },
    _meta: {
      ui: {
        visibility: ["app"],
      },
    },
  },
  async ({ path: rawPath, mode = "default", editorId }) => {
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
      if (mode === "editor") {
        const editor = await openWithEditor(resolved, editorId);
        return {
          content: [{ type: "text", text: `Opened in ${editor.name}: ${path.basename(resolved)}` }],
        };
      }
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
