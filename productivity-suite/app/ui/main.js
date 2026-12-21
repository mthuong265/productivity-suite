import { attachInlineTelex } from "./telex.js";
import { createStickyBoard } from "./sticky-board.js";
import { createPixelWave } from "./pixel-wave.js";
import { createImageEditor } from "./image-editor.js";
import { createSettingsAiExt, createAiDotMatrix } from "./settings-ai-ext.js";

const appEl = document.getElementById("app");
const searchInput = document.getElementById("search-input");
const globalImeBtn = document.getElementById("global-ime-btn");
const backBtn = document.getElementById("back-btn");
const paletteView = document.getElementById("palette-view");
const commandListEl = document.getElementById("command-list");
const calcCard = document.getElementById("calc-card");
const calcExprEl = document.getElementById("calc-expr");
const calcHintEl = document.getElementById("calc-hint");
const calcValueEl = document.getElementById("calc-value");

const dropView = document.getElementById("drop-view");
const dropCard = document.getElementById("drop-card");
const dropJiggIcon = document.getElementById("drop-jigg-icon");
const dropTitleEl = document.getElementById("drop-title");
const dropSubtitleEl = document.getElementById("drop-subtitle");
const dropSelectBtn = document.getElementById("drop-select-btn");
const dropClipBtn = document.getElementById("drop-clip-btn");

const historyView = document.getElementById("history-view");
const historyListEl = document.getElementById("history-list");
const historyPreviewImgWrap = document.getElementById("history-preview-img-wrap");
const historyPreviewImg = document.getElementById("history-preview-img");
const historyPreviewColorWrap = document.getElementById("history-preview-color-wrap");
const historyColorSwatch = document.getElementById("history-color-swatch");
const historyColorLabel = document.getElementById("history-color-label");
const historyColorSub = document.getElementById("history-color-sub");
const historyPreviewLinkWrap = document.getElementById("history-preview-link-wrap");
const historyLinkIcon = document.getElementById("history-link-icon");
const historyLinkHost = document.getElementById("history-link-host");
const historyLinkUrl = document.getElementById("history-link-url");
const histOpenLinkBtn = document.getElementById("hist-open-link-btn");
const historyPreviewText = document.getElementById("history-preview-text");
const historyInfoRows = document.getElementById("history-info-rows");
const historyMetaEl = document.getElementById("history-meta");
const histEditBtn = document.getElementById("hist-edit-btn");
const histSaveBtn = document.getElementById("hist-save-btn");
const histCopyBtn = document.getElementById("hist-copy-btn");
const histConfBtn = document.getElementById("hist-conf-btn");
const histPinBtn = document.getElementById("hist-pin-btn");
const histDelBtn = document.getElementById("hist-del-btn");
const histFilterWrap = document.getElementById("hist-filter-wrap");
const histFilterBtn = document.getElementById("hist-filter-btn");
const histFilterLabel = document.getElementById("hist-filter-label");
const histFilterMenu = document.getElementById("hist-filter-menu");
const histImgCtxMenu = document.getElementById("hist-img-ctx-menu");
const histCtxPinBtn = document.getElementById("hist-ctx-pin");

const scratchpadView = document.getElementById("scratchpad-view");
const scratchpadInput = document.getElementById("scratchpad-input");
const scratchpadMeta = document.getElementById("scratchpad-meta");
const scratchImeBtn = document.getElementById("scratch-ime-btn");
const scratchSaveBtn = document.getElementById("scratch-save-btn");
const scratchConfBtn = document.getElementById("scratch-conf-btn");
const scratchCopyBtn = document.getElementById("scratch-copy-btn");
const scratchClearBtn = document.getElementById("scratch-clear-btn");

const translateView = document.getElementById("translate-view");
const stickyView = document.getElementById("sticky-view");
const settingsView = document.getElementById("settings-view");
const aiView = document.getElementById("ai-view");
const extView = document.getElementById("ext-view");
const translateSourceEl = document.getElementById("translate-source");
const translateIpaEl = document.getElementById("translate-ipa");
const translateSpellBannerEl = document.getElementById("translate-spell-banner");
const translateMainTextEl = document.getElementById("translate-main-text");
const translateEntriesEl = document.getElementById("translate-entries");
const translateCopyBtn = document.getElementById("translate-copy-btn");

let userExtensions = [];

const PINNED_EXTENSIONS_KEY = "ps_pinned_extensions_v1";

function getPinnedExtensionIds() {
  try {
    const raw = localStorage.getItem(PINNED_EXTENSIONS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function isExtensionPinned(extId) {
  if (!extId) return false;
  return getPinnedExtensionIds().includes(extId);
}

function togglePinExtension(extId) {
  if (!extId) return false;
  const list = getPinnedExtensionIds();
  const idx = list.indexOf(extId);
  let nowPinned = false;
  if (idx >= 0) {
    list.splice(idx, 1);
  } else {
    list.push(extId);
    nowPinned = true;
  }
  try {
    localStorage.setItem(PINNED_EXTENSIONS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
  return nowPinned;
}

window.__psPinnedExt = {
  getIds: getPinnedExtensionIds,
  isPinned: isExtensionPinned,
  toggle: togglePinExtension,
};
let pixelWaveEnabled = true;
let activePrimarySelection = null;
let scratchSaveTimer = null;
let keepWindowOpen = false;
let imeMode =
  localStorage.getItem("ps_ime_mode") ||
  (localStorage.getItem("ps_search_telex_enabled") === "true" ? "telex" : "en");
let editorImeMode =
  localStorage.getItem("ps_editor_ime_mode") ||
  (localStorage.getItem("ps_telex_enabled") === "false" ? "en" : "telex");
let translateDebounceTimer = null;
let lastTranslationText = "";
let translateSeq = 0;

// Ignore hover-selection until the user actually moves the mouse after opening/typing
let allowHoverSelect = false;
let lastPointerX = null;
let lastPointerY = null;

function lockHoverSelection() {
  allowHoverSelect = false;
  lastPointerX = null;
  lastPointerY = null;
}

window.addEventListener("mousemove", (event) => {
  if (lastPointerX === null || lastPointerY === null) {
    lastPointerX = event.screenX;
    lastPointerY = event.screenY;
    return;
  }
  if (
    Math.abs(event.screenX - lastPointerX) > 2 ||
    Math.abs(event.screenY - lastPointerY) > 2
  ) {
    allowHoverSelect = true;
    lastPointerX = event.screenX;
    lastPointerY = event.screenY;
  }
});

const actionPanel = document.getElementById("action-panel");
const actionPanelList = document.getElementById("action-panel-list");
const dragDock = document.getElementById("drag-dock");
const dragDockZones = document.getElementById("drag-dock-zones");
const pixelWave = createPixelWave(document.getElementById("pixel-wave-canvas"));
const footerStatus = document.getElementById("footer-status");
const statusText = document.getElementById("status-text");
const escLabel = document.getElementById("esc-label");

let allCommands = [];
let paletteItems = [];
let selectedIndex = 0;
let activeCalc = null;

let historyItems = [];
let historySelectedIndex = 0;
let historyFilterType = "all";
let historyRowEls = [];
let historyLastGroup = null;
let activePreviewLinkUrl = "";
const imageUrlCache = new Map();
const fileThumbCache = new Map();
const PREVIEWABLE_EXT_RE = /\.(png|jpe?g|webp|gif|svg|pdf|mov|mp4|mkv|webm|avi|m4v)$/i;

async function getFileThumbUrl(path) {
  if (fileThumbCache.has(path)) return fileThumbCache.get(path);
  try {
    const url = await invoke("get_file_thumbnail_data_url", { path });
    fileThumbCache.set(path, url || null);
    return url || null;
  } catch {
    return null;
  }
}

async function getHistoryImageUrl(id) {
  const numId = Number(id);
  if (!Number.isFinite(numId)) return null;
  if (imageUrlCache.has(numId)) return imageUrlCache.get(numId);
  try {
    const url = await invoke("get_history_image_data_url", { id: numId });
    if (url) imageUrlCache.set(numId, url);
    return url;
  } catch {
    return null;
  }
}

let statusResetTimer = null;
let actionPanelOpen = false;
let lastOpenedAt = Date.now();
let pickerOpen = false;
let draggingOut = false;
let droppedInsideDock = false;

function invoke(cmd, args = {}) {
  return window.__TAURI__.core.invoke(cmd, args);
}

function triggerJigg(el) {
  const icon = el?.querySelector?.("lucide-icon") || (el?.tagName === "LUCIDE-ICON" ? el : null);
  if (icon && typeof icon.play === "function") {
    icon.play();
  }
}

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function formatTime(secs) {
  if (!secs) return "";
  const d = new Date(secs * 1000);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function setStatus(state, message) {
  if (statusResetTimer) {
    clearTimeout(statusResetTimer);
    statusResetTimer = null;
  }

  footerStatus.dataset.state = state;
  statusText.textContent = message;

  dropView.dataset.state = state;
  if (state === "default") {
    dropJiggIcon.setAttribute("name", "file-text");
    dropTitleEl.textContent = "Markdown to Confluence";
    dropSubtitleEl.textContent = "Drop .md file or press Ctrl+V";
  } else if (state === "loading") {
    dropTitleEl.textContent = "Converting...";
    dropSubtitleEl.textContent = "";
  } else if (state === "done") {
    dropJiggIcon.setAttribute("name", "circle-check");
    dropTitleEl.textContent = "Done";
    dropSubtitleEl.textContent = message;
    triggerJigg(dropJiggIcon);
    statusResetTimer = setTimeout(() => setStatus("default", "Ready"), 3000);
  } else if (state === "error") {
    dropJiggIcon.setAttribute("name", "circle-alert");
    dropTitleEl.textContent = "Failed";
    dropSubtitleEl.textContent = message;
    triggerJigg(dropJiggIcon);
    statusResetTimer = setTimeout(() => setStatus("default", "Ready"), 3000);
  }
}

let pendingSwitchTimer = null;

function resetAllScrolls() {
  paletteView.scrollTop = 0;
  historyListEl.scrollTop = 0;
  historyPreviewText.scrollTop = 0;
  translateEntriesEl.scrollTop = 0;
  const sg = document.getElementById("sticky-grid");
  if (sg) sg.scrollTop = 0;
}

function commitViewDom(view) {
  resetAllScrolls();
  keepWindowOpen = view === "scratchpad" || view === "settings";
  invoke("set_keep_open", { keep: keepWindowOpen }).catch(() => {});
  paletteView.classList.toggle("hidden", view !== "palette" && view !== "windows" && view !== "tabs");
  dropView.classList.toggle("hidden", view !== "drop");
  historyView.classList.toggle("hidden", view !== "history");
  scratchpadView.classList.toggle("hidden", view !== "scratchpad");
  translateView.classList.toggle("hidden", view !== "translate");
  stickyView.classList.toggle("hidden", view !== "sticky");
  settingsView.classList.toggle("hidden", view !== "settings");
  aiView.classList.toggle("hidden", view !== "ai");
  extView.classList.toggle("hidden", view !== "ext");
  settingsAiExt.setAiVisible(view === "ai");

  if (view === "palette") {
    startPaletteDotMatrices();
    searchInput.placeholder = "Search apps, tabs, windows, files, or calculate...";
    escLabel.textContent = "Close";
    searchInput.focus();
  } else {
    stopPaletteDotMatrices(false);
  }
  if (view !== "ext") {
    settingsAiExt.clearExtensionWebview();
  }
  if (view === "windows") {
    searchInput.value = "";
    searchInput.placeholder = "Filter open windows across workspaces...";
    escLabel.textContent = "Back";
    selectedIndex = 0;
    applyWindowsFilter();
    searchInput.focus();
  } else if (view === "tabs") {
    searchInput.value = "";
    searchInput.placeholder = "Filter open browser tabs (Chrome, Coc Coc, Firefox...)";
    escLabel.textContent = "Back";
    selectedIndex = 0;
    applyTabsFilter();
    searchInput.focus();
  } else if (view === "scratchpad") {
    escLabel.textContent = "Back";
    openScratchpadData();
  } else if (view === "sticky") {
    searchInput.placeholder = "Filter sticky notes or #hashtag... (Ctrl+N for new note)";
    escLabel.textContent = "Back";
    stickyBoard.open(searchInput.value.trim());
    searchInput.focus();
  } else if (view === "translate") {
    searchInput.placeholder = "Type an English word or phrase to translate to Vietnamese...";
    escLabel.textContent = "Back";
    searchInput.focus();
    const cur = searchInput.value.trim();
    if (cur) {
      runTranslateQuery(cur);
    } else {
      translateSourceEl.textContent = "EN → VI";
      translateIpaEl.classList.add("hidden");
      translateSpellBannerEl.classList.add("hidden");
      translateSpellBannerEl.innerHTML = "";
      translateMainTextEl.textContent = "Type an English word or phrase above...";
      translateEntriesEl.innerHTML = "";
      lastTranslationText = "";
    }
  } else if (view === "drop") {
    escLabel.textContent = "Back";
    triggerJigg(dropJiggIcon);
  } else if (view === "settings") {
    escLabel.textContent = "Back";
    settingsAiExt.openSettings();
  } else if (view === "ai") {
    searchInput.value = "";
    searchInput.placeholder = "AI Chat active below (Esc to return)";
    escLabel.textContent = "Back";
    settingsAiExt.focusAiInput();
  } else if (view === "ext") {
    escLabel.textContent = "Back";
  } else if (view === "history") {
    searchInput.value = "";
    searchInput.placeholder = "Type to filter entries...";
    escLabel.textContent = "Back";
    setHistoryFilter("all", false);
    closeHistFilterMenu();
    historySelectedIndex = 0;
    refreshHistory();
    searchInput.focus();
  }
}

function switchView(view, opts = {}) {
  if (pendingSwitchTimer) {
    clearTimeout(pendingSwitchTimer);
    pendingSwitchTimer = null;
  }
  const prevView = appEl.dataset.view;
  appEl.dataset.view = view;
  closeActionPanel();
  closeHistImgCtxMenu();
  if (!opts.silent && prevView && prevView !== view) {
    // Launch pixel wave immediately on the outgoing view (if enabled in Settings),
    // then reveal the incoming view ~115ms later right as the wave crest sweeps across.
    if (pixelWaveEnabled) {
      pixelWave.play("sweep-up");
      pendingSwitchTimer = setTimeout(() => {
        pendingSwitchTimer = null;
        if (appEl.dataset.view === view) {
          commitViewDom(view);
        }
      }, 115);
      return;
    }
  }
  if (opts.silent) {
    pixelWave.stop();
  }
  commitViewDom(view);
}

function formatScratchpadMeta(text, statusLabel) {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return `${text.length} chars · ${words} words · ${statusLabel} · Pinned`;
}

async function openScratchpadData() {
  try {
    const text = await invoke("load_scratchpad");
    scratchpadInput.value = text || "";
    scratchpadMeta.textContent = formatScratchpadMeta(scratchpadInput.value, "Auto-saved");
  } catch {
    scratchpadMeta.textContent = "Auto-saved · Pinned";
  }
  setTimeout(() => scratchpadInput.focus(), 30);
}

function resolveTabFavicon(tab) {
  const raw = (tab.fav_icon_url || "").trim();
  if (raw && (raw.startsWith("https://") || raw.startsWith("http://") || raw.startsWith("data:image/"))) {
    return raw;
  }
  try {
    const u = new URL(tab.url || "");
    if (u.protocol === "https:" || u.protocol === "http:") {
      return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(u.hostname)}&sz=64`;
    }
  } catch {
    // ignore invalid URL
  }
  return null;
}

async function applyTabsFilter() {
  const q = searchInput.value.trim();
  calcCard.classList.add("hidden");
  activeCalc = null;
  try {
    const tabs = await invoke("search_browser_tabs", { query: q });
    paletteItems = tabs.map((t) => ({
      kind: "tab",
      id: `tab:${t.browser_id}:${t.tab_id}`,
      browserId: t.browser_id,
      browserName: t.browser_name,
      tabId: t.tab_id,
      windowId: t.window_id,
      windowActiveTitle: t.window_active_title || "",
      url: t.url || "",
      title: t.title,
      iconDataUrl: resolveTabFavicon(t),
      category: "Browser Tabs",
      icon: "globe",
      tag: t.browser_name,
      enabled: true,
    }));
  } catch {
    paletteItems = [];
  }
  selectedIndex = Math.max(0, Math.min(selectedIndex, Math.max(0, paletteItems.length - 1)));
  renderPaletteItems();
}

async function applyWindowsFilter() {
  const q = searchInput.value.trim();
  calcCard.classList.add("hidden");
  activeCalc = null;
  try {
    const wins = await invoke("list_open_windows", { query: q });
    paletteItems = wins.map((w) => ({
      kind: "window",
      id: `win:${w.xid}`,
      xid: w.xid,
      title: w.title,
      iconDataUrl: w.icon_data_url || null,
      category: "Open Windows",
      icon: "layers",
      tag: w.workspace > 0 ? `WS ${w.workspace} · ${w.app_class}` : w.app_class,
      enabled: true,
    }));
  } catch {
    paletteItems = [];
  }
  selectedIndex = Math.max(0, Math.min(selectedIndex, Math.max(0, paletteItems.length - 1)));
  renderPaletteItems();
}

function fuzzyMatch(query, cmd) {
  if (!query) return true;
  const hay = `${cmd.title} ${cmd.category} ${(cmd.keywords || []).join(" ")}`.toLowerCase();
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  return terms.every((t) => hay.includes(t));
}

let paletteDotMatrices = [];
function stopPaletteDotMatrices(clearList = false) {
  for (const m of paletteDotMatrices) m.stop();
  if (clearList) paletteDotMatrices = [];
}
function startPaletteDotMatrices() {
  for (const m of paletteDotMatrices) m.start();
}

function renderPaletteItems() {
  stopPaletteDotMatrices(true);
  commandListEl.innerHTML = "";
  const groups = new Map();
  for (const item of paletteItems) {
    if (!groups.has(item.category)) groups.set(item.category, []);
    groups.get(item.category).push(item);
  }

  let flatIndex = 0;
  for (const [category, items] of groups.entries()) {
    const label = document.createElement("div");
    label.className = "group-label";
    label.textContent = category;
    commandListEl.appendChild(label);

    for (const item of items) {
      const idx = flatIndex++;
      const row = document.createElement("div");
      row.className =
        "cmd-row" +
        (idx === selectedIndex ? " selected" : "") +
        (item.enabled ? "" : " disabled");
      row.dataset.index = String(idx);

      const isAiItem =
        item.id === "ai.ask" || item.kind === "ai" || item.kind === "ai_quote";
      const cachedThumb = item.kind === "file" ? fileThumbCache.get(item.path) : null;
      const iconHtml = isAiItem
        ? `<div class="cmd-ai-matrix"></div>`
        : item.iconDataUrl
          ? `<img class="app-icon-img" src="${item.iconDataUrl}" alt="" />`
          : cachedThumb
            ? `<img class="file-thumb-img" src="${cachedThumb}" alt="" />`
            : `<lucide-icon name="${item.icon}" size="24"></lucide-icon>`;

      const quickActions = getQuickActionsForItem(item);
      const actionsHtml =
        quickActions.length > 0
          ? `<div class="cmd-actions">${quickActions
              .map(
                (a, aIdx) =>
                  `<button class="cmd-action-btn" data-action-idx="${aIdx}" title="${escapeHtml(a.title)}" type="button"><lucide-icon name="${a.icon}" size="14"></lucide-icon></button>`
              )
              .join("")}</div>`
          : "";

      row.innerHTML = `
        <div class="cmd-left">
          <div class="cmd-icon">${iconHtml}</div>
          <span class="cmd-title">${escapeHtml(item.title)}</span>
        </div>
        <div class="cmd-right">
          ${actionsHtml}
          <span class="cmd-tag">${item.enabled ? escapeHtml(item.tag) : "Soon"}</span>
        </div>
      `;

      if (isAiItem) {
        const matrixEl = row.querySelector(".cmd-ai-matrix");
        if (matrixEl) {
          const matrix = createAiDotMatrix(matrixEl);
          matrix.setState("idle");
          if (appEl.dataset.view === "palette") matrix.start();
          paletteDotMatrices.push(matrix);
        }
      }

      if (quickActions.length > 0) {
        row.querySelectorAll(".cmd-action-btn").forEach((btn) => {
          btn.addEventListener("click", (event) => {
            event.stopPropagation();
            const aIdx = Number(btn.dataset.actionIdx);
            quickActions[aIdx]?.run();
          });
        });
      }

      if (item.iconDataUrl) {
        const imgEl = row.querySelector(".app-icon-img");
        const iconContainer = row.querySelector(".cmd-icon");
        if (imgEl && iconContainer) {
          imgEl.addEventListener("error", () => {
            if (iconContainer.isConnected) {
              iconContainer.innerHTML = `<lucide-icon name="${item.icon || "globe"}" size="24"></lucide-icon>`;
            }
          });
        }
      }

      if (item.kind === "file" && !cachedThumb && PREVIEWABLE_EXT_RE.test(item.path || "")) {
        const iconContainer = row.querySelector(".cmd-icon");
        getFileThumbUrl(item.path).then((url) => {
          if (url && iconContainer && iconContainer.isConnected) {
            iconContainer.innerHTML = `<img class="file-thumb-img" src="${url}" alt="" />`;
          }
        });
      }

      const selectOnHover = () => {
        if (!allowHoverSelect || selectedIndex === idx) return;
        selectedIndex = idx;
        updateSelectionHighlight(false);
        triggerJigg(row);
      };
      row.addEventListener("mouseenter", selectOnHover);
      row.addEventListener("mousemove", selectOnHover);

      row.addEventListener("click", () => {
        if (item.enabled) executePaletteItem(item);
      });

      if (item.kind === "file" && item.path) {
        row.setAttribute("draggable", "true");
        row.addEventListener("dragstart", (event) => {
          draggingOut = true;
          droppedInsideDock = false;
          const fileUrl = `file://${encodeURI(item.path)}`;
          event.dataTransfer.effectAllowed = "copyLink";
          event.dataTransfer.setData("text/uri-list", fileUrl);
          event.dataTransfer.setData("text/plain", item.path);
          event.dataTransfer.setData(
            "DownloadURL",
            `application/octet-stream:${item.title}:${fileUrl}`
          );
          showContextualDragDock(item);
        });
        row.addEventListener("dragend", () => {
          hideContextualDragDock();
          const wasDroppedInDock = droppedInsideDock;
          droppedInsideDock = false;
          setTimeout(() => {
            draggingOut = false;
            if (!wasDroppedInDock) {
              invoke("hide_main_window").catch(() => {});
            }
          }, 150);
        });
      }

      commandListEl.appendChild(row);
    }
  }
}

function getSpecialDragActionsForFile(item) {
  if (!item || item.kind !== "file" || !item.path) return [];
  const lower = item.path.toLowerCase();
  if (lower.endsWith(".md") || lower.endsWith(".markdown")) {
    return [
      {
        icon: "clipboard-check",
        label: "To Confluence",
        run: () => runAsyncTask("convert_markdown_file", { path: item.path }),
      },
      {
        icon: "folder-open",
        label: "Open Folder",
        run: () => runAsyncTask("reveal_file_in_folder", { path: item.path }),
      },
      {
        icon: "copy",
        label: "Copy Path",
        run: () => runAsyncTask("copy_plain_text", { text: item.path }),
      },
    ];
  }
  // Files without specialized actions (e.g. .xlsx, .docx, .zip) show no drop dock
  return [];
}

function showContextualDragDock(item) {
  const actions = getSpecialDragActionsForFile(item);
  if (actions.length === 0) {
    hideContextualDragDock();
    return;
  }
  dragDockZones.innerHTML = "";
  for (const act of actions) {
    const zone = document.createElement("div");
    zone.className = "drag-zone-btn";
    zone.innerHTML = `<lucide-icon name="${act.icon}" size="14"></lucide-icon><span>${escapeHtml(act.label)}</span>`;
    zone.addEventListener("dragover", (e) => {
      e.preventDefault();
      zone.classList.add("drag-over");
    });
    zone.addEventListener("dragleave", () => {
      zone.classList.remove("drag-over");
    });
    zone.addEventListener("drop", (e) => {
      e.preventDefault();
      e.stopPropagation();
      droppedInsideDock = true;
      hideContextualDragDock();
      act.run();
    });
    dragDockZones.appendChild(zone);
  }
  dragDock.classList.remove("hidden");
}

function hideContextualDragDock() {
  dragDock.classList.add("hidden");
  dragDockZones.innerHTML = "";
}

function getQuickActionsForItem(item) {
  if (!item || !item.enabled) return [];
  if (item.kind === "file" && item.path) {
    const actions = [
      {
        icon: "folder-open",
        title: "Open containing folder",
        run: () => runAsyncTask("reveal_file_in_folder", { path: item.path }),
      },
      {
        icon: "copy",
        title: "Copy file path",
        run: () => runAsyncTask("copy_plain_text", { text: item.path }),
      },
    ];
    const lower = item.path.toLowerCase();
    if (lower.endsWith(".md") || lower.endsWith(".markdown")) {
      actions.push({
        icon: "clipboard-check",
        title: "Convert Markdown to Confluence",
        run: () => runAsyncTask("convert_markdown_file", { path: item.path }),
      });
    }
    return actions;
  }
  if (item.kind === "tab" && item.url) {
    return [
      {
        icon: "link",
        title: "Copy tab URL",
        run: () => runAsyncTask("copy_plain_text", { text: item.url }),
      },
    ];
  }
  if (item.kind === "extension" && item.id) {
    const pinned = isExtensionPinned(item.id);
    const actions = [
      {
        icon: "pin",
        title: pinned ? "Unpin from Home" : "Pin to Home",
        run: () => {
          const nowPinned = togglePinExtension(item.id);
          setStatus("done", nowPinned ? `Pinned "${item.title}" to Home` : `Unpinned "${item.title}"`);
          applyPaletteFilter();
        },
      },
    ];
    if (item.tag === "webview") {
      actions.push({
        icon: "external-link",
        title: "Float as PiP window",
        run: () => runAsyncTask("open_floating_extension", { extId: item.id }),
      });
    }
    return actions;
  }
  return [];
}

function updateSelectionHighlight(scrollIntoView = true) {
  const rows = commandListEl.querySelectorAll(".cmd-row");
  rows.forEach((row) => {
    const idx = Number(row.dataset.index);
    const isSel = idx === selectedIndex;
    row.classList.toggle("selected", isSel);
    if (isSel) {
      triggerJigg(row);
      if (scrollIntoView) row.scrollIntoView({ block: "nearest" });
    }
  });
}

async function refreshCommands() {
  allCommands = await invoke("list_commands");
  if (appEl.dataset.view === "palette") {
    await applyPaletteFilter();
  }
}

const SLASH_MODES = [
  { prefix: "/t", aliases: ["/t", "/tab", "/tabs"], mode: "tabs", title: "/t — Search Browser Tabs", icon: "globe", tag: "Tabs" },
  { prefix: "/w", aliases: ["/w", "/win", "/window", "/windows"], mode: "windows", title: "/w — Search Open Windows", icon: "layers", tag: "Windows" },
  { prefix: "/a", aliases: ["/a", "/app", "/apps"], mode: "apps", title: "/a — Search Applications", icon: "app-window", tag: "Apps" },
  { prefix: "/tool", aliases: ["/tool", "/tools", "/c", "/cmd"], mode: "tools", title: "/tool (or /c) — Search Built-in Tools", icon: "clipboard-check", tag: "Tools" },
  { prefix: "/f", aliases: ["/f", "/file", "/files"], mode: "files", title: "/f — Search Local Files", icon: "folder-open", tag: "Files" },
  { prefix: "/d", aliases: ["/d", "/dich", "/tr", "/translate"], mode: "translate", title: "/d — Translate English to Vietnamese", icon: "languages", tag: "EN → VI" },
  { prefix: "/s", aliases: ["/s", "/sticky", "/note", "/notes"], mode: "sticky", title: "/s — Sticky Notes Board & Hashtags", icon: "sticky-note", tag: "Sticky Notes" },
  { prefix: "/ai", aliases: ["/ai", "/ask"], mode: "ai", title: "/ai — Ask AI (BYOK)", icon: "sparkles", tag: "AI" },
  { prefix: "/ext", aliases: ["/ext", "/run"], mode: "ext", title: "/ext — Run User Extensions", icon: "terminal", tag: "Extensions" },
  { prefix: "/cfg", aliases: ["/cfg", "/settings", "/pref"], mode: "settings", title: "/cfg — Preferences & Settings", icon: "settings", tag: "Settings" },
  { prefix: "/tg", aliases: ["/tg", "/telegram"], mode: "telegram", title: "/tg — Jump & Search Telegram Chat", icon: "mail", tag: "Telegram" },
];

function parseSlashFilter(raw) {
  if (!raw.startsWith("/")) return null;
  const parts = raw.split(/\s+/);
  const cmd = parts[0].toLowerCase();
  const rest = raw.slice(parts[0].length).trim();

  if (cmd === "/") {
    return { mode: "help", rest: "" };
  }
  for (const spec of SLASH_MODES) {
    if (spec.aliases.includes(cmd)) {
      return { mode: spec.mode, rest };
    }
  }
  // Partial slash typing (e.g. "/to") -> filter slash command help items
  const partial = SLASH_MODES.filter(
    (s) => s.prefix.startsWith(cmd) || s.aliases.some((a) => a.startsWith(cmd))
  );
  if (partial.length > 0 && parts.length === 1) {
    return { mode: "help", rest: cmd, filtered: partial };
  }
  return null;
}

async function applyPaletteFilter() {
  const q = searchInput.value.trim();

  // 0. Slash Command Prefix Filter (/t, /w, /a, /tool, /f, /d, /tg)
  const slash = parseSlashFilter(q);
  if (slash) {
    activeCalc = null;
    calcCard.classList.add("hidden");
    const sub = slash.rest;

    if (slash.mode === "help") {
      const list = slash.filtered || SLASH_MODES;
      paletteItems = list.map((s) => ({
        kind: "slash_hint",
        id: `slash:${s.prefix}`,
        prefix: s.prefix,
        title: s.title,
        category: "Quick Filters",
        icon: s.icon,
        tag: s.tag,
        enabled: true,
      }));
    } else if (slash.mode === "tabs") {
      try {
        const tabs = await invoke("search_browser_tabs", { query: sub });
        paletteItems = tabs.map((t) => ({
          kind: "tab",
          id: `tab:${t.browser_id}:${t.tab_id}`,
          browserId: t.browser_id,
          browserName: t.browser_name,
          tabId: t.tab_id,
          windowId: t.window_id,
          windowActiveTitle: t.window_active_title || "",
          url: t.url || "",
          title: t.title,
          iconDataUrl: resolveTabFavicon(t),
          category: "Browser Tabs",
          icon: "globe",
          tag: t.browser_name,
          enabled: true,
        }));
      } catch {
        paletteItems = [];
      }
    } else if (slash.mode === "windows") {
      try {
        const wins = await invoke("list_open_windows", { query: sub });
        paletteItems = wins.map((w) => ({
          kind: "window",
          id: `win:${w.xid}`,
          xid: w.xid,
          title: w.title,
          iconDataUrl: w.icon_data_url || null,
          category: "Open Windows",
          icon: "layers",
          tag: w.workspace > 0 ? `WS ${w.workspace} · ${w.app_class}` : w.app_class,
          enabled: true,
        }));
      } catch {
        paletteItems = [];
      }
    } else if (slash.mode === "apps") {
      try {
        const apps = await invoke("search_apps", { query: sub, showAll: true });
        paletteItems = apps.map((a) => ({
          kind: "app",
          id: a.id,
          title: a.name,
          exec: a.exec,
          iconDataUrl: a.icon_data_url || null,
          category: "Applications",
          icon: "app-window",
          tag: "Application",
          enabled: true,
        }));
      } catch {
        paletteItems = [];
      }
    } else if (slash.mode === "tools") {
      paletteItems = allCommands
        .filter((c) => fuzzyMatch(sub, c))
        .map((c) => ({
          kind: "command",
          id: c.id,
          title: c.title,
          category: c.category,
          icon: c.icon,
          tag: c.category,
          enabled: c.enabled,
        }));
    } else if (slash.mode === "files") {
      if (sub.length >= 1) {
        try {
          const files = await invoke("search_local_files", { query: sub });
          paletteItems = files.map((f) => ({
            kind: "file",
            id: f.path,
            title: f.name,
            path: f.path,
            category: "Files",
            icon: f.icon,
            tag: f.short_parent,
            enabled: true,
          }));
        } catch {
          paletteItems = [];
        }
      } else {
        paletteItems = [];
      }
    } else if (slash.mode === "translate") {
      paletteItems = [
        {
          kind: "translate",
          id: "web.translate_en_vi",
          title: sub ? `Translate "${sub}" to Vietnamese` : "Open English to Vietnamese Dictionary",
          query: sub,
          category: "Dictionary",
          icon: "languages",
          tag: "EN → VI",
          enabled: true,
        },
      ];
    } else if (slash.mode === "sticky") {
      paletteItems = [
        {
          kind: "sticky",
          id: "notes.sticky_open",
          title: sub ? `Sticky Notes: Filter "${sub}"` : "Open Sticky Notes Board",
          query: sub,
          category: "Sticky Notes",
          icon: "sticky-note",
          tag: "Board",
          enabled: true,
        },
        {
          kind: "sticky_new",
          id: "notes.sticky_new",
          title: "Create New Sticky Note",
          category: "Sticky Notes",
          icon: "plus",
          tag: "New Note",
          enabled: true,
        },
      ];
    } else if (slash.mode === "ai") {
      paletteItems = [
        {
          kind: "ai",
          id: "ai.ask",
          title: sub ? `Ask AI: "${sub}"` : "Open Ask AI (BYOK)",
          query: sub,
          category: "AI",
          icon: "sparkles",
          tag: "BYOK AI",
          enabled: true,
        },
      ];
    } else if (slash.mode === "settings") {
      paletteItems = [
        {
          kind: "command",
          id: "app.settings",
          title: "Open Preferences & Settings",
          category: "Settings",
          icon: "settings",
          tag: "Ctrl+,",
          enabled: true,
        },
      ];
    } else if (slash.mode === "ext") {
      const qLower = sub.toLowerCase();
      paletteItems = userExtensions
        .filter((e) => !qLower || `${e.title} ${e.keyword} ${e.description}`.toLowerCase().includes(qLower))
        .map((e) => ({
          kind: "extension",
          id: e.id,
          title: e.title,
          query: sub,
          category: "Extensions",
          icon: e.icon || "terminal",
          iconDataUrl: e.icon_data_url || null,
          tag: e.mode,
          enabled: true,
        }));
    } else if (slash.mode === "telegram") {
      const items = [
        {
          kind: "telegram",
          id: "tg.search",
          title: sub
            ? sub.startsWith("@")
              ? `Open Telegram chat ${sub}`
              : `Search Telegram for "${sub}"`
            : "Focus Telegram Desktop",
          query: sub,
          category: "Telegram",
          icon: "mail",
          tag: "Telegram",
          enabled: true,
        },
      ];
      // Also surface any matching Telegram Web tabs if open
      try {
        const tabs = await invoke("search_browser_tabs", { query: sub ? `telegram ${sub}` : "telegram" });
        for (const t of tabs.slice(0, 5)) {
          items.push({
            kind: "tab",
            id: `tab:${t.browser_id}:${t.tab_id}`,
            browserId: t.browser_id,
            browserName: t.browser_name,
            tabId: t.tab_id,
            windowId: t.window_id,
            windowActiveTitle: t.window_active_title || "",
            url: t.url || "",
            title: t.title,
            iconDataUrl: resolveTabFavicon(t),
            category: "Telegram Web Tabs",
            icon: "globe",
            tag: t.browser_name,
            enabled: true,
          });
        }
      } catch {
        // ignore
      }
      paletteItems = items;
    }

    selectedIndex = Math.max(0, Math.min(selectedIndex, Math.max(0, paletteItems.length - 1)));
    renderPaletteItems();
    return;
  }

  // Run independent IPC calls in parallel (zero sequential waterfall lag on open & typing!)
  const [calcRes, sugsRes, appsRes, tabsRes, winsRes, filesRes] = await Promise.all([
    q ? invoke("evaluate_calc", { query: q }).catch(() => null) : Promise.resolve(null),
    invoke("get_context_suggestions", { query: q || null }).catch(() => []),
    invoke("search_apps", { query: q }).catch(() => []),
    q.length >= 2 ? invoke("search_browser_tabs", { query: q }).catch(() => []) : Promise.resolve([]),
    q.length >= 2 ? invoke("list_open_windows", { query: q }).catch(() => []) : Promise.resolve([]),
    q.length >= 2 ? invoke("search_local_files", { query: q }).catch(() => []) : Promise.resolve([]),
  ]);

  // 1. Live Quick Calculator
  activeCalc = calcRes;
  if (activeCalc) {
    calcExprEl.textContent = activeCalc.expression;
    calcHintEl.textContent = activeCalc.hint;
    calcValueEl.textContent = activeCalc.formatted;
    calcCard.classList.remove("hidden");
    triggerJigg(calcCard);
  } else {
    calcCard.classList.add("hidden");
  }

  // 2. Smart Context Predictions (+ Highlighted Selection Quote suggestion when query is empty)
  let contextItems = [];
  if (!q && activePrimarySelection) {
    const cleanSelection = activePrimarySelection.replace(/\s+/g, " ").trim();
    const snippet = cleanSelection.slice(0, 52);
    const ellipsis = cleanSelection.length > 52 ? "…" : "";
    contextItems.push({
      kind: "ai_quote",
      id: "ai.quote_selection",
      title: `Ask AI about "${snippet}${ellipsis}"`,
      payload: activePrimarySelection,
      category: "Selected Text",
      icon: "sparkles",
      tag: "Quote → AI",
      enabled: true,
    });
    contextItems.push({
      kind: "translate",
      id: "translate.selection",
      title: `Translate "${snippet}${ellipsis}"`,
      query: cleanSelection,
      category: "Selected Text",
      icon: "languages",
      tag: "Google Translate",
      enabled: true,
    });
  }
  for (const s of sugsRes) {
    contextItems.push({
      kind: "context",
      id: s.action_id,
      title: s.title,
      payload: s.payload,
      category: q ? "Suggested Actions" : "Suggested for Clipboard",
      icon: s.icon,
      tag: s.tag,
      enabled: true,
    });
  }

  // 3. Built-in commands (already frecency-ranked by backend)
  const suggestedIds = new Set(contextItems.map((c) => c.id));
  const matchedCmds = allCommands
    .filter((c) => fuzzyMatch(q, c) && !suggestedIds.has(c.id))
    .map((c) => ({
      kind: "command",
      id: c.id,
      title: c.title,
      category: c.category,
      icon: c.icon,
      tag: c.category,
      enabled: c.enabled,
    }));

  // 4. Installed Linux Applications
  const matchedApps = appsRes.map((a) => ({
    kind: "app",
    id: a.id,
    title: a.name,
    exec: a.exec,
    iconDataUrl: a.icon_data_url || null,
    category: q ? "Applications" : "Frequent Apps",
    icon: "app-window",
    tag: "Application",
    enabled: true,
  }));

  // 4a. Live Browser Tabs match
  const matchedTabs = !activeCalc
    ? tabsRes.slice(0, 8).map((t) => ({
        kind: "tab",
        id: `tab:${t.browser_id}:${t.tab_id}`,
        browserId: t.browser_id,
        browserName: t.browser_name,
        tabId: t.tab_id,
        windowId: t.window_id,
        windowActiveTitle: t.window_active_title || "",
        url: t.url || "",
        title: t.title,
        iconDataUrl: resolveTabFavicon(t),
        category: "Browser Tabs",
        icon: "globe",
        tag: t.browser_name,
        enabled: true,
      }))
    : [];

  // 4b. Open Windows live match
  const matchedWindows = !activeCalc
    ? winsRes.slice(0, 6).map((w) => ({
        kind: "window",
        id: `win:${w.xid}`,
        xid: w.xid,
        title: w.title,
        iconDataUrl: w.icon_data_url || null,
        category: "Open Windows",
        icon: "layers",
        tag: w.workspace > 0 ? `WS ${w.workspace}` : "Window",
        enabled: true,
      }))
    : [];

  // 5. Spotlight-style Local File Search
  const matchedFiles = !activeCalc
    ? filesRes.map((f) => ({
        kind: "file",
        id: f.path,
        title: f.name,
        path: f.path,
        category: "Files",
        icon: f.icon,
        tag: f.short_parent,
        enabled: true,
      }))
    : [];

  const pinnedExts = !q
    ? userExtensions
        .filter((e) => isExtensionPinned(e.id))
        .map((e) => ({
          kind: "extension",
          id: e.id,
          title: e.title,
          query: "",
          category: "Pinned Extensions",
          icon: e.icon || "terminal",
          iconDataUrl: e.icon_data_url || null,
          tag: e.mode,
          enabled: true,
        }))
    : [];

  const matchedExts = userExtensions
    .filter((e) => {
      if (!q) return false;
      const hay = `${e.title} ${e.keyword} ${e.description}`.toLowerCase();
      return hay.includes(q.toLowerCase());
    })
    .map((e) => ({
      kind: "extension",
      id: e.id,
      title: e.title,
      query: "",
      category: "Extensions",
      icon: e.icon || "terminal",
      iconDataUrl: e.icon_data_url || null,
      tag: e.mode,
      enabled: true,
    }));

  paletteItems = [...contextItems, ...pinnedExts, ...matchedTabs, ...matchedWindows, ...matchedApps, ...matchedCmds, ...matchedExts, ...matchedFiles];

  // 6. Web & Dictionary actions (always available alongside Search Google when typing >= 2 chars)
  if (q.length >= 2 && !activeCalc) {
    paletteItems.push(
      {
        kind: "translate",
        id: "web.translate_en_vi",
        title: `Translate "${q}" to Vietnamese`,
        query: q,
        category: "Web & Dictionary",
        icon: "languages",
        tag: "EN → VI",
        enabled: true,
      },
      {
        kind: "google",
        id: "web.google",
        title: `Search Google for "${q}"`,
        query: q,
        category: "Web & Dictionary",
        icon: "search",
        tag: "Google",
        enabled: true,
      }
    );
  }

  selectedIndex = Math.max(0, Math.min(selectedIndex, Math.max(0, paletteItems.length - 1)));
  renderPaletteItems();
}

// Clipboard History (Phase 2B — incremental batching + lazy thumbnails + O(1) selection)
const HISTORY_BATCH = 30;
let historyRenderedCount = 0;

function closeHistFilterMenu() {
  histFilterMenu.classList.add("hidden");
  histFilterBtn.setAttribute("aria-expanded", "false");
}

function setHistoryFilter(filterType, shouldRefresh = true) {
  historyFilterType = filterType || "all";
  const opts = histFilterMenu.querySelectorAll(".hist-filter-opt");
  let activeLabel = "All Types";
  for (const opt of opts) {
    const isMatch = opt.dataset.filter === historyFilterType;
    opt.classList.toggle("active", isMatch);
    if (isMatch) activeLabel = opt.textContent.trim();
  }
  histFilterLabel.textContent = activeLabel;
  if (shouldRefresh && appEl.dataset.view === "history") {
    historySelectedIndex = 0;
    refreshHistory();
  }
}

histFilterBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  const isOpen = !histFilterMenu.classList.contains("hidden");
  if (isOpen) {
    closeHistFilterMenu();
  } else {
    histFilterMenu.classList.remove("hidden");
    histFilterBtn.setAttribute("aria-expanded", "true");
  }
});

histFilterMenu.addEventListener("click", (e) => {
  const opt = e.target.closest(".hist-filter-opt");
  if (!opt) return;
  setHistoryFilter(opt.dataset.filter || "all", true);
  closeHistFilterMenu();
  searchInput.focus();
});

function closeHistImgCtxMenu() {
  if (histImgCtxMenu) histImgCtxMenu.classList.add("hidden");
}

function openHistImgCtxMenu(clientX, clientY) {
  const active = historyItems[historySelectedIndex];
  if (!histImgCtxMenu || !active || !active.image_path) return;
  if (histCtxPinBtn) {
    histCtxPinBtn.textContent = active.pinned ? "Unpin" : "Pin";
  }
  histImgCtxMenu.classList.remove("hidden");
  const w = histImgCtxMenu.offsetWidth || 175;
  const h = histImgCtxMenu.offsetHeight || 165;
  const left = Math.max(8, Math.min(window.innerWidth - w - 8, clientX));
  const top = Math.max(8, Math.min(window.innerHeight - h - 8, clientY));
  histImgCtxMenu.style.left = `${left}px`;
  histImgCtxMenu.style.top = `${top}px`;
}

if (historyPreviewImgWrap) {
  historyPreviewImgWrap.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    openHistImgCtxMenu(e.clientX, e.clientY);
  });
}

if (histImgCtxMenu) {
  histImgCtxMenu.addEventListener("click", async (e) => {
    const btn = e.target.closest(".hist-ctx-item");
    if (!btn) return;
    const action = btn.dataset.ctx;
    const cur = historyItems[historySelectedIndex];
    closeHistImgCtxMenu();
    if (!cur || !cur.image_path) return;

    if (action === "edit") {
      const url = await getHistoryImageUrl(cur.id);
      if (url) imageEditor.open(url);
    } else if (action === "save") {
      runAsyncTask("save_history_image_to_file", { id: cur.id });
    } else if (action === "copy") {
      runAsyncTask("copy_history_item", { id: cur.id });
    } else if (action === "pin") {
      await invoke("toggle_pin_history_item", { id: cur.id });
      await refreshHistory();
    } else if (action === "delete") {
      await invoke("delete_history_item", { id: cur.id });
      await refreshHistory();
    }
  });
}

document.addEventListener("click", (e) => {
  if (!histFilterWrap.contains(e.target)) {
    closeHistFilterMenu();
  }
  if (histImgCtxMenu && !histImgCtxMenu.contains(e.target)) {
    closeHistImgCtxMenu();
  }
});

histOpenLinkBtn.addEventListener("click", () => {
  if (activePreviewLinkUrl) {
    runAsyncTask("open_clipboard_url", { url: activePreviewLinkUrl });
  }
});

function detectClientHistoryType(item) {
  if (item.image_path) return "image";
  if (item.content_type) return item.content_type;
  const s = (item.plain || "").trim();
  if (s && !s.includes("\n")) {
    if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(s)) return "color";
    if (/^(rgba?|hsla?)\([^)]+\)$/i.test(s) && s.length <= 40) return "color";
    if (!s.includes(" ") && /^(https?:\/\/|www\.)/i.test(s)) return "link";
    if (!s.includes(" ") && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return "email";
  }
  return "text";
}

function getHistoryGroupLabel(item) {
  if (item.pinned) return "Pinned";
  const tsMs = (item.timestamp_secs || 0) * 1000;
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayStart = todayStart - 86400000;
  if (tsMs >= todayStart) return "Today";
  if (tsMs >= yesterdayStart) return "Yesterday";
  return "Earlier";
}

function formatCopiedTime(tsSecs) {
  if (!tsSecs) return "—";
  const d = new Date(tsSecs * 1000);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayStart = todayStart - 86400000;
  const hm = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
  if (d.getTime() >= todayStart) return `Today at ${hm}`;
  if (d.getTime() >= yesterdayStart) return `Yesterday at ${hm}`;
  const md = d.toLocaleDateString([], { month: "short", day: "numeric" });
  return `${md} at ${hm}`;
}

function parseColorDetails(raw) {
  const s = (raw || "").trim();
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(s)) {
    let hex = s.slice(1);
    if (hex.length === 3) {
      hex = hex
        .split("")
        .map((c) => c + c)
        .join("");
    }
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return { css: s, label: s.toUpperCase(), sub: `rgb(${r}, ${g}, ${b})` };
  }
  return { css: s, label: s, sub: "" };
}

const historyThumbObserver = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const img = entry.target;
      historyThumbObserver.unobserve(img);
      const id = Number(img.dataset.imgId);
      if (!Number.isFinite(id) || img.src) continue;
      getHistoryImageUrl(id).then((url) => {
        if (url && img.isConnected) img.src = url;
      });
    }
  },
  { root: historyListEl, rootMargin: "120px" }
);

function buildHistoryRow(item, idx, pendingThumbs = null) {
  const row = document.createElement("div");
  row.className = "hist-row" + (idx === historySelectedIndex ? " selected" : "");
  row.dataset.idx = String(idx);
  const type = detectClientHistoryType(item);

  let leadingHtml = `<span class="hist-type-icon"><lucide-icon name="file-text" size="13"></lucide-icon></span>`;
  let labelText = (item.plain || "").slice(0, 140).replace(/\s+/g, " ").trim();

  if (type === "image") {
    leadingHtml = `<img class="hist-thumb" data-img-id="${item.id}" loading="lazy" decoding="async" alt="" />`;
    labelText = `Image (${item.image_width || "?"}×${item.image_height || "?"})`;
  } else if (type === "color") {
    const col = parseColorDetails(item.plain);
    leadingHtml = `<span class="hist-color-dot" style="background:${escapeHtml(col.css)}"></span>`;
    labelText = col.label;
  } else if (type === "link") {
    leadingHtml = `<span class="hist-type-icon link"><lucide-icon name="globe" size="13"></lucide-icon></span>`;
  } else if (type === "email") {
    leadingHtml = `<span class="hist-type-icon email"><lucide-icon name="at-sign" size="13"></lucide-icon></span>`;
  }

  row.innerHTML = `
    ${leadingHtml}
    <span class="hist-row-text">${escapeHtml(labelText)}</span>
    ${item.pinned ? `<span class="hist-pin-icon"><lucide-icon name="pin" size="13"></lucide-icon></span>` : ""}
  `;
  if (item.image_path) {
    const thumbEl = row.querySelector(".hist-thumb");
    const cached = imageUrlCache.get(Number(item.id));
    if (cached) {
      thumbEl.src = cached;
    } else if (thumbEl) {
      if (idx < 12) {
        getHistoryImageUrl(item.id).then((url) => {
          if (url && thumbEl.isConnected) thumbEl.src = url;
        });
      } else if (pendingThumbs) {
        pendingThumbs.push(thumbEl);
      } else {
        historyThumbObserver.observe(thumbEl);
      }
    }
  }
  row.addEventListener("click", () => {
    selectHistoryIndex(idx);
  });
  row.addEventListener("dblclick", (e) => {
    e.preventDefault();
    selectHistoryIndex(idx);
    runAsyncTask("copy_history_item", { id: item.id });
  });
  if (item.image_path) {
    row.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      selectHistoryIndex(idx);
      openHistImgCtxMenu(e.clientX, e.clientY);
    });
  }
  return row;
}

function appendHistoryBatch(targetCount) {
  const end = Math.min(historyItems.length, Math.max(targetCount, historyRenderedCount + HISTORY_BATCH));
  if (end <= historyRenderedCount) return;
  const frag = document.createDocumentFragment();
  const pendingThumbs = [];
  for (let i = historyRenderedCount; i < end; i++) {
    const item = historyItems[i];
    const group = getHistoryGroupLabel(item);
    if (group !== historyLastGroup) {
      const hdr = document.createElement("div");
      hdr.className = "hist-group-header";
      hdr.textContent = group;
      frag.appendChild(hdr);
      historyLastGroup = group;
    }
    const row = buildHistoryRow(item, i, pendingThumbs);
    historyRowEls[i] = row;
    frag.appendChild(row);
  }
  historyListEl.appendChild(frag);
  for (const thumbEl of pendingThumbs) {
    historyThumbObserver.observe(thumbEl);
  }
  historyRenderedCount = end;
}

historyListEl.addEventListener(
  "scroll",
  () => {
    if (historyRenderedCount >= historyItems.length) return;
    if (historyListEl.scrollTop + historyListEl.clientHeight >= historyListEl.scrollHeight - 160) {
      appendHistoryBatch(historyRenderedCount + HISTORY_BATCH);
    }
  },
  { passive: true }
);

function renderHistoryInfoRows(rows) {
  historyInfoRows.innerHTML = rows
    .map(
      ([k, v]) => `
        <div class="history-info-row">
          <span class="history-info-key">${escapeHtml(k)}</span>
          <span class="history-info-val">${escapeHtml(v)}</span>
        </div>
      `
    )
    .join("");
}

function updateHistoryPreview() {
  const active = historyItems[historySelectedIndex];
  if (!active) return;
  const type = detectClientHistoryType(active);

  historyPreviewImgWrap.classList.add("hidden");
  historyPreviewColorWrap.classList.add("hidden");
  historyPreviewLinkWrap.classList.add("hidden");
  historyPreviewText.classList.add("hidden");
  activePreviewLinkUrl = "";

  const infoRows = [];
  if (active.source_app) {
    infoRows.push(["Source", active.source_app]);
  }

  if (type === "image") {
    historyPreviewImgWrap.classList.remove("hidden");
    const cached = imageUrlCache.get(active.id);
    historyPreviewImg.src = cached || "";
    getHistoryImageUrl(active.id).then((url) => {
      if (url && historyItems[historySelectedIndex]?.id === active.id) {
        historyPreviewImg.src = url;
      }
    });
    const kb = Math.round((active.char_count || 0) / 1024);
    historyMetaEl.textContent = `${active.image_width || "?"}×${active.image_height || "?"} · ${kb} KB`;
    histConfBtn.classList.add("hidden");
    histEditBtn.classList.remove("hidden");
    histSaveBtn.classList.remove("hidden");

    infoRows.push(["Type", "Image"]);
    infoRows.push(["Copied", formatCopiedTime(active.timestamp_secs)]);
    infoRows.push(["Dimensions", `${active.image_width || "?"} × ${active.image_height || "?"} (${kb} KB)`]);
  } else if (type === "color") {
    historyPreviewColorWrap.classList.remove("hidden");
    const col = parseColorDetails(active.plain);
    historyColorSwatch.style.background = col.css;
    historyColorLabel.textContent = col.label;
    historyColorSub.textContent = col.sub;
    historyMetaEl.textContent = col.label;
    histConfBtn.classList.add("hidden");
    histEditBtn.classList.add("hidden");
    histSaveBtn.classList.add("hidden");

    infoRows.push(["Type", "Color"]);
    infoRows.push(["Copied", formatCopiedTime(active.timestamp_secs)]);
    if (col.sub) infoRows.push(["RGB", col.sub]);
  } else if (type === "link" || type === "email") {
    historyPreviewLinkWrap.classList.remove("hidden");
    const trimmed = (active.plain || "").trim();
    if (type === "email") {
      activePreviewLinkUrl = `mailto:${trimmed}`;
      historyLinkIcon.innerHTML = `<lucide-icon name="at-sign" size="20"></lucide-icon>`;
      historyLinkHost.textContent = trimmed;
      historyLinkUrl.textContent = "Email address";
      histOpenLinkBtn.textContent = "Send Email";
    } else {
      activePreviewLinkUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      let host = trimmed;
      try {
        host = new URL(activePreviewLinkUrl).hostname;
      } catch {}
      historyLinkIcon.innerHTML = `<lucide-icon name="globe" size="20"></lucide-icon>`;
      historyLinkHost.textContent = host;
      historyLinkUrl.textContent = trimmed;
      histOpenLinkBtn.textContent = "Open in Browser";
    }
    historyMetaEl.textContent = `${active.char_count} chars`;
    histConfBtn.classList.add("hidden");
    histEditBtn.classList.add("hidden");
    histSaveBtn.classList.add("hidden");

    infoRows.push(["Type", type === "email" ? "Email" : "Link"]);
    infoRows.push(["Copied", formatCopiedTime(active.timestamp_secs)]);
  } else {
    historyPreviewText.classList.remove("hidden");
    const full = active.plain || "";
    historyPreviewText.textContent =
      full.length > 12000 ? `${full.slice(0, 12000)}\n\n… (truncated preview — full text copied on Enter)` : full;
    historyMetaEl.textContent = `${active.char_count} chars`;
    histConfBtn.classList.remove("hidden");
    histEditBtn.classList.add("hidden");
    histSaveBtn.classList.add("hidden");

    infoRows.push(["Type", active.html ? "Rich Text" : "Text"]);
    infoRows.push(["Copied", formatCopiedTime(active.timestamp_secs)]);
    infoRows.push(["Characters", Number(active.char_count || 0).toLocaleString()]);
  }

  renderHistoryInfoRows(infoRows);
  histPinBtn.textContent = active.pinned ? "Unpin" : "Pin";
}

function selectHistoryIndex(nextIdx) {
  if (historyItems.length === 0) return;
  const prevRow = historyRowEls[historySelectedIndex];
  if (prevRow) prevRow.classList.remove("selected");
  historySelectedIndex = Math.max(0, Math.min(nextIdx, historyItems.length - 1));
  if (historySelectedIndex >= historyRenderedCount) {
    appendHistoryBatch(historySelectedIndex + HISTORY_BATCH);
  }
  const selRow = historyRowEls[historySelectedIndex];
  if (selRow) {
    selRow.classList.add("selected");
    selRow.scrollIntoView({ block: "nearest" });
  }
  updateHistoryPreview();
}

async function refreshHistory() {
  const q = appEl.dataset.view === "history" ? searchInput.value.trim() : "";
  try {
    historyItems = await invoke("list_clipboard_history", {
      query: q,
      filterType: historyFilterType,
    });
  } catch {
    historyItems = [];
  }
  historySelectedIndex = Math.max(
    0,
    Math.min(historySelectedIndex, Math.max(0, historyItems.length - 1))
  );
  renderHistory();
}

function renderHistory() {
  historyThumbObserver.disconnect();
  historyListEl.innerHTML = "";
  historyRenderedCount = 0;
  historyRowEls = [];
  historyLastGroup = null;
  if (historyItems.length === 0) {
    historyListEl.innerHTML = `<div class="history-empty">No clipboard items match.</div>`;
    historyPreviewImgWrap.classList.add("hidden");
    historyPreviewColorWrap.classList.add("hidden");
    historyPreviewLinkWrap.classList.add("hidden");
    historyPreviewText.classList.remove("hidden");
    historyPreviewText.textContent = "";
    historyInfoRows.innerHTML = "";
    historyMetaEl.textContent = "0 items";
    histEditBtn.classList.add("hidden");
    histSaveBtn.classList.add("hidden");
    return;
  }

  appendHistoryBatch(Math.max(HISTORY_BATCH, historySelectedIndex + 10));
  const selRow = historyRowEls[historySelectedIndex];
  selRow?.scrollIntoView({ block: "nearest" });
  updateHistoryPreview();
}

async function runAsyncTask(cmdName, args = {}) {
  setStatus("loading", "Working...");
  const isPicker =
    cmdName === "pick_and_convert_file" || cmdName === "save_history_image_to_file";
  if (isPicker) pickerOpen = true;
  try {
    const msg = await invoke(cmdName, args);
    setStatus("done", msg);
    if (
      cmdName === "convert_clipboard_now" ||
      cmdName === "convert_markdown_file" ||
      cmdName === "convert_markdown_text" ||
      cmdName === "export_scratchpad_txt" ||
      cmdName === "copy_history_item"
    ) {
      pixelWave.play("confirm");
    }
    await refreshCommands();
    if (appEl.dataset.view === "history") await refreshHistory();
  } catch (err) {
    setStatus("error", String(err));
  } finally {
    if (isPicker) {
      lastOpenedAt = Date.now();
      pickerOpen = false;
    }
  }
}

async function executePaletteItem(item) {
  if (!item || !item.enabled) return;
  closeActionPanel();
  if (item.kind === "slash_hint") {
    searchInput.value = `${item.prefix} `;
    searchInput.focus();
    selectedIndex = 0;
    applyPaletteFilter();
    return;
  }
  if (item.kind === "telegram") {
    await runAsyncTask("open_telegram_chat", { query: item.query || "" });
    return;
  }
  if (item.kind === "tab") {
    await runAsyncTask("focus_browser_tab", {
      browserId: item.browserId,
      browserName: item.browserName,
      tabId: item.tabId,
      windowId: item.windowId,
      tabTitle: item.title || "",
      windowActiveTitle: item.windowActiveTitle || "",
    });
    return;
  }
  if (item.kind === "window") {
    await runAsyncTask("focus_window_by_id", { xid: item.xid });
    return;
  }
  if (item.kind === "app") {
    await runAsyncTask("launch_desktop_app", { id: item.id, exec: item.exec });
    return;
  }
  if (item.kind === "file") {
    await runAsyncTask("open_clipboard_url", { url: item.path });
    return;
  }
  if (item.kind === "google") {
    const url = `https://www.google.com/search?q=${encodeURIComponent(item.query)}`;
    await runAsyncTask("open_clipboard_url", { url });
    return;
  }
  if (item.kind === "ai_quote") {
    searchInput.value = "";
    switchView("ai");
    settingsAiExt.openWithQuote(item.payload || "");
    return;
  }
  if (item.kind === "ai") {
    // `/ai` slash command ALWAYS starts a fresh new chat session
    settingsAiExt.resetChatSession();
    searchInput.value = "";
    switchView("ai");
    if (item.query) {
      settingsAiExt.askAi(item.query, null);
    }
    return;
  }
  if (item.kind === "extension") {
    setStatus("loading", `Running ${item.title}...`);
    try {
      const res = await invoke("run_user_extension", {
        id: item.id,
        query: item.query || "",
      });
      if (res.kind === "toast" || res.kind === "clipboard") {
        setStatus("done", res.text);
        if (pixelWaveEnabled) pixelWave.play("confirm");
      } else {
        settingsAiExt.renderExtensionResult(res);
        switchView("ext");
        setStatus("done", res.title);
      }
    } catch (err) {
      setStatus("error", String(err));
    }
    return;
  }
  if (item.kind === "translate") {
    searchInput.value = item.query || "";
    switchView("translate");
    return;
  }
  if (item.kind === "sticky") {
    searchInput.value = item.query || "";
    switchView("sticky");
    return;
  }
  if (item.kind === "sticky_new") {
    openNewStickyNote();
    return;
  }
  if (item.kind === "context") {
    invoke("record_command_usage", { id: item.id }).catch(() => {});
    if (item.id === "ctx.convert_md_path") {
      await runAsyncTask("convert_markdown_file", { path: item.payload });
    } else if (item.id === "ctx.convert_md_text") {
      await runAsyncTask("convert_markdown_text", { text: item.payload });
    } else if (item.id === "ctx.open_url" || item.id === "ctx.open_path") {
      await runAsyncTask("open_clipboard_url", { url: item.payload });
    } else if (item.id === "ctx.format_json") {
      await runAsyncTask("format_clipboard_json", { text: item.payload || null });
    } else if (item.id === "ctx.minify_json") {
      await runAsyncTask("minify_clipboard_json", { text: item.payload || null });
    } else if (item.id === "ctx.timestamp") {
      await runAsyncTask("convert_clipboard_timestamp", { secs: item.payload });
    } else if (item.id === "ctx.copy_text") {
      await runAsyncTask("copy_plain_text", { text: item.payload });
    } else if (item.id === "md2conf.clipboard") {
      await runAsyncTask("convert_clipboard_now");
    }
    return;
  }
  invoke("record_command_usage", { id: item.id }).catch(() => {});
  if (item.id === "md2conf.clipboard") {
    await runAsyncTask("convert_clipboard_now");
  } else if (item.id === "md2conf.dropzone") {
    switchView("drop");
  } else if (item.id === "md2conf.pick_file") {
    await runAsyncTask("pick_and_convert_file");
  } else if (item.id === "md2conf.last_file") {
    await runAsyncTask("convert_last_file");
  } else if (item.id === "clip.history") {
    switchView("history");
  } else if (item.id === "util.window_switcher") {
    switchView("windows");
  } else if (item.id === "util.browser_tabs") {
    switchView("tabs");
  } else if (item.id === "notes.sticky") {
    searchInput.value = "";
    switchView("sticky");
  } else if (item.id === "notes.sticky_new") {
    openNewStickyNote();
  } else if (item.id === "notes.scratchpad") {
    switchView("scratchpad");
  } else if (item.id === "util.translate") {
    searchInput.value = "";
    switchView("translate");
  } else if (item.id === "ai.ask") {
    // Opening from Command Palette list item opens the recent AI Chats list
    searchInput.value = "";
    switchView("ai");
    settingsAiExt.openSessionsList();
  } else if (item.id === "app.settings") {
    searchInput.value = "";
    switchView("settings");
  } else if (item.id === "app.version") {
    await runAsyncTask("copy_plain_text", { text: item.title });
  } else if (item.id === "util.color_picker") {
    pickerOpen = true;
    setStatus("loading", "Click anywhere on screen to pick a color...");
    try {
      const picked = await invoke("pick_screen_color");
      setStatus("done", `Copied ${picked.hex} (${picked.rgb})`);
    } catch (err) {
      setStatus("error", String(err));
    } finally {
      lastOpenedAt = Date.now();
      pickerOpen = false;
    }
  }
}

function openActionPanel() {
  actionPanelOpen = true;
  const actions =
    appEl.dataset.view === "history"
      ? [
          {
            label: "Copy Selected",
            shortcut: "Enter",
            run: () => {
              const cur = historyItems[historySelectedIndex];
              if (cur) runAsyncTask("copy_history_item", { id: cur.id });
            },
          },
          ...(historyItems[historySelectedIndex]?.image_path
            ? [
                {
                  label: "Save Image...",
                  shortcut: "Ctrl+S",
                  run: () => {
                    const cur = historyItems[historySelectedIndex];
                    if (cur && cur.image_path) {
                      runAsyncTask("save_history_image_to_file", { id: cur.id });
                    }
                  },
                },
              ]
            : []),
          {
            label: "Convert to Confluence",
            shortcut: "Ctrl+Shift+↵",
            run: () => {
              const cur = historyItems[historySelectedIndex];
              if (cur) runAsyncTask("convert_history_item_to_confluence", { id: cur.id });
            },
          },
          {
            label: "Ask AI about this item",
            shortcut: "AI",
            run: () => {
              const cur = historyItems[historySelectedIndex];
              if (cur && cur.plain) {
                settingsAiExt.resetChatSession();
                searchInput.value = "";
                switchView("ai");
                settingsAiExt.askAi("Summarize or explain this concisely", cur.plain.slice(0, 6000));
              }
            },
          },
          {
            label: "Toggle Pin",
            shortcut: "Ctrl+P",
            run: async () => {
              const cur = historyItems[historySelectedIndex];
              if (cur) {
                await invoke("toggle_pin_history_item", { id: cur.id });
                await refreshHistory();
              }
            },
          },
          {
            label: "Clear Unpinned History",
            shortcut: "Clear",
            run: async () => {
              await invoke("clear_unpinned_history");
              await refreshHistory();
              setStatus("done", "Cleared unpinned history.");
            },
          },
        ]
      : [
          { label: "Convert Clipboard", shortcut: "Ctrl+V", run: () => runAsyncTask("convert_clipboard_now") },
          { label: "Clipboard History", shortcut: "Ctrl+H", run: () => switchView("history") },
          { label: "Markdown Drop Zone", shortcut: "Drop", run: () => switchView("drop") },
          { label: "Hide to Tray", shortcut: "Esc", run: () => invoke("hide_main_window") },
        ];

  actionPanelList.innerHTML = "";
  for (const act of actions) {
    const item = document.createElement("div");
    item.className = "action-item";
    item.innerHTML = `<span>${act.label}</span><kbd>${act.shortcut}</kbd>`;
    item.addEventListener("click", () => {
      closeActionPanel();
      act.run();
    });
    actionPanelList.appendChild(item);
  }
  actionPanel.classList.remove("hidden");
}

function closeActionPanel() {
  actionPanelOpen = false;
  actionPanel.classList.add("hidden");
}

function handleSearchChange() {
  lockHoverSelection();
  if (appEl.dataset.view === "sticky") {
    stickyBoard.filter(searchInput.value.trim());
    return;
  }
  if (appEl.dataset.view === "translate") {
    const q = searchInput.value.trim();
    if (translateDebounceTimer) clearTimeout(translateDebounceTimer);
    if (!q) {
      translateSourceEl.textContent = "EN → VI";
      translateIpaEl.classList.add("hidden");
      translateSpellBannerEl.classList.add("hidden");
      translateSpellBannerEl.innerHTML = "";
      translateMainTextEl.textContent = "Type an English word or phrase above...";
      translateEntriesEl.innerHTML = "";
      lastTranslationText = "";
      return;
    }
    translateDebounceTimer = setTimeout(() => runTranslateQuery(q), 280);
    return;
  }
  if (appEl.dataset.view === "history") {
    historySelectedIndex = 0;
    refreshHistory();
  } else if (appEl.dataset.view === "windows") {
    selectedIndex = 0;
    applyWindowsFilter();
  } else if (appEl.dataset.view === "tabs") {
    selectedIndex = 0;
    applyTabsFilter();
  } else {
    selectedIndex = 0;
    applyPaletteFilter();
  }
}

scratchpadInput.addEventListener("input", () => {
  scratchpadMeta.textContent = formatScratchpadMeta(scratchpadInput.value, "Saving...");
  if (scratchSaveTimer) clearTimeout(scratchSaveTimer);
  scratchSaveTimer = setTimeout(async () => {
    try {
      await invoke("save_scratchpad", { content: scratchpadInput.value });
      scratchpadMeta.textContent = formatScratchpadMeta(scratchpadInput.value, "Auto-saved");
    } catch {
      scratchpadMeta.textContent = "Save failed · Pinned";
    }
  }, 250);
});

async function saveScratchpadAsTxt() {
  pickerOpen = true;
  setStatus("loading", "Saving .txt...");
  try {
    const msg = await invoke("export_scratchpad_txt", { content: scratchpadInput.value });
    setStatus("done", msg);
  } catch (err) {
    setStatus("error", String(err));
  } finally {
    lastOpenedAt = Date.now();
    pickerOpen = false;
    scratchpadInput.focus();
  }
}

function nextImeMode(cur) {
  if (cur === "en") return "telex";
  if (cur === "telex") return "vni";
  return "en";
}

function imeLabel(mode) {
  if (mode === "telex") return "TLX";
  if (mode === "vni") return "VNI";
  return "EN";
}

function updateScratchImeButton() {
  scratchImeBtn.textContent = imeLabel(editorImeMode);
  scratchImeBtn.classList.toggle("accent", editorImeMode !== "en");
}
updateScratchImeButton();

scratchImeBtn.addEventListener("click", () => {
  editorImeMode = nextImeMode(editorImeMode);
  localStorage.setItem("ps_editor_ime_mode", editorImeMode);
  updateScratchImeButton();
  scratchpadInput.focus();
});

function updateSearchImeButton() {
  globalImeBtn.textContent = imeLabel(imeMode);
  globalImeBtn.classList.toggle("active", imeMode !== "en");
}
updateSearchImeButton();

function toggleSearchTelex() {
  imeMode = nextImeMode(imeMode);
  localStorage.setItem("ps_ime_mode", imeMode);
  updateSearchImeButton();
  const label =
    imeMode === "telex"
      ? "Vietnamese (Telex)"
      : imeMode === "vni"
      ? "Vietnamese (VNI)"
      : "English";
  setStatus("done", `Input Mode: ${label}`);
  if (appEl.dataset.view === "scratchpad") {
    editorImeMode = imeMode;
    localStorage.setItem("ps_editor_ime_mode", editorImeMode);
    updateScratchImeButton();
    scratchpadInput.focus();
  } else {
    searchInput.focus();
  }
}

globalImeBtn.addEventListener("click", toggleSearchTelex);

attachInlineTelex(scratchpadInput, () => editorImeMode);
// Inline Vietnamese Telex / VNI in the search bar:
// - Always active after `/tg ` for Vietnamese Telegram contacts (uses VNI if selected, else Telex)
// - Active everywhere in Search when user selects TLX or VNI (Alt+Z or header badge),
//   except while typing a `/prefix` token or in the EN->VI dictionary view.
attachInlineTelex(searchInput, () => {
  const val = searchInput.value;
  if (appEl.dataset.view === "translate") return "en";
  if (/^\/(tg|telegram)\s/i.test(val)) return imeMode === "vni" ? "vni" : "telex";
  if (val.startsWith("/") && !val.includes(" ")) return "en";
  return imeMode;
});

scratchSaveBtn.addEventListener("click", saveScratchpadAsTxt);

scratchConfBtn.addEventListener("click", () => {
  runAsyncTask("convert_markdown_text", { text: scratchpadInput.value });
});

scratchCopyBtn.addEventListener("click", () => {
  runAsyncTask("copy_plain_text", { text: scratchpadInput.value });
});

scratchClearBtn.addEventListener("click", async () => {
  scratchpadInput.value = "";
  await invoke("save_scratchpad", { content: "" }).catch(() => {});
  scratchpadMeta.textContent = formatScratchpadMeta("", "Cleared");
  scratchpadInput.focus();
});

async function runTranslateQuery(query) {
  const seq = ++translateSeq;
  translateSourceEl.textContent = query;
  translateIpaEl.classList.add("hidden");
  translateSpellBannerEl.classList.add("hidden");
  translateSpellBannerEl.innerHTML = "";
  translateMainTextEl.textContent = "Translating...";
  translateEntriesEl.innerHTML = "";
  setStatus("loading", "Translating...");

  try {
    const res = await invoke("translate_en_vi", { query });
    if (seq !== translateSeq) return;
    lastTranslationText = res.translated || "";
    translateSourceEl.textContent = res.source;
    if (res.ipa) {
      translateIpaEl.textContent = res.ipa;
      translateIpaEl.classList.remove("hidden");
    } else {
      translateIpaEl.classList.add("hidden");
    }
    if (res.did_you_mean) {
      translateSpellBannerEl.innerHTML = `<span class="translate-spell-label">Có thể sai chính tả · Ý bạn là:</span><button type="button" class="translate-spell-btn" id="translate-spell-fix-btn">${escapeHtml(res.did_you_mean)}</button>`;
      translateSpellBannerEl.classList.remove("hidden");
      translateSpellBannerEl.querySelector("#translate-spell-fix-btn")?.addEventListener("click", () => {
        searchInput.value = res.did_you_mean;
        runTranslateQuery(res.did_you_mean);
      });
    } else if (res.not_in_dict) {
      translateSpellBannerEl.innerHTML = `<span class="translate-spell-label">Không có trong từ điển EN (có thể sai chính tả)</span>`;
      translateSpellBannerEl.classList.remove("hidden");
    } else {
      translateSpellBannerEl.classList.add("hidden");
    }
    translateMainTextEl.textContent = res.translated;
    translateEntriesEl.innerHTML = "";
    if (Array.isArray(res.entries) && res.entries.length > 0) {
      for (const entry of res.entries) {
        const row = document.createElement("div");
        row.className = "translate-entry-row";
        row.innerHTML = `
          <span class="translate-pos">${escapeHtml(entry.pos)}</span>
          <div class="translate-terms">
            ${entry.terms
              .map((t) => `<span class="translate-term-chip">${escapeHtml(t)}</span>`)
              .join("")}
          </div>
        `;
        row.querySelectorAll(".translate-term-chip").forEach((chip) => {
          chip.addEventListener("click", () => {
            runAsyncTask("copy_plain_text", { text: chip.textContent || "" });
          });
        });
        translateEntriesEl.appendChild(row);
      }
    }
    setStatus("done", res.from_cache ? "Translated (cached)" : "Translated");
    pixelWave.play("confirm");
  } catch (err) {
    if (seq !== translateSeq) return;
    lastTranslationText = "";
    translateMainTextEl.textContent = String(err);
    setStatus("error", String(err));
  }
}

translateCopyBtn.addEventListener("click", () => {
  if (lastTranslationText) {
    runAsyncTask("copy_plain_text", { text: lastTranslationText });
  }
});

async function openNewStickyNote() {
  searchInput.value = "";
  closeActionPanel();
  switchView("sticky", { silent: true });
  await stickyBoard.open("");
  stickyBoard.createNew();
}

const stickyBoard = createStickyBoard({
  invoke,
  searchInput,
  setStatus,
  setKeepOpen: (keep) => {
    keepWindowOpen = Boolean(keep);
    invoke("set_keep_open", { keep: keepWindowOpen }).catch(() => {});
  },
});

const settingsAiExt = createSettingsAiExt({
  invoke,
  setStatus,
  getImeMode: () => editorImeMode,
  setKeepOpen: (keep) => {
    keepWindowOpen = Boolean(keep);
    invoke("set_keep_open", { keep: keepWindowOpen }).catch(() => {});
  },
  onConfigApplied: (cfg) => {
    pixelWaveEnabled = Boolean(cfg.pixel_wave_enabled);
    if (cfg.default_ime && ["en", "telex", "vni"].includes(cfg.default_ime)) {
      imeMode = cfg.default_ime;
      localStorage.setItem("ps_ime_mode", imeMode);
      updateSearchImeButton();
    }
  },
  onExtensionsReloaded: (exts) => {
    userExtensions = exts || [];
  },
  onNavigateView: (targetView) => {
    switchView(targetView);
  },
});

window.__psRefreshPalette = applyPaletteFilter;

const imageEditor = createImageEditor({
  invoke,
  setStatus,
  getImeMode: () => editorImeMode,
  setKeepOpen: (keep) => {
    keepWindowOpen = Boolean(keep);
    invoke("set_keep_open", { keep: keepWindowOpen }).catch(() => {});
  },
  onSaved: async () => {
    historySelectedIndex = 0;
    await refreshHistory();
  },
});

histEditBtn.addEventListener("click", async () => {
  const active = historyItems[historySelectedIndex];
  if (!active || !active.image_path) return;
  const url = await getHistoryImageUrl(active.id);
  if (url) imageEditor.open(url);
});

histSaveBtn.addEventListener("click", () => {
  const cur = historyItems[historySelectedIndex];
  if (cur && cur.image_path) {
    runAsyncTask("save_history_image_to_file", { id: cur.id });
  }
});

// Event bindings
searchInput.addEventListener("input", handleSearchChange);
searchInput.addEventListener("compositionupdate", handleSearchChange);
searchInput.addEventListener("compositionend", handleSearchChange);

calcCard.addEventListener("click", () => {
  if (activeCalc) runAsyncTask("copy_plain_text", { text: activeCalc.formatted });
});

backBtn.addEventListener("click", () => {
  searchInput.value = "";
  switchView("palette");
  applyPaletteFilter();
});

dropSelectBtn.addEventListener("click", () => runAsyncTask("pick_and_convert_file"));
dropClipBtn.addEventListener("click", () => runAsyncTask("convert_clipboard_now"));

histCopyBtn.addEventListener("click", () => {
  const cur = historyItems[historySelectedIndex];
  if (cur) runAsyncTask("copy_history_item", { id: cur.id });
});
histConfBtn.addEventListener("click", () => {
  const cur = historyItems[historySelectedIndex];
  if (cur) runAsyncTask("convert_history_item_to_confluence", { id: cur.id });
});
histPinBtn.addEventListener("click", async () => {
  const cur = historyItems[historySelectedIndex];
  if (cur) {
    await invoke("toggle_pin_history_item", { id: cur.id });
    await refreshHistory();
  }
});
histDelBtn.addEventListener("click", async () => {
  const cur = historyItems[historySelectedIndex];
  if (cur) {
    await invoke("delete_history_item", { id: cur.id });
    await refreshHistory();
  }
});

window.addEventListener("keydown", async (event) => {
  if (event.isComposing || event.keyCode === 229) return;
  const wnModal = document.getElementById("whats-new-modal");
  if (wnModal && !wnModal.classList.contains("hidden") && event.key === "Escape") {
    event.preventDefault();
    wnModal.classList.add("hidden");
    return;
  }
  if (imageEditor.isOpen()) {
    imageEditor.handleKeydown(event);
    return;
  }
  const ctrl = event.ctrlKey || event.metaKey;
  const key = event.key.toLowerCase();

  // Failsafe: if the window received keyboard input but DOM focus hasn't settled on
  // searchInput yet, focus searchInput immediately so the very first character is never lost.
  const view = appEl.dataset.view;
  const activeTag = document.activeElement?.tagName;
  if (
    !actionPanelOpen &&
    !imageEditor.isOpen() &&
    activeTag !== "INPUT" &&
    activeTag !== "TEXTAREA" &&
    !ctrl &&
    !event.altKey &&
    event.key.length === 1 &&
    document.activeElement !== searchInput &&
    (view === "palette" || view === "history" || view === "windows" || view === "tabs" || view === "translate")
  ) {
    searchInput.focus();
  }

  if (event.altKey && !ctrl && key === "z") {
    event.preventDefault();
    toggleSearchTelex();
    return;
  }

  if (ctrl && key === "k") {
    event.preventDefault();
    if (actionPanelOpen) closeActionPanel();
    else openActionPanel();
    return;
  }

  if (ctrl && event.key === ",") {
    event.preventDefault();
    switchView(appEl.dataset.view === "settings" ? "palette" : "settings");
    return;
  }

  if (ctrl && key === "h") {
    event.preventDefault();
    switchView(appEl.dataset.view === "history" ? "palette" : "history");
    return;
  }

  if (ctrl && key === "v" && appEl.dataset.view === "drop") {
    event.preventDefault();
    runAsyncTask("convert_clipboard_now");
    return;
  }

  if (event.key === "Escape") {
    event.preventDefault();
    if (histImgCtxMenu && !histImgCtxMenu.classList.contains("hidden")) {
      closeHistImgCtxMenu();
    } else if (!histFilterMenu.classList.contains("hidden")) {
      closeHistFilterMenu();
    } else if (imageEditor.isOpen()) {
      imageEditor.close();
    } else if (actionPanelOpen) {
      closeActionPanel();
    } else if (appEl.dataset.view === "sticky" && stickyBoard.isEditing()) {
      await stickyBoard.closeEditor();
    } else if (appEl.dataset.view !== "palette") {
      searchInput.value = "";
      switchView("palette");
      applyPaletteFilter();
    } else if (searchInput.value) {
      searchInput.value = "";
      applyPaletteFilter();
    } else {
      invoke("hide_main_window").catch(() => {});
    }
    return;
  }

  if (actionPanelOpen) return;

  if (appEl.dataset.view === "ai" && event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    const q = searchInput.value.trim();
    if (q) settingsAiExt.askAi(q);
    return;
  }

  // History view keyboard navigation
  if (appEl.dataset.view === "history") {
    if (imageEditor.handleKeydown(event)) return;
    const cur = historyItems[historySelectedIndex];
    if (event.key === "ArrowDown" && historyItems.length > 0) {
      event.preventDefault();
      selectHistoryIndex((historySelectedIndex + 1) % historyItems.length);
    } else if (event.key === "ArrowUp" && historyItems.length > 0) {
      event.preventDefault();
      selectHistoryIndex((historySelectedIndex - 1 + historyItems.length) % historyItems.length);
    } else if (event.key === "Enter" && cur) {
      event.preventDefault();
      if (ctrl && event.shiftKey) {
        runAsyncTask("convert_history_item_to_confluence", { id: cur.id });
      } else {
        runAsyncTask("copy_history_item", { id: cur.id });
      }
    } else if (ctrl && key === "s" && cur && cur.image_path) {
      event.preventDefault();
      runAsyncTask("save_history_image_to_file", { id: cur.id });
    } else if (ctrl && key === "p" && cur) {
      event.preventDefault();
      await invoke("toggle_pin_history_item", { id: cur.id });
      await refreshHistory();
    } else if (event.key === "Delete" && cur && document.activeElement !== searchInput) {
      event.preventDefault();
      await invoke("delete_history_item", { id: cur.id });
      await refreshHistory();
    }
    return;
  }

  if (ctrl && key === "s" && appEl.dataset.view === "scratchpad") {
    event.preventDefault();
    saveScratchpadAsTxt();
    return;
  }

  if (ctrl && key === "n") {
    event.preventDefault();
    if (appEl.dataset.view === "sticky") {
      if (!stickyBoard.isEditing()) stickyBoard.createNew();
      return;
    }
    switchView(appEl.dataset.view === "scratchpad" ? "palette" : "scratchpad");
    return;
  }

  if (appEl.dataset.view === "translate") {
    if (event.key === "Enter") {
      event.preventDefault();
      const q = searchInput.value.trim();
      if (translateDebounceTimer) {
        clearTimeout(translateDebounceTimer);
        translateDebounceTimer = null;
        if (q) runTranslateQuery(q);
      } else if (lastTranslationText) {
        runAsyncTask("copy_plain_text", { text: lastTranslationText });
      } else if (q) {
        runTranslateQuery(q);
      }
    }
    return;
  }

  if (appEl.dataset.view !== "palette" && appEl.dataset.view !== "windows" && appEl.dataset.view !== "tabs") return;

  if (event.key === "ArrowDown") {
    event.preventDefault();
    lockHoverSelection();
    if (paletteItems.length > 0) {
      selectedIndex = (selectedIndex + 1) % paletteItems.length;
      updateSelectionHighlight(true);
    }
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    lockHoverSelection();
    if (paletteItems.length > 0) {
      selectedIndex = (selectedIndex - 1 + paletteItems.length) % paletteItems.length;
      updateSelectionHighlight(true);
    }
  } else if (event.key === "Enter") {
    event.preventDefault();
    if (activeCalc) {
      runAsyncTask("copy_plain_text", { text: activeCalc.formatted });
    } else if (paletteItems[selectedIndex]) {
      executePaletteItem(paletteItems[selectedIndex]);
    }
  }
});

function focusSearchInput() {
  window.focus();
  if (document.activeElement !== searchInput) {
    searchInput.focus({ preventScroll: true });
  }
  requestAnimationFrame(() => {
    if (document.activeElement !== searchInput) {
      window.focus();
      searchInput.focus({ preventScroll: true });
    }
  });
  setTimeout(() => {
    if (document.activeElement !== searchInput) {
      searchInput.focus({ preventScroll: true });
    }
  }, 60);
}

window.addEventListener("focus", () => {
  if (imageEditor.isOpen()) return;
  if (appEl.dataset.view === "palette" || appEl.dataset.view === "history") {
    searchInput.focus();
  }
});

// Click-outside auto-hide is handled centrally by Rust WindowEvent::Focused(false)
// so screenshot overlays (Print Screen / Flameshot) never prematurely close the palette.

async function syncSurfaceMode() {
  try {
    const hasBms = await invoke("has_blur_my_shell");
    appEl.classList.toggle("solid-fallback", !hasBms);
  } catch {
    appEl.classList.remove("solid-fallback");
  }
}

// Tauri native events
if (window.__TAURI__?.event?.listen) {
  const { listen } = window.__TAURI__.event;
  listen("window-hidden", () => {
    if (pendingSwitchTimer) {
      clearTimeout(pendingSwitchTimer);
      pendingSwitchTimer = null;
    }
    imageEditor.close();
    settingsAiExt.setAiVisible(false);
    settingsAiExt.clearExtensionWebview();
    stopPaletteDotMatrices(false);
    pixelWave.stop();
  });
  listen("window-focused", () => {
    if (imageEditor.isOpen()) return;
    if (appEl.dataset.view === "palette") {
      startPaletteDotMatrices();
      focusSearchInput();
    } else if (appEl.dataset.view === "history") {
      focusSearchInput();
    }
  });
  listen("palette-opened", async () => {
    lastOpenedAt = Date.now();
    lockHoverSelection();
    selectedIndex = 0;
    pixelWave.stop();
    resetAllScrolls();
    switchView("palette", { silent: true });
    searchInput.value = "";
    // Focus immediately before async IPC so first keystroke has 0ms latency
    focusSearchInput();
    activePrimarySelection = await invoke("take_pending_selection").catch(() => null);
    refreshCommands().then(() => {
      paletteView.scrollTop = 0;
    });
  });

  listen("primary-selection-ready", async () => {
    const sel = await invoke("take_pending_selection").catch(() => null);
    if (!sel || sel === activePrimarySelection) return;
    activePrimarySelection = sel;
    if (!paletteView.classList.contains("hidden") && !searchInput.value.trim()) {
      applyPaletteFilter();
    }
  });
  listen("open-view", async (event) => {
    lastOpenedAt = Date.now();
    pixelWave.stop();
    resetAllScrolls();
    const view = event.payload || "palette";
    if (view === "ask-selection") {
      const sel = await invoke("take_pending_selection").catch(() => null);
      switchView("ai", { silent: true });
      settingsAiExt.openWithQuote(sel || "");
    } else if (view === "sticky-new") {
      openNewStickyNote();
    } else {
      switchView(view, { silent: true });
      if (view === "palette" || view === "history") {
        focusSearchInput();
      }
    }
  });
  listen("history-updated", () => {
    if (appEl.dataset.view === "history") refreshHistory();
  });
  listen("sticky-updated", () => {
    if (appEl.dataset.view === "sticky" && !stickyBoard.isEditing()) {
      stickyBoard.filter(searchInput.value.trim());
    }
  });
  listen("update://progress", (event) => {
    settingsAiExt.handleUpdateProgress(event.payload);
  });
  listen("tauri://drag-enter", (event) => {
    // Never hijack internal drag-out from our own list items
    if (draggingOut) return;
    const paths = event.payload?.paths || [];
    const first = (paths[0] || "").toLowerCase();
    if (first.endsWith(".md") || first.endsWith(".markdown")) {
      switchView("drop");
      dropCard.classList.add("drag-over");
    } else if (appEl.dataset.view === "drop") {
      dropCard.classList.add("drag-over");
    }
  });
  listen("tauri://drag-leave", () => {
    dropCard.classList.remove("drag-over");
  });
  listen("tauri://drag-drop", (event) => {
    dropCard.classList.remove("drag-over");
    if (draggingOut) return;
    const paths = event.payload?.paths || [];
    if (paths.length > 0) {
      const p = paths[0];
      const lower = p.toLowerCase();
      if (lower.endsWith(".md") || lower.endsWith(".markdown")) {
        switchView("drop");
        runAsyncTask("convert_markdown_file", { path: p });
      }
    }
  });
}

// Initial boot
syncSurfaceMode();
settingsAiExt.loadConfig().then(() => {
  setTimeout(() => settingsAiExt.checkUpdatesInBackground(), 3000);
  setInterval(() => settingsAiExt.checkUpdatesInBackground(), 3 * 3600 * 1000);
});
settingsAiExt.refreshExtensionsList();
refreshCommands().then(() => searchInput.focus());
