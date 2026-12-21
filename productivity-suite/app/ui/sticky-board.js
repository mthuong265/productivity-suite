/**
 * Sticky Notes Board (3-column Vapor Glass grid) + Notion-style Live Block Editor
 * + End-of-Day Reminder Controls.
 */

import { attachInlineTelex } from "./telex.js";

const COLORS = ["amber", "mint", "violet", "rose", "sky", "slate"];

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatRelativeTime(secs) {
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - (secs || 0));
  if (diff < 60) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function renderInlineMarkdown(text) {
  let html = escapeHtml(text);
  // Inline code
  html = html.replace(/`([^`]+)`/g, '<code class="sticky-code">$1</code>');
  // Bold
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  // Italic
  html = html.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, "$1<em>$2</em>");
  // Clickable #hashtags (supporting Unicode/Vietnamese tags)
  html = html.replace(
    /(^|\s)(#[\p{L}\p{N}_-]+)/gu,
    '$1<span class="sticky-tag" data-tag="$2">$2</span>'
  );
  return html;
}

function markdownToBlocks(md) {
  const lines = (md || "").split("\n");
  if (lines.length === 0) return [{ type: "p", text: "", checked: false }];
  return lines.map((raw) => {
    if (raw.startsWith("## ")) return { type: "h2", text: raw.slice(3), checked: false };
    if (raw.startsWith("# ")) return { type: "h1", text: raw.slice(2), checked: false };
    if (/^-\s+\[x\]\s*/i.test(raw)) {
      return { type: "todo", text: raw.replace(/^-\s+\[x\]\s*/i, ""), checked: true };
    }
    if (/^-\s+\[\s?\]\s*/.test(raw)) {
      return { type: "todo", text: raw.replace(/^-\s+\[\s?\]\s*/, ""), checked: false };
    }
    if (/^[-*]\s+/.test(raw)) {
      return { type: "bullet", text: raw.replace(/^[-*]\s+/, ""), checked: false };
    }
    return { type: "p", text: raw, checked: false };
  });
}

function blocksToMarkdown(blocks) {
  return blocks
    .map((b) => {
      if (b.type === "h1") return `# ${b.text}`;
      if (b.type === "h2") return `## ${b.text}`;
      if (b.type === "bullet") return `- ${b.text}`;
      if (b.type === "todo") return `- [${b.checked ? "x" : " "}] ${b.text}`;
      return b.text;
    })
    .join("\n");
}

export function createStickyBoard({ invoke, searchInput, setStatus, setKeepOpen }) {
  const boardBar = document.getElementById("sticky-board-bar");
  const gridEl = document.getElementById("sticky-grid");
  const countEl = document.getElementById("sticky-count");
  const newBtn = document.getElementById("sticky-new-btn");
  const notionBtn = document.getElementById("sticky-notion-btn");
  const notionDot = document.getElementById("sticky-notion-dot");
  const notionPanel = document.getElementById("sticky-notion-panel");
  const notionEnabledToggle = document.getElementById("notion-enabled-toggle");
  const notionStatusMeta = document.getElementById("notion-status-meta");
  const notionKeyInput = document.getElementById("notion-key-input");
  const notionDbInput = document.getElementById("notion-db-input");
  const notionSaveBtn = document.getElementById("notion-save-btn");
  const notionSyncNowBtn = document.getElementById("notion-sync-now-btn");
  const notionCloseBtn = document.getElementById("notion-close-btn");
  const reminderToggle = document.getElementById("sticky-reminder-toggle");
  const reminderTime = document.getElementById("sticky-reminder-time");

  const editorEl = document.getElementById("sticky-editor");
  const colorDotsEl = document.getElementById("sticky-color-dots");
  const blocksEl = document.getElementById("sticky-blocks");
  const edRemindInput = document.getElementById("sticky-ed-remind");
  const edRemindClearBtn = document.getElementById("sticky-ed-remind-clear");
  const edImeBtn = document.getElementById("sticky-ed-ime-btn");
  const edPinBtn = document.getElementById("sticky-ed-pin-btn");
  const edDelBtn = document.getElementById("sticky-ed-del-btn");
  const edDoneBtn = document.getElementById("sticky-ed-done-btn");

  let notes = [];
  let editingNote = null; // { id, color, pinned, blocks }
  let saveTimer = null;
  let editorImeMode =
    localStorage.getItem("ps_editor_ime_mode") ||
    (localStorage.getItem("ps_telex_enabled") === "false" ? "en" : "telex");
  let notionCfg = null;
  let syncingNotion = false;

  function renderNotionState(cfg) {
    notionCfg = cfg;
    const hasCreds = Boolean(cfg?.has_api_key && cfg?.database_id);
    const connected = Boolean(cfg?.enabled && hasCreds);
    notionEnabledToggle.checked = hasCreds ? Boolean(cfg.enabled) : true;
    notionDbInput.value = cfg?.database_id || "";
    notionKeyInput.value = "";
    notionKeyInput.placeholder = cfg?.has_api_key
      ? `Saved (${cfg.api_key_preview}) — leave blank to keep`
      : "Notion API Key (ntn_...)";
    if (notionDot) notionDot.classList.toggle("on", connected);
    if (connected) {
      const syncedStr = cfg.last_sync_at ? ` · ${formatRelativeTime(cfg.last_sync_at)}` : "";
      notionStatusMeta.textContent = `${cfg.database_title || "Notion DB"}${syncedStr}`;
      notionBtn.title = `Notion Auto-sync ON (${cfg.database_title || "DB"}${syncedStr})`;
    } else if (hasCreds) {
      notionStatusMeta.textContent = "Paused";
      notionBtn.title = "Notion Auto-sync paused — click to configure";
    } else {
      notionStatusMeta.textContent = "Not connected";
      notionBtn.title = "Connect Notion 2-way Sync";
    }
  }

  async function loadNotionConfig() {
    try {
      const cfg = await invoke("get_notion_config");
      renderNotionState(cfg);
      return cfg;
    } catch {
      return null;
    }
  }

  async function runNotionSync(silent = false) {
    if (syncingNotion) return;
    syncingNotion = true;
    notionSyncNowBtn.disabled = true;
    notionSyncNowBtn.textContent = "Syncing...";
    if (!silent) setStatus("loading", "Syncing with Notion...");
    try {
      const res = await invoke("sync_notion_notes");
      await loadNotionConfig();
      await refreshBoard(searchInput.value.trim());
      const msg = `Synced (${res.database_title}): ↑${res.pushed} ↓${res.pulled}${res.removed ? ` ✕${res.removed}` : ""}`;
      if (!silent || res.pulled > 0 || res.removed > 0) {
        setStatus("done", msg);
      }
    } catch (err) {
      if (!silent) setStatus("error", String(err));
      notionStatusMeta.textContent = String(err);
    } finally {
      syncingNotion = false;
      notionSyncNowBtn.disabled = false;
      notionSyncNowBtn.textContent = "Sync Now";
    }
  }

  notionBtn.addEventListener("click", () => {
    const willOpen = notionPanel.classList.contains("hidden");
    notionPanel.classList.toggle("hidden", !willOpen);
    setKeepOpen(willOpen);
    if (willOpen) {
      loadNotionConfig().then(() => {
        if (!notionCfg?.has_api_key) notionKeyInput.focus();
        else notionDbInput.focus();
      });
    }
  });

  notionCloseBtn.addEventListener("click", () => {
    notionPanel.classList.add("hidden");
    setKeepOpen(false);
    searchInput.focus();
  });

  notionSaveBtn.addEventListener("click", async () => {
    notionSaveBtn.disabled = true;
    notionSaveBtn.textContent = "Testing...";
    setStatus("loading", "Testing Notion connection...");
    try {
      const wantEnabled = notionEnabledToggle.checked;
      const saved = await invoke("save_and_test_notion_config", {
        enabled: wantEnabled,
        apiKey: notionKeyInput.value.trim() || null,
        databaseInput: notionDbInput.value.trim(),
      });
      renderNotionState(saved);
      if (saved.enabled && saved.has_api_key && saved.database_id) {
        setStatus("done", `Auto-sync ON: ${saved.database_title}`);
        await runNotionSync(false);
      } else {
        setStatus("done", "Notion settings saved (Auto-sync OFF).");
      }
    } catch (err) {
      notionStatusMeta.textContent = String(err);
      setStatus("error", String(err));
    } finally {
      notionSaveBtn.disabled = false;
      notionSaveBtn.textContent = "Save";
    }
  });

  // Allow toggling Auto-sync immediately when credentials are already saved
  notionEnabledToggle.addEventListener("change", async () => {
    if (!notionCfg?.has_api_key || !notionCfg?.database_id) return;
    try {
      const saved = await invoke("save_and_test_notion_config", {
        enabled: notionEnabledToggle.checked,
        apiKey: null,
        databaseInput: notionCfg.database_id,
      });
      renderNotionState(saved);
      setStatus("done", saved.enabled ? `Auto-sync ON: ${saved.database_title}` : "Notion Auto-sync paused.");
      if (saved.enabled) runNotionSync(true);
    } catch (err) {
      setStatus("error", String(err));
    }
  });

  notionSyncNowBtn.addEventListener("click", () => runNotionSync(false));

  function updateEdImeBtn() {
    edImeBtn.textContent =
      editorImeMode === "telex" ? "TLX" : editorImeMode === "vni" ? "VNI" : "EN";
    edImeBtn.classList.toggle("accent", editorImeMode !== "en");
  }
  updateEdImeBtn();

  edImeBtn.addEventListener("click", () => {
    editorImeMode =
      editorImeMode === "en" ? "telex" : editorImeMode === "telex" ? "vni" : "en";
    localStorage.setItem("ps_editor_ime_mode", editorImeMode);
    updateEdImeBtn();
  });

  async function loadReminder() {
    try {
      const cfg = await invoke("get_reminder_config");
      reminderToggle.checked = Boolean(cfg.enabled);
      const hh = String(cfg.hour ?? 17).padStart(2, "0");
      const mm = String(cfg.minute ?? 30).padStart(2, "0");
      reminderTime.value = `${hh}:${mm}`;
    } catch {
      // keep defaults
    }
  }

  async function saveReminderFromUI() {
    const [hhStr, mmStr] = (reminderTime.value || "17:30").split(":");
    const parsedH = Number.parseInt(hhStr, 10);
    const parsedM = Number.parseInt(mmStr, 10);
    const hour = Math.max(0, Math.min(23, Number.isNaN(parsedH) ? 17 : parsedH));
    const minute = Math.max(0, Math.min(59, Number.isNaN(parsedM) ? 30 : parsedM));
    try {
      await invoke("save_reminder_config", {
        enabled: reminderToggle.checked,
        hour,
        minute,
      });
      setStatus(
        "done",
        reminderToggle.checked
          ? `Daily reminder set for ${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`
          : "Daily reminder disabled"
      );
    } catch (err) {
      setStatus("error", String(err));
    }
  }

  reminderToggle.addEventListener("change", saveReminderFromUI);
  reminderTime.addEventListener("change", saveReminderFromUI);

  const reminderBell = document.querySelector(".sticky-reminder-ctrl lucide-icon");
  if (reminderBell) {
    reminderBell.style.cursor = "pointer";
    reminderBell.title = "Click to test critical system notification";
    reminderBell.addEventListener("click", async () => {
      try {
        const msg = await invoke("test_reminder_notification");
        setStatus("done", msg);
      } catch (err) {
        setStatus("error", String(err));
      }
    });
  }

  async function refreshBoard(query = "") {
    try {
      notes = await invoke("list_sticky_notes", { query });
    } catch {
      notes = [];
    }
    countEl.textContent = `${notes.length} note${notes.length === 1 ? "" : "s"}`;
    renderGrid();
  }

  function renderCardBody(note) {
    const container = document.createElement("div");
    container.className = "sticky-card-body";
    const blocks = markdownToBlocks(note.content);

    blocks.forEach((b, lineIdx) => {
      if (b.type === "todo") {
        const row = document.createElement("div");
        row.className = "sticky-md-todo" + (b.checked ? " done" : "");
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = b.checked;
        cb.addEventListener("click", (e) => e.stopPropagation());
        cb.addEventListener("change", async () => {
          blocks[lineIdx].checked = cb.checked;
          const updated = blocksToMarkdown(blocks);
          await invoke("upsert_sticky_note", {
            id: note.id,
            content: updated,
            color: note.color,
            pinned: note.pinned,
          });
          refreshBoard(searchInput.value.trim());
        });
        const span = document.createElement("span");
        span.innerHTML = renderInlineMarkdown(b.text);
        row.appendChild(cb);
        row.appendChild(span);
        container.appendChild(row);
      } else if (b.type === "h1") {
        const el = document.createElement("div");
        el.className = "sticky-md-h1";
        el.innerHTML = renderInlineMarkdown(b.text);
        container.appendChild(el);
      } else if (b.type === "h2") {
        const el = document.createElement("div");
        el.className = "sticky-md-h2";
        el.innerHTML = renderInlineMarkdown(b.text);
        container.appendChild(el);
      } else if (b.type === "bullet") {
        const el = document.createElement("div");
        el.className = "sticky-md-bullet";
        el.innerHTML = `<span>${renderInlineMarkdown(b.text)}</span>`;
        container.appendChild(el);
      } else if (b.text.trim().length > 0) {
        const el = document.createElement("div");
        el.innerHTML = renderInlineMarkdown(b.text);
        container.appendChild(el);
      }
    });

    // Click any #hashtag chip to filter board by that hashtag
    container.querySelectorAll(".sticky-tag").forEach((tagEl) => {
      tagEl.addEventListener("click", (e) => {
        e.stopPropagation();
        const tag = tagEl.dataset.tag || "";
        searchInput.value = tag;
        refreshBoard(tag);
      });
    });

    container.addEventListener("click", () => openEditor(note));
    return container;
  }

  function renderGrid() {
    gridEl.innerHTML = "";
    if (notes.length === 0) {
      gridEl.innerHTML = `<div class="sticky-empty">No sticky notes yet. Click <strong>+ New Note</strong> or press <code>Ctrl+N</code> to create one.</div>`;
      return;
    }

    for (const note of notes) {
      const card = document.createElement("article");
      card.className = "sticky-card";
      card.dataset.color = note.color || "amber";

      const head = document.createElement("div");
      head.className = "sticky-card-head";
      head.innerHTML = `
        <button class="sticky-icon-btn ${note.pinned ? "pinned" : ""}" data-act="pin" title="Pin note" type="button">
          <lucide-icon name="pin" size="12"></lucide-icon>
        </button>
        <button class="sticky-icon-btn" data-act="edit" title="Edit note" type="button">
          <lucide-icon name="pencil" size="12"></lucide-icon>
        </button>
        <button class="sticky-icon-btn del" data-act="del" title="Delete note" type="button">
          <lucide-icon name="trash-2" size="12"></lucide-icon>
        </button>
      `;

      head.querySelector('[data-act="pin"]').addEventListener("click", async (e) => {
        e.stopPropagation();
        await invoke("toggle_pin_sticky_note", { id: note.id });
        refreshBoard(searchInput.value.trim());
      });
      head.querySelector('[data-act="edit"]').addEventListener("click", (e) => {
        e.stopPropagation();
        openEditor(note);
      });
      head.querySelector('[data-act="del"]').addEventListener("click", async (e) => {
        e.stopPropagation();
        await invoke("delete_sticky_note", { id: note.id });
        setStatus("done", "Deleted sticky note.");
        refreshBoard(searchInput.value.trim());
      });

      const body = renderCardBody(note);

      const foot = document.createElement("div");
      foot.className = "sticky-card-foot";
      let remHtml = "";
      if (note.remind_at) {
        const d = new Date(note.remind_at * 1000);
        const hhmm = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        remHtml = `<span class="sticky-remind-pill ${note.reminder_fired ? "fired" : ""}">${note.reminder_fired ? "✓" : "Bell"} ${hhmm}</span>`;
      }
      foot.innerHTML = `<span>${formatRelativeTime(note.updated_at)}</span><span>${remHtml}${note.pinned ? (remHtml ? " · Pinned" : "Pinned") : ""}</span>`;

      card.appendChild(head);
      card.appendChild(body);
      card.appendChild(foot);
      gridEl.appendChild(card);
    }
  }

  function scheduleEditorSave() {
    if (!editingNote) return;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => persistCurrentEdit(), 250);
  }

  function toDateTimeLocalValue(unixSecs) {
    if (!unixSecs) return "";
    const d = new Date(unixSecs * 1000);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  let saveChain = Promise.resolve();

  function persistCurrentEdit() {
    const noteRef = editingNote;
    if (!noteRef) return saveChain;
    const content = blocksToMarkdown(noteRef.blocks);
    if (!noteRef.id && !content.trim()) return saveChain;
    const run = saveChain.then(async () => {
      try {
        const payload = {
          id: noteRef.id,
          content,
          color: noteRef.color,
          pinned: noteRef.pinned,
        };
        if (noteRef.remindDirty) {
          if (noteRef.remindAt) {
            payload.remindAt = noteRef.remindAt;
          } else {
            payload.clearReminder = true;
          }
        }
        const saved = await invoke("upsert_sticky_note", payload);
        noteRef.id = saved.id;
        noteRef.remindDirty = false;
      } catch {
        // ignore transient save error
      }
    });
    saveChain = run;
    return run;
  }

  function renderColorDots() {
    colorDotsEl.innerHTML = "";
    for (const c of COLORS) {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "sticky-color-dot" + (editingNote?.color === c ? " active" : "");
      dot.dataset.color = c;
      dot.title = c;
      dot.addEventListener("click", () => {
        if (!editingNote) return;
        editingNote.color = c;
        editorEl.dataset.color = c;
        renderColorDots();
        scheduleEditorSave();
      });
      colorDotsEl.appendChild(dot);
    }
  }

  function renderBlocks(focusIdx = null, caretAtEnd = true) {
    if (!editingNote) return;
    blocksEl.innerHTML = "";

    editingNote.blocks.forEach((b, idx) => {
      const row = document.createElement("div");
      row.className = "sticky-block-row" + (b.type === "todo" && b.checked ? " done" : "");
      row.dataset.type = b.type;

      if (b.type === "bullet") {
        const bul = document.createElement("span");
        bul.className = "sticky-block-bullet";
        bul.textContent = "•";
        row.appendChild(bul);
      } else if (b.type === "todo") {
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "sticky-block-check";
        cb.checked = b.checked;
        cb.addEventListener("change", () => {
          b.checked = cb.checked;
          row.classList.toggle("done", b.checked);
          scheduleEditorSave();
        });
        row.appendChild(cb);
      }

      const inp = document.createElement("input");
      inp.type = "text";
      inp.className = "sticky-block-input";
      inp.value = b.text;
      inp.spellcheck = false;
      inp.placeholder =
        idx === 0 && editingNote.blocks.length === 1
          ? "Type # for heading, - for bullet, [] for todo, #tag..."
          : "";

      // Attach zero-latency inline Vietnamese Telex / VNI
      attachInlineTelex(inp, () => editorImeMode);

      inp.addEventListener("input", () => {
        const val = inp.value;
        // Notion-style live markdown prefix conversion
        if (b.type === "p") {
          if (val.startsWith("## ")) {
            b.type = "h2";
            b.text = val.slice(3);
            renderBlocks(idx, false);
            scheduleEditorSave();
            return;
          }
          if (val.startsWith("# ")) {
            b.type = "h1";
            b.text = val.slice(2);
            renderBlocks(idx, false);
            scheduleEditorSave();
            return;
          }
          if (val.startsWith("- [ ] ") || val.startsWith("[] ")) {
            b.type = "todo";
            b.checked = false;
            b.text = val.replace(/^(-\s*\[\s?\]|\[\])\s+/, "");
            renderBlocks(idx, false);
            scheduleEditorSave();
            return;
          }
          if (val.startsWith("- ") || val.startsWith("* ")) {
            b.type = "bullet";
            b.text = val.slice(2);
            renderBlocks(idx, false);
            scheduleEditorSave();
            return;
          }
        }
        b.text = val;
        scheduleEditorSave();
      });

      inp.addEventListener("keydown", async (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          await closeEditor();
          invoke("hide_main_window").catch(() => {});
          return;
        }
        if (e.key === "Enter" && e.shiftKey) {
          e.preventDefault();
          // If pressing Shift+Enter on an empty bullet/todo, exit list mode to plain paragraph
          if ((b.type === "bullet" || b.type === "todo") && b.text.trim() === "") {
            b.type = "p";
            b.checked = false;
            renderBlocks(idx, true);
            scheduleEditorSave();
            return;
          }
          const pos = inp.selectionStart ?? b.text.length;
          const headText = b.text.slice(0, pos);
          const tailText = b.text.slice(pos);
          b.text = headText;
          const nextType = b.type === "bullet" || b.type === "todo" ? b.type : "p";
          editingNote.blocks.splice(idx + 1, 0, {
            type: nextType,
            text: tailText,
            checked: false,
          });
          renderBlocks(idx + 1, false);
          scheduleEditorSave();
        } else if (e.key === "Backspace" && inp.selectionStart === 0 && inp.selectionEnd === 0) {
          if (b.type !== "p") {
            e.preventDefault();
            b.type = "p";
            b.checked = false;
            renderBlocks(idx, false);
            scheduleEditorSave();
          } else if (idx > 0) {
            e.preventDefault();
            const prevLen = editingNote.blocks[idx - 1].text.length;
            editingNote.blocks[idx - 1].text += b.text;
            editingNote.blocks.splice(idx, 1);
            renderBlocks(idx - 1, false);
            const prevInput = blocksEl.querySelectorAll(".sticky-block-input")[idx - 1];
            prevInput?.setSelectionRange(prevLen, prevLen);
            scheduleEditorSave();
          }
        } else if (e.key === "ArrowUp" && idx > 0) {
          e.preventDefault();
          blocksEl.querySelectorAll(".sticky-block-input")[idx - 1]?.focus();
        } else if (e.key === "ArrowDown" && idx < editingNote.blocks.length - 1) {
          e.preventDefault();
          blocksEl.querySelectorAll(".sticky-block-input")[idx + 1]?.focus();
        }
      });

      row.appendChild(inp);
      blocksEl.appendChild(row);
    });

    if (focusIdx !== null) {
      const inputs = blocksEl.querySelectorAll(".sticky-block-input");
      const target = inputs[Math.max(0, Math.min(focusIdx, inputs.length - 1))];
      if (target) {
        target.focus();
        const pos = caretAtEnd ? target.value.length : 0;
        target.setSelectionRange(pos, pos);
      }
    }
  }

  function openEditor(note = null) {
    const color = note?.color || COLORS[notes.length % COLORS.length];
    editingNote = {
      id: note?.id || null,
      color,
      pinned: Boolean(note?.pinned),
      remindAt: note?.remind_at || null,
      remindDirty: false,
      blocks: note ? markdownToBlocks(note.content) : [{ type: "p", text: "", checked: false }],
    };
    editorEl.dataset.color = color;
    edPinBtn.textContent = editingNote.pinned ? "Unpin" : "Pin";
    edDelBtn.classList.toggle("hidden", !editingNote.id);
    if (edRemindInput) {
      edRemindInput.value = toDateTimeLocalValue(editingNote.remindAt);
      edRemindClearBtn.classList.toggle("hidden", !editingNote.remindAt);
    }
    boardBar.classList.add("hidden");
    gridEl.classList.add("hidden");
    editorEl.classList.remove("hidden");
    setKeepOpen(true);
    renderColorDots();
    renderBlocks(0, true);
  }

  if (edRemindInput) {
    edRemindInput.addEventListener("change", () => {
      if (!editingNote) return;
      const ms = edRemindInput.value ? new Date(edRemindInput.value).getTime() : NaN;
      editingNote.remindAt = Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
      editingNote.remindDirty = true;
      edRemindClearBtn.classList.toggle("hidden", !editingNote.remindAt);
      scheduleEditorSave();
    });
  }

  if (edRemindClearBtn) {
    edRemindClearBtn.addEventListener("click", () => {
      if (!editingNote) return;
      editingNote.remindAt = null;
      editingNote.remindDirty = true;
      edRemindInput.value = "";
      edRemindClearBtn.classList.add("hidden");
      scheduleEditorSave();
    });
  }

  async function closeEditor() {
    if (!editingNote) return false;
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    await persistCurrentEdit();
    editingNote = null;
    editorEl.classList.add("hidden");
    boardBar.classList.remove("hidden");
    gridEl.classList.remove("hidden");
    setKeepOpen(false);
    await refreshBoard(searchInput.value.trim());
    searchInput.focus();
    return true;
  }

  newBtn.addEventListener("click", () => openEditor(null));

  edPinBtn.addEventListener("click", () => {
    if (!editingNote) return;
    editingNote.pinned = !editingNote.pinned;
    edPinBtn.textContent = editingNote.pinned ? "Unpin" : "Pin";
    scheduleEditorSave();
  });

  edDelBtn.addEventListener("click", async () => {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    await saveChain;
    if (!editingNote?.id) {
      editingNote = null;
      editorEl.classList.add("hidden");
      boardBar.classList.remove("hidden");
      gridEl.classList.remove("hidden");
      setKeepOpen(false);
      return;
    }
    await invoke("delete_sticky_note", { id: editingNote.id });
    editingNote = null;
    editorEl.classList.add("hidden");
    boardBar.classList.remove("hidden");
    gridEl.classList.remove("hidden");
    setKeepOpen(false);
    setStatus("done", "Deleted sticky note.");
    await refreshBoard(searchInput.value.trim());
    searchInput.focus();
  });

  edDoneBtn.addEventListener("click", () => closeEditor());

  return {
    async open(initialQuery = "") {
      if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
      }
      editingNote = null;
      editorEl.classList.add("hidden");
      notionPanel.classList.add("hidden");
      boardBar.classList.remove("hidden");
      gridEl.classList.remove("hidden");
      setKeepOpen(false);
      await loadReminder();
      const cfg = await loadNotionConfig();
      await refreshBoard(initialQuery);
      // Silent background pull if Notion sync is enabled and > 3s since last sync
      const nowSecs = Math.floor(Date.now() / 1000);
      if (cfg?.enabled && cfg?.has_api_key && cfg?.database_id && nowSecs - (cfg.last_sync_at || 0) > 3) {
        runNotionSync(true);
      }
    },
    filter(query) {
      if (!editingNote) refreshBoard(query);
    },
    createNew() {
      openEditor(null);
    },
    isEditing() {
      return Boolean(editingNote);
    },
    async closeEditor() {
      return closeEditor();
    },
  };
}
