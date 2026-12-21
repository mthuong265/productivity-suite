(() => {
  const { invoke } = window.__TAURI__.core;
  const { listen } = window.__TAURI__.event || {};
  const { getCurrentWindow } = window.__TAURI__.window;
  const win = getCurrentWindow();

  const shellEl = document.getElementById("shelf-shell");
  const compactViewEl = document.getElementById("compact-view");
  const compactTopbarEl = document.getElementById("compact-topbar");
  const emptyTextEl = document.getElementById("empty-text");
  const pileStageEl = document.getElementById("pile-stage");
  const pileBack1El = document.getElementById("pile-back-1");
  const pileBack2El = document.getElementById("pile-back-2");
  const pileTopEl = document.getElementById("pile-top");
  const btnExpand = document.getElementById("btn-expand");
  const capsuleLabelEl = document.getElementById("capsule-label");

  const expandedViewEl = document.getElementById("expanded-view");
  const expHeaderEl = document.getElementById("exp-header");
  const expTitleEl = document.getElementById("exp-title");
  const expSubEl = document.getElementById("exp-sub");
  const expBodyEl = document.getElementById("exp-body");

  const btnClose = document.getElementById("btn-close");
  const btnMenu = document.getElementById("btn-menu");
  const btnBack = document.getElementById("btn-back");
  const btnGridMode = document.getElementById("btn-grid-mode");
  const btnListMode = document.getElementById("btn-list-mode");
  const btnExpClear = document.getElementById("btn-exp-clear");
  const btnExpMenu = document.getElementById("btn-exp-menu");
  const loadingEl = document.getElementById("shelf-loading");
  const toastEl = document.getElementById("shelf-toast");

  let items = [];
  let isExpanded = false;
  let expandedLayout = "grid"; // "grid" | "list"
  let selectedId = null;
  let isHovered = false;
  let toastTimer = null;
  let autoHideTimer = null;
  let pendingDragOut = null;
  const previewCache = new Map();

  function showToast(msg) {
    if (!toastEl || !msg) return;
    toastEl.textContent = String(msg);
    toastEl.classList.add("visible");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("visible"), 1800);
  }

  async function setWindowSizeLogical(width, height) {
    try {
      const LogicalSize = window.__TAURI__?.dpi?.LogicalSize;
      if (LogicalSize) {
        await win.setSize(new LogicalSize(width, height));
      } else {
        await win.setSize({ type: "Logical", width, height });
      }
    } catch {}
  }

  async function setExpanded(expanded) {
    isExpanded = expanded;
    if (expanded) {
      await setWindowSizeLogical(348, 296);
    } else {
      selectedId = null;
      await setWindowSizeLogical(204, 204);
    }
    render();
  }

  function cancelAutoHide() {
    if (autoHideTimer) {
      clearTimeout(autoHideTimer);
      autoHideTimer = null;
    }
  }

  function scheduleAutoHideIfEmpty(delayMs = 1100) {
    cancelAutoHide();
    if (items.length > 0 || isHovered) return;
    autoHideTimer = setTimeout(() => {
      if (items.length === 0 && !isHovered) {
        invoke("shelf_hide").catch(() => {});
      }
    }, delayMs);
  }

  async function syncSurfaceMode() {
    try {
      const hasBms = await invoke("has_blur_my_shell");
      shellEl.classList.toggle("solid-fallback", !hasBms);
    } catch {
      shellEl.classList.remove("solid-fallback");
    }
  }

  function formatBytes(bytes) {
    if (!bytes || bytes <= 0) return "";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function extLabel(item) {
    if (item.kind === "url") return "LINK";
    if (item.kind === "text") return "TXT";
    const name = item.name || "";
    const idx = name.lastIndexOf(".");
    if (idx > 0 && idx < name.length - 1) {
      return name.slice(idx + 1, idx + 5).toUpperCase();
    }
    return item.kind === "image" ? "IMG" : "FILE";
  }

  function summaryText(list) {
    if (list.length === 1) {
      return list[0].name || "1 File";
    }
    const allImages = list.every((it) => it.kind === "image");
    if (allImages) return `${list.length} Images`;
    return `${list.length} Files`;
  }

  async function loadPreview(item) {
    if (!item || item.kind !== "image") return null;
    if (previewCache.has(item.id)) return previewCache.get(item.id);
    try {
      const dataUrl = await invoke("shelf_get_item_preview_data_url", { id: item.id });
      previewCache.set(item.id, dataUrl || null);
      return dataUrl || null;
    } catch {
      previewCache.set(item.id, null);
      return null;
    }
  }

  function attachDragOutGesture(el, getIds) {
    el.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      if (e.target.closest("button")) return;
      pendingDragOut = {
        startX: e.clientX,
        startY: e.clientY,
        fired: false,
        getIds,
      };
    });
  }

  window.addEventListener("mousemove", (e) => {
    if (!pendingDragOut || pendingDragOut.fired) return;
    const dx = e.clientX - pendingDragOut.startX;
    const dy = e.clientY - pendingDragOut.startY;
    if (dx * dx + dy * dy >= 36) {
      pendingDragOut.fired = true;
      const ids = pendingDragOut.getIds();
      pendingDragOut = null;
      if (ids.length > 0) {
        invoke("shelf_start_drag_out", { ids }).catch((err) => showToast(err));
      }
    }
  });

  window.addEventListener("mouseup", (e) => {
    pendingDragOut = null;
    if (e.button === 2) {
      openNativeMenu(e);
    }
  });

  async function renderTopCardVisual(topItem) {
    pileTopEl.innerHTML = "";
    if (!topItem) return;
    const dataUrl = await loadPreview(topItem);
    if (dataUrl) {
      const img = document.createElement("img");
      img.className = "pile-thumb";
      img.src = dataUrl;
      img.alt = topItem.name || "Image";
      pileTopEl.appendChild(img);
      return;
    }
    const sheet = document.createElement("div");
    sheet.className = "doc-sheet";
    const ext = document.createElement("span");
    ext.className = "doc-ext";
    ext.textContent = extLabel(topItem);
    sheet.appendChild(ext);
    pileTopEl.appendChild(sheet);
  }

  async function renderExpandedBody() {
    expBodyEl.innerHTML = "";
    const totalSize = items.reduce((acc, it) => acc + (it.size_bytes || 0), 0);
    expTitleEl.textContent = `${items.length} ${items.length === 1 ? "File" : "Files"}`;
    expSubEl.textContent = formatBytes(totalSize) || `${items.length} items`;

    if (expandedLayout === "grid") {
      const grid = document.createElement("div");
      grid.className = "grid-container";

      for (const item of items) {
        const tile = document.createElement("div");
        tile.className = "grid-tile" + (selectedId === item.id ? " selected" : "");
        tile.title = `${item.name}\nKéo ra ngoài để thả vào app khác`;

        tile.addEventListener("click", () => {
          selectedId = selectedId === item.id ? null : item.id;
          renderExpandedBody();
        });
        tile.addEventListener("dblclick", () => {
          invoke("shelf_open_item", { id: item.id }).catch((err) => showToast(err));
        });

        const thumb = document.createElement("div");
        thumb.className = "tile-thumb";
        const dataUrl = await loadPreview(item);
        if (dataUrl) {
          const img = document.createElement("img");
          img.src = dataUrl;
          thumb.appendChild(img);
        } else {
          thumb.textContent = extLabel(item);
        }

        const name = document.createElement("div");
        name.className = "tile-name";
        name.textContent = item.name || "Untitled";

        const meta = document.createElement("div");
        meta.className = "tile-meta";
        meta.textContent = formatBytes(item.size_bytes) || item.kind.toUpperCase();

        tile.appendChild(thumb);
        tile.appendChild(name);
        tile.appendChild(meta);

        attachDragOutGesture(tile, () => [item.id]);
        grid.appendChild(tile);
      }

      expBodyEl.appendChild(grid);
    } else {
      const list = document.createElement("div");
      list.className = "list-container";

      for (const item of items) {
        const row = document.createElement("div");
        row.className = "list-row";

        const badge = document.createElement("div");
        badge.className = "list-badge";
        badge.textContent = extLabel(item);

        const meta = document.createElement("div");
        meta.className = "list-meta";
        const name = document.createElement("div");
        name.className = "list-name";
        name.textContent = item.name || "Untitled";
        const sub = document.createElement("div");
        sub.className = "list-sub";
        sub.textContent = formatBytes(item.size_bytes) || item.kind.toUpperCase();
        meta.appendChild(name);
        meta.appendChild(sub);

        const ops = document.createElement("div");
        ops.className = "list-ops";

        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "circle-btn";
        copyBtn.title = "Copy";
        copyBtn.innerHTML = `<svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
        copyBtn.addEventListener("click", async (e) => {
          e.stopPropagation();
          try {
            showToast(await invoke("shelf_copy_item", { id: item.id }));
          } catch (err) {
            showToast(err);
          }
        });

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "circle-btn";
        delBtn.title = "Xóa";
        delBtn.innerHTML = `<svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`;
        delBtn.addEventListener("click", async (e) => {
          e.stopPropagation();
          try {
            items = await invoke("shelf_remove_item", { id: item.id });
            render();
          } catch (err) {
            showToast(err);
          }
        });

        ops.appendChild(copyBtn);
        ops.appendChild(delBtn);

        row.appendChild(badge);
        row.appendChild(meta);
        row.appendChild(ops);

        attachDragOutGesture(row, () => [item.id]);
        list.appendChild(row);
      }

      expBodyEl.appendChild(list);
    }
  }

  function render() {
    if (items.length > 0) {
      cancelAutoHide();
    } else if (isExpanded) {
      setExpanded(false);
      return;
    }

    compactViewEl.classList.toggle("hidden", isExpanded);
    expandedViewEl.classList.toggle("visible", isExpanded);

    if (isExpanded) {
      btnGridMode.classList.toggle("active", expandedLayout === "grid");
      btnListMode.classList.toggle("active", expandedLayout === "list");
      renderExpandedBody();
      return;
    }

    const hasItems = items.length > 0;
    emptyTextEl.style.display = hasItems ? "none" : "flex";
    pileStageEl.classList.toggle("visible", hasItems);
    btnExpand.classList.toggle("visible", hasItems);

    if (!hasItems) return;

    const topItem = items[items.length - 1];
    pileBack1El.style.display = items.length >= 2 ? "block" : "none";
    pileBack2El.style.display = items.length >= 3 ? "block" : "none";
    capsuleLabelEl.textContent = summaryText(items);
    renderTopCardVisual(topItem);
  }

  attachDragOutGesture(pileStageEl, () => items.map((it) => it.id));

  [compactTopbarEl, expHeaderEl].forEach((el) => {
    el.addEventListener("mousedown", (e) => {
      if (e.button !== 0 || e.target.closest("button")) return;
      win.startDragging().catch(() => {});
    });
  });

  async function clearAndCloseShelf() {
    try {
      items = await invoke("shelf_clear");
      render();
    } catch {
      invoke("shelf_hide").catch(() => win.hide());
    }
  }

  btnClose.addEventListener("click", clearAndCloseShelf);

  function openNativeMenu(e) {
    const x = Math.round(e.clientX || 170);
    const y = Math.round(e.clientY || 32);
    invoke("shelf_popup_menu", { x, y }).catch(() => {});
  }

  btnMenu.addEventListener("click", (e) => {
    e.stopPropagation();
    openNativeMenu(e);
  });

  btnExpMenu.addEventListener("click", (e) => {
    e.stopPropagation();
    openNativeMenu(e);
  });

  document.addEventListener("contextmenu", (e) => {
    e.preventDefault();
  });

  btnExpand.addEventListener("click", () => setExpanded(true));
  btnBack.addEventListener("click", () => setExpanded(false));

  btnGridMode.addEventListener("click", () => {
    expandedLayout = "grid";
    render();
  });
  btnListMode.addEventListener("click", () => {
    expandedLayout = "list";
    render();
  });
  btnExpClear.addEventListener("click", async () => {
    try {
      items = await invoke("shelf_clear");
      render();
    } catch {}
  });

  async function pasteFromClipboard() {
    try {
      items = await invoke("shelf_add_from_clipboard");
      render();
    } catch (err) {
      showToast(err);
    }
  }

  document.addEventListener("mouseenter", () => {
    isHovered = true;
    cancelAutoHide();
  });

  document.addEventListener("mouseleave", () => {
    isHovered = false;
  });

  window.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v") {
      e.preventDefault();
      pasteFromClipboard();
      return;
    }
    if (e.key === "Escape") {
      if (isExpanded) setExpanded(false);
      else clearAndCloseShelf();
    }
  });

  // HTML5 Drag-In fallback for text, URLs, and web images dropped from browsers.
  document.addEventListener("dragover", (e) => {
    e.preventDefault();
    cancelAutoHide();
    document.body.classList.add("drag-over");
  });

  document.addEventListener("dragleave", (e) => {
    if (e.relatedTarget === null) {
      document.body.classList.remove("drag-over");
    }
  });

  document.addEventListener("drop", async (e) => {
    e.preventDefault();
    document.body.classList.remove("drag-over");
    cancelAutoHide();
    const dt = e.dataTransfer;
    if (!dt) return;

    if (dt.files && dt.files.length > 0) {
      for (const file of dt.files) {
        if (file.type && file.type.startsWith("image/")) {
          const reader = new FileReader();
          reader.onload = async () => {
            if (typeof reader.result === "string") {
              try {
                items = await invoke("shelf_add_image_data_url", {
                  dataUrl: reader.result,
                  filename: file.name || null,
                });
                render();
              } catch {}
            }
          };
          reader.readAsDataURL(file);
        }
      }
      return;
    }

    const uriList = dt.getData("text/uri-list");
    const plain = dt.getData("text/plain");
    const payload = (uriList || plain || "").trim();
    if (payload) {
      try {
        items = await invoke("shelf_add_text_or_url", { rawText: payload });
        render();
      } catch {}
    }
  });

  async function init() {
    await syncSurfaceMode();

    if (listen) {
      await listen("shelf-updated", (ev) => {
        if (Array.isArray(ev.payload)) {
          previewCache.clear();
          items = ev.payload;
          render();
        }
      });
      await listen("shelf-toggle-expand", () => {
        if (items.length > 0) setExpanded(!isExpanded);
      });
      await listen("shelf-toast", (ev) => {
        if (typeof ev.payload === "string") showToast(ev.payload);
      });
      await listen("shelf-loading", (ev) => {
        if (loadingEl) loadingEl.classList.toggle("visible", Boolean(ev.payload));
      });
      await listen("shelf-drag-hover", (ev) => {
        if (ev.payload) cancelAutoHide();
        document.body.classList.toggle("drag-over", Boolean(ev.payload));
      });
      await listen("shelf-drag-out-finished", () => {
        pendingDragOut = null;
      });
      await listen("shelf-wiggle-released", () => {
        scheduleAutoHideIfEmpty(1100);
      });
    }

    try {
      items = await invoke("shelf_list_items");
      render();
    } catch {}
  }

  init();
})();
