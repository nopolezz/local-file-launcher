import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";
import { z } from "zod";

type FileKind = "dir" | "text" | "binary" | "executable";

interface EditorInfo {
  id: string;
  name: string;
  nameZh?: string;
  supportsDir: boolean;
}

interface FileItem {
  path: string;
  fileUri?: string;
  name: string;
  dir: string;
  dirExists?: boolean;
  ext: string;
  sizeText: string;
  isDir: boolean;
  exists: boolean;
  kind?: FileKind;
  canDefaultOpen?: boolean;
  canEditorOpen?: boolean;
  label?: string;
  note?: string;
}

interface CardData {
  title?: string;
  files: FileItem[];
  editors?: EditorInfo[];
}

const AuxPaneResultSchema = z
  .object({ isError: z.boolean().optional() })
  .passthrough();

const I18N = {
  zh: {
    loading: "正在加载文件列表…",
    empty: "暂无可操作的文件",
    defaultTitleOne: "文件快捷操作",
    defaultTitleMany: (n: number) => `文件快捷操作（${n} 个）`,
    missing: "文件不存在",
    dirSize: "文件夹",
    openFile: "默认打开",
    openInIde: "编辑器打开",
    openFolder: "打开文件夹",
    openContaining: "打开所在目录",
    rowFolder: "所在目录",
    openWithBtn: "打开方式",
    openWithLabel: "打开方式：",
    optAntigravity: "Antigravity 侧边栏",
    optDefaultApp: "系统默认软件",
    optOpenDir: "所在目录",
    openTitle: "使用系统默认软件直接打开",
    openIdeTitle: "在 Antigravity 侧边栏打开（非工作区文件将自动改用本机编辑器）",
    openExecFolderTitle: "出于安全限制，可执行程序仅支持打开所在目录查看",
    folderTitle: "打开文件所在目录",
    openWithTitle: "选择其他打开方式",
    openedFile: (name: string) => `已打开：${name} ✓`,
    openedInIde: (name: string) => `已在 Antigravity 打开：${name} ✓`,
    openedWithEditor: (ed: string, name: string) => `已用 ${ed} 打开：${name} ✓`,
    ideUnavailable: "侧边栏无法直接打开该文件（可能不在当前工作区），请选用下方本机编辑器",
    noEditorAvailable: "未检测到可用的本机文本编辑器，请打开所在目录查看",
    openedDir: "已打开所在目录 ✓",
    failed: "操作失败",
    callFailed: (m: string) => `调用失败：${m}`,
    initFailed: (m: string) => `初始化失败：${m}`,
  },
  en: {
    loading: "Loading files…",
    empty: "No files to display",
    defaultTitleOne: "Quick File Actions",
    defaultTitleMany: (n: number) => `Quick File Actions (${n})`,
    missing: "Not found",
    dirSize: "Folder",
    openFile: "Open",
    openInIde: "Open in Editor",
    openFolder: "Open Folder",
    openContaining: "Open Folder",
    rowFolder: "Folder",
    openWithBtn: "Open With",
    openWithLabel: "Open with:",
    optAntigravity: "Antigravity Pane",
    optDefaultApp: "System Default",
    optOpenDir: "Open Folder",
    openTitle: "Open with default OS application",
    openIdeTitle: "Open in Antigravity side pane (falls back to local editor if outside workspace)",
    openExecFolderTitle: "For security, executables open their containing folder instead of launching",
    folderTitle: "Open containing directory",
    openWithTitle: "Choose how to open",
    openedFile: (name: string) => `Opened: ${name} ✓`,
    openedInIde: (name: string) => `Opened in Antigravity: ${name} ✓`,
    openedWithEditor: (ed: string, name: string) => `Opened with ${ed}: ${name} ✓`,
    ideUnavailable: "Cannot open in Antigravity pane (file may be outside workspace); choose a local editor below",
    noEditorAvailable: "No local text editor detected; try Open Folder instead",
    openedDir: "Opened folder ✓",
    failed: "Action failed",
    callFailed: (m: string) => `Failed: ${m}`,
    initFailed: (m: string) => `Init failed: ${m}`,
  },
};

let lang: "zh" | "en" =
  typeof navigator !== "undefined" && navigator.language?.toLowerCase().startsWith("zh")
    ? "zh"
    : "en";
let lastData: CardData | undefined;
let expandedRowIdx: number | null = null;

function t() {
  return I18N[lang];
}

function editorDisplayName(ed: EditorInfo): string {
  return lang === "zh" && ed.nameZh ? ed.nameZh : ed.name;
}

function syncLocale(locale?: string) {
  if (!locale) return;
  const next: "zh" | "en" = locale.toLowerCase().startsWith("zh") ? "zh" : "en";
  if (next !== lang) {
    lang = next;
    if (lastData) render(lastData);
  }
}

const root = document.getElementById("root")!;
let statusTimer: number | undefined;

function showStatus(msg: string, kind: "ok" | "err" = "ok") {
  const el = document.getElementById("status-bar");
  if (!el) return;
  el.textContent = msg;
  el.className = `status-bar show ${kind}`;
  if (statusTimer) window.clearTimeout(statusTimer);
  statusTimer = window.setTimeout(() => {
    el.className = "status-bar";
  }, kind === "err" ? 4800 : 2800);
}

const DATA_EXTS = new Set(["json", "jsonc", "json5", "yaml", "yml", "toml", "ini", "cfg", "conf", "env", "xml", "sql", "graphql", "prisma"]);
const TXT_EXTS = new Set(["txt", "md", "mdx", "rst", "log", "tex", "org", "adoc"]);

function badgeMeta(item: FileItem): { text: string; cls: string } {
  if (item.isDir) return { text: "DIR", cls: "badge-dir" };
  if (item.kind === "executable") {
    return { text: (item.ext || "EXE").slice(0, 4).toUpperCase(), cls: "badge-exec" };
  }
  const e = (item.ext || "").toLowerCase();
  if (e === "pptx" || e === "ppt") return { text: "PPT", cls: "badge-ppt" };
  if (e === "docx" || e === "doc") return { text: "DOC", cls: "badge-doc" };
  if (e === "xlsx" || e === "xls" || e === "csv") return { text: e === "csv" ? "CSV" : "XLS", cls: "badge-xls" };
  if (e === "pdf") return { text: "PDF", cls: "badge-pdf" };
  if (["png", "jpg", "jpeg", "webp", "svg", "gif"].includes(e)) return { text: e === "svg" ? "SVG" : "IMG", cls: "badge-img" };
  if (["zip", "rar", "7z", "tar", "gz"].includes(e)) return { text: "ZIP", cls: "badge-zip" };
  if (TXT_EXTS.has(e)) return { text: e.slice(0, 4).toUpperCase(), cls: "badge-txt" };
  if (DATA_EXTS.has(e)) return { text: e.slice(0, 4).toUpperCase(), cls: "badge-data" };
  if (item.kind === "text") {
    return { text: (e || "TXT").slice(0, 4).toUpperCase(), cls: "badge-code" };
  }
  return { text: (e || "FILE").slice(0, 4).toUpperCase(), cls: "badge-other" };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const app = new App({ name: "local-file-launcher", version: "1.1.1" }, {});

async function tryOpenInAntigravity(item: FileItem): Promise<boolean> {
  if (!item.fileUri) return false;
  try {
    const res = await app.request(
      {
        method: "com.google.antigravity/toggle-aux-pane",
        params: { tabType: "fileView", uri: item.fileUri },
      },
      AuxPaneResultSchema
    );
    return !res?.isError;
  } catch {
    return false;
  }
}

async function callServerOpen(
  btn: HTMLButtonElement,
  args: { path: string; mode?: "default" | "editor"; editorId?: string },
  okMsg: string
) {
  btn.disabled = true;
  try {
    const res = await app.callServerTool({
      name: "open_file",
      arguments: args,
    });
    if (res.isError) {
      const text = res.content?.find((c) => c.type === "text") as { text?: string } | undefined;
      showStatus(text?.text || t().failed, "err");
      return false;
    }
    showStatus(okMsg, "ok");
    return true;
  } catch (err) {
    showStatus(t().callFailed(err instanceof Error ? err.message : String(err)), "err");
    return false;
  } finally {
    btn.disabled = false;
  }
}

async function openTextSmart(btn: HTMLButtonElement, item: FileItem, editors: EditorInfo[]) {
  const L = t();
  btn.disabled = true;
  try {
    const openedInPane = await tryOpenInAntigravity(item);
    if (openedInPane) {
      showStatus(L.openedInIde(item.name), "ok");
      return;
    }
  } finally {
    btn.disabled = false;
  }

  // Fallback to first detected local editor (VS Code / Cursor / Notepad++ / Notepad)
  const fallbackEd = editors[0];
  if (fallbackEd) {
    const edName = editorDisplayName(fallbackEd);
    await callServerOpen(
      btn,
      { path: item.path, mode: "editor", editorId: fallbackEd.id },
      L.openedWithEditor(edName, item.name)
    );
    return;
  }

  if (item.canDefaultOpen) {
    await callServerOpen(btn, { path: item.path, mode: "default" }, L.openedFile(item.name));
    return;
  }

  showStatus(L.noEditorAvailable, "err");
}

function getTrayOptions(item: FileItem, editors: EditorInfo[]) {
  const L = t();
  const opts: Array<{ kind: "antigravity" | "editor" | "default"; id?: string; label: string }> = [];

  if (item.isDir) {
    for (const ed of editors) {
      if (ed.supportsDir) {
        opts.push({ kind: "editor", id: ed.id, label: editorDisplayName(ed) });
      }
    }
    return opts;
  }

  if (item.kind === "text" || item.canEditorOpen) {
    if (item.fileUri) {
      opts.push({ kind: "antigravity", label: L.optAntigravity });
    }
    for (const ed of editors) {
      opts.push({ kind: "editor", id: ed.id, label: editorDisplayName(ed) });
    }
    if (item.canDefaultOpen) {
      opts.push({ kind: "default", label: L.optDefaultApp });
    }
  }
  return opts;
}

function renderLoading() {
  root.innerHTML = `<div class="card"><div class="loading">${escapeHtml(t().loading)}</div></div>`;
}

function render(data: CardData | undefined) {
  lastData = data;
  const files = data?.files || [];
  const editors = data?.editors || [];
  if (!files.length) {
    root.innerHTML = `<div class="card"><div class="empty">${escapeHtml(t().empty)}</div></div>`;
    return;
  }
  if (expandedRowIdx !== null && expandedRowIdx >= files.length) {
    expandedRowIdx = null;
  }

  const L = t();
  const title = data?.title || (files.length === 1 ? L.defaultTitleOne : L.defaultTitleMany(files.length));
  const firstDir = files[0]?.dir || "";
  const firstDirExists = files[0]?.dirExists !== false;
  const allSameDir = files.length > 0 && Boolean(firstDir) && files.every((f) => f.dir === firstDir);

  const iconOpenExt = `<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 3h6v6M17 3l-8 8M15 11v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4"/></svg>`;
  const iconCode = `<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 6l-4 4 4 4M13 6l4 4-4 4M11 4l-2 12"/></svg>`;
  const iconFolder = `<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 5.5a2 2 0 0 1 2-2H8l2 2h5.5a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-9z"/></svg>`;
  const iconChevron = `<svg class="chev" viewBox="0 0 20 20" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 7.5L10 12l4.5-4.5"/></svg>`;

  const rowsHtml = files
    .map((f, i) => {
      const b = badgeMeta(f);
      const displayName = f.label || f.name;
      const sizeDisplay = f.isDir ? L.dirSize : f.sizeText;
      const missingHtml = f.exists ? "" : `<span class="missing">${escapeHtml(L.missing)}</span>`;

      const isText = !f.isDir && (f.kind === "text" || f.canEditorOpen);
      const isExec = !f.isDir && f.kind === "executable";
      const trayOpts = f.exists ? getTrayOptions(f, editors) : [];
      const hasTray = trayOpts.length > 0;
      const isExpanded = hasTray && expandedRowIdx === i;

      let primaryAct = "open";
      let primaryLabel = L.openFile;
      let primaryIcon = iconOpenExt;
      let primaryTitle = L.openTitle;
      let primaryDisabled = !f.exists;

      if (f.isDir) {
        primaryAct = "open";
        primaryLabel = L.openFolder;
        primaryIcon = iconFolder;
        primaryTitle = L.folderTitle;
      } else if (isText) {
        primaryAct = "open-smart-text";
        primaryLabel = L.openInIde;
        primaryIcon = iconCode;
        primaryTitle = L.openIdeTitle;
      } else if (isExec) {
        primaryAct = "row-dir";
        primaryLabel = L.openContaining;
        primaryIcon = iconFolder;
        primaryTitle = L.openExecFolderTitle;
        primaryDisabled = f.dirExists === false;
      }

      const openWithBtn = hasTray
        ? `<button class="btn btn-secondary btn-caret ${isExpanded ? "active" : ""}" data-act="toggle-tray" data-idx="${i}" aria-expanded="${isExpanded}" title="${escapeHtml(L.openWithTitle)}">
             <span>${escapeHtml(L.openWithBtn)}</span>
             ${iconChevron}
           </button>`
        : "";

      const rowDirBtn = !allSameDir && !f.isDir && !isExec
        ? `<button class="btn btn-secondary" data-act="row-dir" data-idx="${i}" ${f.dirExists === false ? "disabled" : ""} title="${escapeHtml(L.folderTitle)}">
             ${iconFolder}
             <span>${escapeHtml(L.rowFolder)}</span>
           </button>`
        : "";

      const trayHtml = isExpanded
        ? `<div class="tray" data-tray-idx="${i}">
             <span class="tray-label">${escapeHtml(L.openWithLabel)}</span>
             <div class="tray-pills">
               ${trayOpts
                 .map((opt) => {
                   if (opt.kind === "antigravity") {
                     return `<button class="pill pill-accent" data-act="tray-ide" data-idx="${i}">${escapeHtml(opt.label)}</button>`;
                   }
                   if (opt.kind === "editor") {
                     return `<button class="pill" data-act="tray-editor" data-idx="${i}" data-editor="${escapeHtml(opt.id || "")}">${escapeHtml(opt.label)}</button>`;
                   }
                   return `<button class="pill" data-act="tray-default" data-idx="${i}">${escapeHtml(opt.label)}</button>`;
                 })
                 .join("")}
             </div>
           </div>`
        : "";

      return `
        <div class="row-wrap ${f.exists ? "" : "row-missing"}" data-idx="${i}">
          <div class="row">
            <div class="badge ${b.cls}">${escapeHtml(b.text)}</div>
            <div class="info">
              <div class="name-line">
                <span class="fname">${escapeHtml(displayName)}</span>
                ${missingHtml}
              </div>
              ${sizeDisplay ? `<div class="meta">${escapeHtml(sizeDisplay)}</div>` : ""}
            </div>
            <div class="actions">
              <button class="btn ${isExec ? "btn-secondary" : "btn-primary"}" data-act="${primaryAct}" data-idx="${i}" ${primaryDisabled ? "disabled" : ""} title="${escapeHtml(primaryTitle)}">
                ${primaryIcon}
                <span>${escapeHtml(primaryLabel)}</span>
              </button>
              ${openWithBtn}
              ${rowDirBtn}
            </div>
          </div>
          ${trayHtml}
        </div>
      `;
    })
    .join("");

  const headerDirBtn = allSameDir
    ? `<button class="btn btn-secondary btn-sm" data-act="open-dir" ${firstDirExists ? "" : "disabled"} title="${escapeHtml(L.folderTitle)}">
         ${iconFolder}
         <span>${escapeHtml(L.openContaining)}</span>
       </button>`
    : "";

  root.innerHTML = `
    <div class="card">
      <div class="header">
        <div class="header-title">
          <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 5.5a2 2 0 0 1 2-2H8l2 2h5.5a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-9z"/></svg>
          <span>${escapeHtml(title)}</span>
        </div>
        ${headerDirBtn}
      </div>
      <div class="list">${rowsHtml}</div>
      <div id="status-bar" class="status-bar"></div>
    </div>
  `;

  root.querySelectorAll<HTMLButtonElement>("button[data-act]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const act = btn.dataset.act;
      if (act === "open-dir" && firstDir) {
        await callServerOpen(btn, { path: firstDir, mode: "default" }, L.openedDir);
        return;
      }
      const idx = Number(btn.dataset.idx);
      const item = files[idx];
      if (!item) return;

      if (act === "toggle-tray") {
        expandedRowIdx = expandedRowIdx === idx ? null : idx;
        render(lastData);
        return;
      }
      if (act === "open") {
        await callServerOpen(btn, { path: item.path, mode: "default" }, L.openedFile(item.name));
      } else if (act === "open-smart-text") {
        await openTextSmart(btn, item, editors);
      } else if (act === "row-dir") {
        await callServerOpen(btn, { path: item.dir, mode: "default" }, L.openedDir);
      } else if (act === "tray-ide") {
        btn.disabled = true;
        try {
          const ok = await tryOpenInAntigravity(item);
          if (ok) {
            showStatus(L.openedInIde(item.name), "ok");
          } else {
            showStatus(L.ideUnavailable, "err");
          }
        } finally {
          btn.disabled = false;
        }
      } else if (act === "tray-editor") {
        const edId = btn.dataset.editor || "";
        const edObj = editors.find((e) => e.id === edId);
        const edName = edObj ? editorDisplayName(edObj) : edId;
        await callServerOpen(
          btn,
          { path: item.path, mode: "editor", editorId: edId },
          L.openedWithEditor(edName, item.name)
        );
      } else if (act === "tray-default") {
        await callServerOpen(btn, { path: item.path, mode: "default" }, L.openedFile(item.name));
      }
    });
  });
}

app.ontoolinput = () => renderLoading();
app.ontoolresult = (result) => {
  expandedRowIdx = null;
  const sc = (result as { structuredContent?: CardData }).structuredContent;
  render(sc);
};
app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  if (ctx.locale) syncLocale(ctx.locale);
};

async function init() {
  renderLoading();
  await app.connect();
  const ctx = app.getHostContext();
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  if (ctx?.locale) syncLocale(ctx.locale);
}

init().catch((err) => {
  root.innerHTML = `<div class="card"><div class="empty">${escapeHtml(t().initFailed(String(err)))}</div></div>`;
});
