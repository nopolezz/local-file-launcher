import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";

interface FileItem {
  path: string;
  name: string;
  dir: string;
  ext: string;
  sizeText: string;
  isDir: boolean;
  exists: boolean;
  label?: string;
  note?: string;
}

interface CardData {
  title?: string;
  files: FileItem[];
}

const I18N = {
  zh: {
    loading: "正在加载文件列表…",
    empty: "暂无可操作的文件",
    defaultTitleOne: "文件快捷操作",
    defaultTitleMany: (n: number) => `文件快捷操作（${n} 个）`,
    missing: "文件不存在",
    dirSize: "文件夹",
    openFile: "默认打开",
    openFolder: "打开文件夹",
    openContaining: "打开所在目录",
    rowFolder: "所在目录",
    openTitle: "使用系统默认软件直接打开",
    folderTitle: "打开文件所在目录",
    openedFile: (name: string) => `已打开：${name} ✓`,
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
    openFolder: "Open Folder",
    openContaining: "Open Folder",
    rowFolder: "Folder",
    openTitle: "Open with default OS application",
    folderTitle: "Open containing directory",
    openedFile: (name: string) => `Opened: ${name} ✓`,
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

function t() {
  return I18N[lang];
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
  }, kind === "err" ? 4500 : 2600);
}

function badgeMeta(item: FileItem): { text: string; cls: string } {
  if (item.isDir) return { text: "DIR", cls: "badge-dir" };
  const e = (item.ext || "").toLowerCase();
  if (e === "pptx" || e === "ppt") return { text: "PPT", cls: "badge-ppt" };
  if (e === "docx" || e === "doc") return { text: "DOC", cls: "badge-doc" };
  if (e === "xlsx" || e === "xls" || e === "csv") return { text: "XLS", cls: "badge-xls" };
  if (e === "pdf") return { text: "PDF", cls: "badge-pdf" };
  if (["png", "jpg", "jpeg", "webp", "svg", "gif"].includes(e)) return { text: "IMG", cls: "badge-img" };
  if (["zip", "rar", "7z", "tar", "gz"].includes(e)) return { text: "ZIP", cls: "badge-zip" };
  return { text: (e || "FILE").slice(0, 4).toUpperCase(), cls: "badge-other" };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const app = new App({ name: "local-file-launcher", version: "1.0.0" }, {});

async function callAction(btn: HTMLButtonElement, filePath: string, okMsg: string) {
  btn.disabled = true;
  try {
    const res = await app.callServerTool({
      name: "open_file",
      arguments: { path: filePath },
    });
    if (res.isError) {
      const text = res.content?.find((c) => c.type === "text") as { text?: string } | undefined;
      showStatus(text?.text || t().failed, "err");
    } else {
      showStatus(okMsg, "ok");
    }
  } catch (err) {
    showStatus(t().callFailed(err instanceof Error ? err.message : String(err)), "err");
  } finally {
    btn.disabled = false;
  }
}

function renderLoading() {
  root.innerHTML = `<div class="card"><div class="loading">${escapeHtml(t().loading)}</div></div>`;
}

function render(data: CardData | undefined) {
  lastData = data;
  const files = data?.files || [];
  if (!files.length) {
    root.innerHTML = `<div class="card"><div class="empty">${escapeHtml(t().empty)}</div></div>`;
    return;
  }

  const L = t();
  const title = data?.title || (files.length === 1 ? L.defaultTitleOne : L.defaultTitleMany(files.length));
  const firstDir = files[0]?.dir || "";
  const allSameDir = files.length > 0 && Boolean(firstDir) && files.every((f) => f.dir === firstDir);

  const rowsHtml = files
    .map((f, i) => {
      const b = badgeMeta(f);
      const displayName = f.label || f.name;
      const sizeDisplay = f.isDir ? L.dirSize : f.sizeText;
      const metaParts = [sizeDisplay, f.note].filter(Boolean);
      const missingHtml = f.exists ? "" : `<span class="missing">${escapeHtml(L.missing)}</span>`;
      const openLabel = f.isDir ? L.openFolder : L.openFile;

      const rowDirBtn = !allSameDir && !f.isDir
        ? `<button class="btn btn-secondary" data-act="row-dir" data-idx="${i}" ${f.exists ? "" : "disabled"} title="${escapeHtml(L.folderTitle)}">
             <svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 5.5a2 2 0 0 1 2-2H8l2 2h5.5a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-9z"/></svg>
             <span>${escapeHtml(L.rowFolder)}</span>
           </button>`
        : "";

      return `
        <div class="row ${f.exists ? "" : "row-missing"}" data-idx="${i}">
          <div class="badge ${b.cls}">${escapeHtml(b.text)}</div>
          <div class="info">
            <div class="name-line">
              <span class="fname">${escapeHtml(displayName)}</span>
              ${missingHtml}
            </div>
            ${metaParts.length ? `<div class="meta">${escapeHtml(metaParts.join(" · "))}</div>` : ""}
          </div>
          <div class="actions">
            <button class="btn btn-primary" data-act="open" data-idx="${i}" ${f.exists ? "" : "disabled"} title="${escapeHtml(L.openTitle)}">
              <svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 3h6v6M17 3l-8 8M15 11v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4"/></svg>
              <span>${escapeHtml(openLabel)}</span>
            </button>
            ${rowDirBtn}
          </div>
        </div>
      `;
    })
    .join("");

  const headerDirBtn = allSameDir
    ? `<button class="btn btn-secondary btn-sm" data-act="open-dir" title="${escapeHtml(L.folderTitle)}">
         <svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 5.5a2 2 0 0 1 2-2H8l2 2h5.5a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-9z"/></svg>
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
    btn.addEventListener("click", () => {
      const act = btn.dataset.act;
      if (act === "open-dir" && firstDir) {
        callAction(btn, firstDir, L.openedDir);
        return;
      }
      const idx = Number(btn.dataset.idx);
      const item = files[idx];
      if (!item) return;
      if (act === "open") {
        callAction(btn, item.path, L.openedFile(item.name));
      } else if (act === "row-dir") {
        callAction(btn, item.dir, L.openedDir);
      }
    });
  });
}

app.ontoolinput = () => renderLoading();
app.ontoolresult = (result) => {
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
