/**
 * Modular controller for Settings UI (Ctrl+,), AI BYOK (/ai), and User Extensions Runner.
 */

import { attachInlineTelex } from "./telex.js";

const AI_DOT_COORDS = [
  [2, 0], [3, 0],
  [1, 1], [2, 1], [3, 1], [4, 1],
  [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2],
  [0, 3], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3],
  [1, 4], [2, 4], [3, 4], [4, 4],
  [2, 5], [3, 5],
];

export function createAiDotMatrix(container) {
  if (!container) return { setState: () => {}, start: () => {}, stop: () => {} };
  const colors = ["#8b5cf6", "#d946ef", "#f97316", "#06b6d4"];
  const errorColors = ["#ef4444", "#dc2626", "#f97316"];
  const dots = [];
  let state = "idle";
  let time = 0;
  let rafId = 0;
  let running = false;
  let revertTimer = null;

  container.textContent = "";
  for (let y = 0; y < 6; y++) {
    for (let x = 0; x < 6; x++) {
      const el = document.createElement("div");
      el.className = "ai-pixel-dot";
      container.appendChild(el);
      const isActive = AI_DOT_COORDS.some(([cx, cy]) => cx === x && cy === y);
      if (isActive) {
        dots.push({ el, x, y, opacity: 0.32, color: "#9ca3af" });
      } else {
        el.style.visibility = "hidden";
      }
    }
  }

  function tick() {
    if (!running || document.hidden) {
      rafId = 0;
      return;
    }
    time += 0.08;
    for (const dot of dots) {
      const r = Math.random();
      if (state === "idle") {
        const dist = Math.abs(dot.x - 2.5) + Math.abs(dot.y - 2.5);
        const target = 0.36 + Math.sin(time * 0.4 - dist * 0.6) * 0.22;
        dot.color = "#9ca3af";
        dot.opacity += (target - dot.opacity) * 0.1;
      } else if (state === "thinking") {
        if (r > 0.88) {
          dot.opacity = 0.92;
          dot.color = colors[Math.floor(Math.random() * colors.length)];
        }
        dot.opacity *= 0.86;
      } else if (state === "responding") {
        const angle = Math.atan2(dot.y - 2.5, dot.x - 2.5);
        const wave = Math.sin(angle * 2.0 - time * 2.0);
        const target = Math.max(0.1, (wave + 1) / 2);
        dot.color = colors[Math.floor((angle + Math.PI) / (Math.PI / 2)) % colors.length];
        dot.opacity += (target - dot.opacity) * 0.25;
      } else if (state === "error") {
        if (r > 0.8) {
          dot.opacity = 0.5 + Math.random() * 0.5;
          dot.color = errorColors[Math.floor(Math.random() * errorColors.length)];
        }
        dot.opacity *= 0.85;
      }
      dot.el.style.backgroundColor = dot.color;
      dot.el.style.opacity = dot.opacity.toFixed(3);
      dot.el.style.boxShadow =
        dot.opacity > 0.15 && state !== "idle"
          ? `0 0 ${(dot.opacity * 5).toFixed(1)}px ${dot.color}`
          : "none";
    }
    rafId = requestAnimationFrame(tick);
  }

  function start() {
    if (running) return;
    running = true;
    if (!rafId) rafId = requestAnimationFrame(tick);
  }

  function stop() {
    running = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function setState(next, revertAfterMs = 0) {
    if (revertTimer) {
      clearTimeout(revertTimer);
      revertTimer = null;
    }
    state = next;
    if (revertAfterMs > 0) {
      revertTimer = setTimeout(() => {
        revertTimer = null;
        if (state === next) state = "idle";
      }, revertAfterMs);
    }
  }

  return { setState, start, stop };
}

const AI_PRESETS = {
  gemini: {
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-2.5-flash",
  },
  openai: {
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
  },
  openrouter: {
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openai/gpt-4o-mini",
  },
  ollama: {
    baseUrl: "http://127.0.0.1:11434/v1",
    model: "llama3.2",
  },
};

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatInlineMd(text) {
  return escapeHtml(text)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a class="ai-inline-link" href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, "$1<em>$2</em>");
}

function renderAiMarkdown(md) {
  const src = String(md || "").replace(/\r\n/g, "\n");
  // Split fenced code blocks first so markdown inside code is preserved literally
  const parts = src.split(/```(?:[a-zA-Z0-9_-]+)?\n([\s\S]*?)```/g);
  let html = "";

  for (let p = 0; p < parts.length; p++) {
    if (p % 2 === 1) {
      html += `<pre><code>${escapeHtml(parts[p].trimEnd())}</code></pre>`;
      continue;
    }
    const lines = parts[p].split("\n");
    let inUl = false;
    let inOl = false;
    const closeLists = () => {
      if (inUl) {
        html += "</ul>";
        inUl = false;
      }
      if (inOl) {
        html += "</ol>";
        inOl = false;
      }
    };

    for (const raw of lines) {
      const line = raw.trim();
      if (!line) {
        closeLists();
        continue;
      }
      const olMatch = line.match(/^\d+\.\s+(.*)$/);
      const ulMatch = line.match(/^[-*•]\s+(.*)$/);
      if (olMatch) {
        if (inUl) {
          html += "</ul>";
          inUl = false;
        }
        if (!inOl) {
          html += "<ol>";
          inOl = true;
        }
        html += `<li>${formatInlineMd(olMatch[1])}</li>`;
      } else if (ulMatch) {
        if (inOl) {
          html += "</ol>";
          inOl = false;
        }
        if (!inUl) {
          html += "<ul>";
          inUl = true;
        }
        html += `<li>${formatInlineMd(ulMatch[1])}</li>`;
      } else {
        closeLists();
        const heading = line.replace(/^#{1,3}\s+/, "");
        if (heading !== line) {
          html += `<p><strong>${formatInlineMd(heading)}</strong></p>`;
        } else {
          html += `<p>${formatInlineMd(line)}</p>`;
        }
      }
    }
    closeLists();
  }
  return html;
}

export function createSettingsAiExt({
  invoke,
  setStatus,
  setKeepOpen,
  getImeMode,
  onConfigApplied,
  onExtensionsReloaded,
  onNavigateView,
}) {
  // Settings DOM
  const waveToggle = document.getElementById("cfg-wave-toggle");
  const wiggleToggle = document.getElementById("cfg-wiggle-toggle");
  const imeSelect = document.getElementById("cfg-ime-select");
  const providerSelect = document.getElementById("cfg-ai-provider");
  const baseUrlInput = document.getElementById("cfg-ai-baseurl");
  const apiKeyInput = document.getElementById("cfg-ai-key");
  const modelInput = document.getElementById("cfg-ai-model");
  const sysPromptInput = document.getElementById("cfg-ai-sysprompt");
  const saveCfgBtn = document.getElementById("cfg-save-btn");
  const saveGeneralBtn = document.getElementById("cfg-save-general-btn");
  const testAiBtn = document.getElementById("cfg-test-ai-btn");
  const extDirEl = document.getElementById("cfg-ext-dir");
  const extListEl = document.getElementById("cfg-ext-list");
  const extOpenBtn = document.getElementById("cfg-ext-open-btn");
  const extReloadBtn = document.getElementById("cfg-ext-reload-btn");
  const refreshStoreBtn = document.getElementById("cfg-refresh-store-btn");
  const storeUpdatePill = document.getElementById("cfg-store-update-pill");
  const updateRepoLinkBtn = document.getElementById("cfg-update-repo-link");
  const updateStatusEl = document.getElementById("cfg-update-status");
  const checkUpdateBtn = document.getElementById("cfg-check-update-btn");
  const skipAppBtn = document.getElementById("cfg-skip-app-btn");
  const installAppBtn = document.getElementById("cfg-install-app-btn");
  const updateProgressWrap = document.getElementById("cfg-update-progress-wrap");
  const updateProgressFill = document.getElementById("cfg-update-progress-fill");
  const updateProgressText = document.getElementById("cfg-update-progress-text");
  const extUpdatesListEl = document.getElementById("cfg-ext-updates-list");
  const tabExtBadgeEl = document.getElementById("cfg-tab-ext-badge");
  const tabUpdDotEl = document.getElementById("cfg-tab-upd-dot");
  const footerUpdateGroup = document.getElementById("footer-update-group");
  const footerUpdatePill = document.getElementById("footer-update-pill");
  const footerUpdateDismiss = document.getElementById("footer-update-dismiss");
  const cfgTabBtns = Array.from(document.querySelectorAll("[data-cfg-tab]"));
  const cfgPanels = Array.from(document.querySelectorAll("[data-cfg-panel]"));

  function setSettingsTab(tabName) {
    for (const btn of cfgTabBtns) {
      btn.classList.toggle("active", btn.dataset.cfgTab === tabName);
    }
    for (const panel of cfgPanels) {
      panel.classList.toggle("hidden", panel.dataset.cfgPanel !== tabName);
    }
  }

  for (const btn of cfgTabBtns) {
    btn.addEventListener("click", () => {
      setSettingsTab(btn.dataset.cfgTab || "general");
    });
  }

  // AI View DOM (Multi-Turn Chat Session + Capped 15-Session History)
  const MAX_SESSIONS = 15;
  const MAX_MSGS_PER_SESSION = 24;
  const SESSIONS_KEY = "ps_ai_sessions_v1";

  const aiPromptEl = document.getElementById("ai-prompt-title");
  const aiMetaEl = document.getElementById("ai-meta");
  const aiContextPill = document.getElementById("ai-context-pill");
  const aiSessionsBtn = document.getElementById("ai-sessions-btn");
  const aiSessionsListEl = document.getElementById("ai-sessions-list");
  const aiThreadEl = document.getElementById("ai-chat-thread");
  const aiEmptyHintEl = document.getElementById("ai-empty-hint");
  const aiQuoteCard = document.getElementById("ai-quote-card");
  const aiQuoteTextEl = document.getElementById("ai-quote-text");
  const aiQuoteClearBtn = document.getElementById("ai-quote-clear-btn");
  const aiComposerBar = document.getElementById("ai-composer-bar");
  const aiChatInput = document.getElementById("ai-chat-input");
  const aiSendBtn = document.getElementById("ai-send-btn");
  const aiCopyBtn = document.getElementById("ai-copy-btn");

  let activeMatrix = null;
  function stopActiveMatrix() {
    if (activeMatrix) {
      activeMatrix.stop();
      activeMatrix = null;
    }
  }

  function mountInlineMatrix(parentEl, initialState, stopAfterMs = 0) {
    stopActiveMatrix();
    const wrap = document.createElement("div");
    wrap.className = "ai-circle-indicator";
    const grid = document.createElement("div");
    grid.className = "ai-dot-matrix";
    wrap.appendChild(grid);
    parentEl.appendChild(wrap);

    const matrix = createAiDotMatrix(grid);
    matrix.setState(initialState);
    matrix.start();
    activeMatrix = matrix;

    if (stopAfterMs > 0) {
      setTimeout(() => {
        if (activeMatrix === matrix) {
          matrix.stop();
          activeMatrix = null;
          wrap.remove();
        }
      }, stopAfterMs);
    }
  }

  // Extension View DOM
  const extTitleEl = document.getElementById("ext-view-title");
  const extMetaEl = document.getElementById("ext-view-meta");
  const extPinBtn = document.getElementById("ext-view-pin-btn");
  const extFloatBtn = document.getElementById("ext-view-float-btn");
  const extCopyBtn = document.getElementById("ext-view-copy-btn");
  const extDetailEl = document.getElementById("ext-detail-output");
  const extResultListEl = document.getElementById("ext-result-list");
  const extTableWrapEl = document.getElementById("ext-table-wrap");
  const extTableActionsEl = document.getElementById("ext-table-actions");
  const extWebviewFrameEl = document.getElementById("ext-webview-frame");

  let activeExtId = null;
  let activeWebviewExtId = null;
  let activeWebviewToken = null;

  function syncExtPinButton() {
    if (!extPinBtn) return;
    if (!activeExtId) {
      extPinBtn.classList.add("hidden");
      return;
    }
    const pinned = Boolean(window.__psPinnedExt?.isPinned(activeExtId));
    extPinBtn.classList.remove("hidden");
    extPinBtn.classList.toggle("accent", pinned);
    extPinBtn.textContent = pinned ? "Pinned" : "Pin";
    extPinBtn.title = pinned ? "Unpin from Home" : "Pin to Home";
  }

  function buildWebviewSrcdoc(rawHtml, token) {
    const closeScript = "</" + "script>";
    const chevronSvg = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23a1a1aa' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")";
    const bridge = `<style id="ps-theme-vars">:root{color-scheme:dark;--ps-bg:transparent;--ps-surface:rgba(255,255,255,0.045);--ps-surface-2:rgba(255,255,255,0.08);--ps-border:rgba(255,255,255,0.11);--ps-text:#f4f4f5;--ps-muted:#a1a1aa;--ps-dim:#71717a;--ps-ok:#34d399;--ps-error:#f87171;}*{box-sizing:border-box;}html,body{margin:0;padding:0;background:transparent;color:var(--ps-text);font-family:Inter,-apple-system,BlinkMacSystemFont,sans-serif;font-size:13px;}select{appearance:none!important;-webkit-appearance:none!important;background-color:rgba(22,24,30,0.88)!important;background-image:${chevronSvg}!important;background-repeat:no-repeat!important;background-position:right 7px center!important;background-size:12px 12px!important;padding-right:24px!important;color:var(--ps-text)!important;border:1px solid var(--ps-border);border-radius:6px;cursor:pointer;}select:hover{border-color:rgba(255,255,255,0.24);background-color:rgba(32,34,42,0.95)!important;}select:focus{outline:none;border-color:rgba(244,244,245,0.45);}select option{background-color:#18191e;color:#f4f4f5;}input[type="number"]::-webkit-inner-spin-button,input[type="number"]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0;}input[type="number"]{-moz-appearance:textfield;appearance:textfield;}::-webkit-scrollbar{width:5px;height:5px;}::-webkit-scrollbar-thumb{background:rgba(255,255,255,0.16);border-radius:99px;}</style><script>(function(){const TOKEN=${JSON.stringify(token)};let seq=0;const pending=new Map();const eventListeners=new Map();window.addEventListener("message",function(e){const d=e.data;if(!d)return;if(d.__ps_event===TOKEN){const set=eventListeners.get(d.event);if(set){set.forEach(function(fn){try{fn(d.payload);}catch(_){}});}return;}if(d.__ps_reply!==TOKEN)return;const p=pending.get(d.id);if(!p)return;pending.delete(d.id);if(d.ok)p.resolve(d.result);else p.reject(new Error(d.error||"Bridge error"));});function call(method,args){return new Promise(function(resolve,reject){const id=++seq;pending.set(id,{resolve,reject});window.parent.postMessage({__ps_bridge:TOKEN,id,method,args},"*");});}function onEvent(ev,fn){if(typeof fn!=="function")return function(){};if(!eventListeners.has(ev))eventListeners.set(ev,new Set());eventListeners.get(ev).add(fn);return function(){const s=eventListeners.get(ev);if(s)s.delete(fn);};}window.ps={run:function(query){return call("run",{query:query==null?"":String(query)});},askAi:function(prompt,context){return call("askAi",{prompt:String(prompt||""),context:context==null?null:String(context)});},copy:function(text){return call("copy",{text:String(text||"")});},openUrl:function(url){return call("openUrl",{url:String(url||"")});},toast:function(message,state){return call("toast",{message:String(message||""),state:state||"done"});},setMeta:function(text){return call("setMeta",{text:String(text||"")});},pickFiles:function(opts){const o=opts||{};return call("pickFiles",{multiple:Boolean(o.multiple),title:o.title==null?null:String(o.title),extensions:Array.isArray(o.extensions)?o.extensions.map(String):null});},pickFolder:function(opts){const o=opts||{};return call("pickFolder",{title:o.title==null?null:String(o.title)});},setSurface:function(){return Promise.resolve(true);},close:function(){return call("close",{});},core:{evaluateHeartbeat:function(force){return call("core.evaluateHeartbeat",{force:Boolean(force)});},saveNudgeLog:function(nudgeId,generatedMessage,availableActions,meta){const m=meta||{};return call("core.saveNudgeLog",{nudgeId:String(nudgeId||""),generatedMessage:String(generatedMessage||""),availableActions:Array.isArray(availableActions)?availableActions:[],ruleCode:m.ruleCode||null,entityType:m.entityType||null,entityId:m.entityId||null,score:m.score==null?null:Number(m.score)});},getNudgeLogs:function(opts){return call("core.getNudgeLogs",opts||{});},markNudgeRead:function(nudgeId){return call("core.markNudgeRead",{nudgeId:String(nudgeId||"")});},ingestParsedChat:function(payload){return call("core.ingestParsedChat",{payload:payload});},executeNudgeAction:function(payload){return call("core.executeNudgeAction",{payload:payload});},listProjects:function(opts){return call("core.listProjects",opts||{});},listTasks:function(opts){return call("core.listTasks",opts||{});},listBacklog:function(opts){return call("core.listBacklog",opts||{});},listMissedReqs:function(opts){return call("core.listMissedReqs",opts||{});},getKpiSummary:function(opts){return call("core.getKpiSummary",opts||{});},getDbPath:function(){return call("core.getDbPath",{});},onNudgeTriggered:function(fn){return onEvent("core:nudge_triggered",fn);}}};window.addEventListener("keydown",function(e){if(e.key==="Escape"&&!e.defaultPrevented){const t=document.activeElement;if(!t||(t.tagName!=="INPUT"&&t.tagName!=="TEXTAREA"&&t.tagName!=="SELECT")){window.ps.close();}}});})();${closeScript}`;
    const src = String(rawHtml || "");
    if (/<\/head>/i.test(src)) {
      return src.replace(/<\/head>/i, bridge + "</head>");
    }
    if (/<body[^>]*>/i.test(src)) {
      return src.replace(/<body[^>]*>/i, (m) => bridge + m);
    }
    return `<!doctype html><html><head><meta charset="utf-8"/>${bridge}</head><body>${src}</body></html>`;
  }

  function clearExtensionWebview() {
    activeWebviewExtId = null;
    activeWebviewToken = null;
    if (extFloatBtn) {
      extFloatBtn.classList.add("hidden");
    }
    if (extWebviewFrameEl) {
      extWebviewFrameEl.srcdoc = "";
      extWebviewFrameEl.classList.add("hidden");
    }
  }

  if (extPinBtn) {
    extPinBtn.addEventListener("click", () => {
      if (!activeExtId || !window.__psPinnedExt) return;
      const nowPinned = window.__psPinnedExt.toggle(activeExtId);
      syncExtPinButton();
      refreshExtensionsList();
      if (window.__psRefreshPalette) window.__psRefreshPalette();
      setStatus("done", nowPinned ? "Pinned extension to Home." : "Unpinned extension.");
    });
  }

  if (extFloatBtn) {
    extFloatBtn.addEventListener("click", async () => {
      if (!activeWebviewExtId) return;
      try {
        await invoke("open_floating_extension", { extId: activeWebviewExtId });
        clearExtensionWebview();
        if (onNavigateView) onNavigateView("palette");
      } catch (err) {
        setStatus("error", String(err));
      }
    });
  }

  window.addEventListener("message", async (event) => {
    if (!extWebviewFrameEl || event.source !== extWebviewFrameEl.contentWindow) return;
    const msg = event.data;
    const reqToken = activeWebviewToken;
    const reqExtId = activeWebviewExtId;
    if (!msg || !reqToken || msg.__ps_bridge !== reqToken) return;

    const reply = (ok, payload) => {
      if (!reqToken || reqToken !== activeWebviewToken) return;
      try {
        extWebviewFrameEl.contentWindow?.postMessage(
          ok
            ? { __ps_reply: reqToken, id: msg.id, ok: true, result: payload }
            : { __ps_reply: reqToken, id: msg.id, ok: false, error: String(payload) },
          "*"
        );
      } catch {
        // iframe was unloaded
      }
    };

    try {
      const { method, args = {} } = msg;
      if (method === "run") {
        if (!reqExtId) throw new Error("No active webview extension");
        const res = await invoke("run_user_extension", {
          id: reqExtId,
          query: args.query || "",
        });
        let parsedJson = null;
        if (res.text && (res.text.startsWith("{") || res.text.startsWith("["))) {
          try {
            parsedJson = JSON.parse(res.text);
          } catch {
            parsedJson = null;
          }
        }
        reply(true, {
          kind: res.kind,
          text: res.text,
          items: res.items,
          table: res.table,
          json: parsedJson,
        });
      } else if (method === "askAi") {
        setStatus("loading", "Extension asking AI...");
        const res = await invoke("ask_ai_byok", {
          prompt: args.prompt || "",
          context: args.context || null,
          history: [],
        });
        setStatus("done", `AI replied (${res.model})`);
        reply(true, res);
      } else if (method === "copy") {
        const res = await invoke("copy_plain_text", { text: args.text || "" });
        setStatus("done", res);
        reply(true, res);
      } else if (method === "openUrl") {
        const res = await invoke("open_clipboard_url", { url: args.url || "" });
        setStatus("done", res);
        reply(true, res);
      } else if (method === "toast") {
        setStatus(args.state || "done", args.message || "");
        reply(true, true);
      } else if (method === "setMeta") {
        extMetaEl.textContent = args.text || "";
        reply(true, true);
      } else if (method === "pickFiles") {
        const paths = await invoke("ps_pick_files", {
          multiple: Boolean(args.multiple),
          title: args.title || null,
          extensions: Array.isArray(args.extensions) ? args.extensions : null,
        });
        extWebviewFrameEl?.focus();
        reply(true, paths);
      } else if (method === "pickFolder") {
        const folder = await invoke("ps_pick_folder", {
          title: args.title || null,
        });
        extWebviewFrameEl?.focus();
        reply(true, folder);
      } else if (method === "close") {
        if (onNavigateView) onNavigateView("palette");
        reply(true, true);
      } else if (method === "core.evaluateHeartbeat") {
        reply(true, await invoke("core_evaluate_heartbeat", { force: Boolean(args.force) }));
      } else if (method === "core.saveNudgeLog") {
        await invoke("core_save_nudge_log", {
          nudgeId: args.nudgeId || "",
          generatedMessage: args.generatedMessage || "",
          availableActions: Array.isArray(args.availableActions) ? args.availableActions : [],
          ruleCode: args.ruleCode || null,
          entityType: args.entityType || null,
          entityId: args.entityId || null,
          score: args.score == null ? null : Number(args.score),
        });
        reply(true, true);
      } else if (method === "core.getNudgeLogs") {
        reply(
          true,
          await invoke("core_get_nudge_logs", {
            status: args.status || null,
            limit: args.limit == null ? 50 : Number(args.limit),
            offset: args.offset == null ? 0 : Number(args.offset),
          })
        );
      } else if (method === "core.markNudgeRead") {
        reply(true, await invoke("core_mark_nudge_read", { nudgeId: args.nudgeId || "" }));
      } else if (method === "core.ingestParsedChat") {
        reply(true, await invoke("core_ingest_parsed_chat", { payload: args.payload }));
      } else if (method === "core.executeNudgeAction") {
        reply(true, await invoke("core_execute_nudge_action", { payload: args.payload }));
      } else if (method === "core.listProjects") {
        reply(true, await invoke("core_list_projects", { status: args.status || null }));
      } else if (method === "core.listTasks") {
        reply(
          true,
          await invoke("core_list_tasks", {
            projectId: args.projectId || null,
            entryMode: args.entryMode || null,
          })
        );
      } else if (method === "core.listBacklog") {
        reply(
          true,
          await invoke("core_list_backlog", {
            projectId: args.projectId || null,
          })
        );
      } else if (method === "core.listMissedReqs") {
        reply(
          true,
          await invoke("core_list_missed_reqs", {
            projectId: args.projectId || null,
            status: args.status || null,
          })
        );
      } else if (method === "core.getKpiSummary") {
        reply(
          true,
          await invoke("core_get_kpi_summary", {
            fromIso: args.fromIso || null,
            toIso: args.toIso || null,
          })
        );
      } else if (method === "core.getDbPath") {
        reply(true, await invoke("core_get_db_path"));
      } else {
        throw new Error(`Unsupported bridge method: ${method}`);
      }
    } catch (err) {
      reply(false, err);
    }
  });

  if (window.__TAURI__?.event?.listen) {
    window.__TAURI__.event
      .listen("core:nudge_triggered", (ev) => {
        if (!activeWebviewToken || !extWebviewFrameEl) return;
        try {
          extWebviewFrameEl.contentWindow?.postMessage(
            { __ps_event: activeWebviewToken, event: "core:nudge_triggered", payload: ev.payload },
            "*"
          );
        } catch {
          // ignore if unloaded
        }
      })
      .catch(() => {});
  }

  let currentConfig = null;
  let lastAiAnswer = "";
  let pendingAiContext = null;
  let lastExtText = "";
  let sessions = loadSessionsFromStorage();
  let activeSessionId = null;
  let chatMessages = []; // [{ role: "user" | "assistant", content, actions?: string[] }]
  let aiBusy = false;
  const pendingSessionIds = new Set();

  function loadSessionsFromStorage() {
    try {
      const raw = localStorage.getItem(SESSIONS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(0, MAX_SESSIONS) : [];
    } catch {
      return [];
    }
  }

  function persistSessions() {
    try {
      sessions = sessions
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
        .slice(0, MAX_SESSIONS);
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
    } catch {
      // ignore quota error
    }
  }

  function saveCurrentSession(titleHint) {
    if (chatMessages.length === 0) return;
    const now = Math.floor(Date.now() / 1000);
    const trimmedMsgs = chatMessages.slice(-MAX_MSGS_PER_SESSION);
    if (!activeSessionId) {
      activeSessionId = `ai_${Date.now()}`;
      const title = titleHint || trimmedMsgs[0]?.content?.slice(0, 56) || "AI Chat";
      sessions.unshift({
        id: activeSessionId,
        title,
        updatedAt: now,
        messages: trimmedMsgs,
      });
    } else {
      const existing = sessions.find((s) => s.id === activeSessionId);
      if (existing) {
        existing.updatedAt = now;
        existing.messages = trimmedMsgs;
      } else {
        sessions.unshift({
          id: activeSessionId,
          title: titleHint || trimmedMsgs[0]?.content?.slice(0, 56) || "AI Chat",
          updatedAt: now,
          messages: trimmedMsgs,
        });
      }
    }
    persistSessions();
  }

  function formatRelSecs(secs) {
    const diff = Math.max(0, Math.floor(Date.now() / 1000) - (secs || 0));
    if (diff < 60) return "Just now";
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  }

  if (getImeMode) {
    attachInlineTelex(aiChatInput, getImeMode);
  }

  providerSelect.addEventListener("change", () => {
    const preset = AI_PRESETS[providerSelect.value];
    if (preset) {
      baseUrlInput.value = preset.baseUrl;
      modelInput.value = preset.model;
    }
  });

  async function loadConfig() {
    try {
      const cfg = await invoke("get_app_config");
      currentConfig = cfg;
      waveToggle.checked = Boolean(cfg.pixel_wave_enabled);
      if (wiggleToggle) wiggleToggle.checked = cfg.wiggle_shelf_enabled !== false;
      imeSelect.value = cfg.default_ime || "en";
      providerSelect.value = cfg.ai_provider || "gemini";
      baseUrlInput.value = cfg.ai_base_url || "";
      apiKeyInput.value = "";
      apiKeyInput.placeholder = cfg.has_ai_key
        ? `Saved (${cfg.ai_key_preview}) — leave blank to keep`
        : "Paste your API key (stored locally with 0600 permissions)";
      modelInput.value = cfg.ai_model || "";
      sysPromptInput.value = cfg.ai_system_prompt || "";

      if (onConfigApplied) onConfigApplied(cfg);
      return cfg;
    } catch {
      return null;
    }
  }

  async function refreshExtensionsList() {
    try {
      const [dir, exts] = await Promise.all([
        invoke("get_extensions_dir"),
        invoke("list_user_extensions"),
      ]);
      extDirEl.textContent = dir;
      extListEl.innerHTML = "";
      if (exts.length === 0) {
        extListEl.innerHTML = `<div class="cfg-ext-empty">No scripts found. Drop .sh, .py, or .js files into this folder.</div>`;
      } else {
        for (const ext of exts) {
          const verTag =
            ext.version && ext.version !== "0.0.0"
              ? `<span class="cfg-ext-badge">v${escapeHtml(ext.version)}</span>`
              : "";
          const iconHtml = ext.icon_data_url
            ? `<img class="cfg-ext-icon" src="${ext.icon_data_url}" alt="" />`
            : `<span class="cfg-ext-icon-fallback"><lucide-icon name="${escapeHtml(ext.icon || "terminal")}" size="14"></lucide-icon></span>`;
          const pinned = Boolean(window.__psPinnedExt?.isPinned(ext.id));
          const row = document.createElement("div");
          row.className = "cfg-ext-item";
          row.innerHTML = `
            ${iconHtml}
            <div class="cfg-ext-info">
              <span class="cfg-ext-name">${escapeHtml(ext.title)} ${verTag}</span>
              <span class="cfg-ext-sub">${escapeHtml(ext.description || ext.path)}</span>
            </div>
            <div class="cfg-ext-actions">
              <button class="mini-btn cfg-ext-pin-btn ${pinned ? "accent" : ""}" type="button" title="${pinned ? "Unpin from Home" : "Pin to Home"}">${pinned ? "Pinned" : "Pin"}</button>
              <span class="cfg-ext-badge">${escapeHtml(ext.mode)}</span>
            </div>
          `;
          const pinBtn = row.querySelector(".cfg-ext-pin-btn");
          if (pinBtn) {
            pinBtn.addEventListener("click", () => {
              if (!window.__psPinnedExt) return;
              window.__psPinnedExt.toggle(ext.id);
              refreshExtensionsList();
              syncExtPinButton();
              if (window.__psRefreshPalette) window.__psRefreshPalette();
            });
          }
          extListEl.appendChild(row);
        }
      }
      if (onExtensionsReloaded) onExtensionsReloaded(exts);
      return exts;
    } catch {
      return [];
    }
  }

  async function saveAllSettings(triggerBtn) {
    if (triggerBtn) triggerBtn.disabled = true;
    setStatus("loading", "Saving settings...");
    try {
      const saved = await invoke("save_app_config", {
        pixelWaveEnabled: waveToggle.checked,
        wiggleShelfEnabled: wiggleToggle ? wiggleToggle.checked : true,
        defaultIme: imeSelect.value,
        aiProvider: providerSelect.value,
        aiBaseUrl: baseUrlInput.value.trim(),
        aiApiKey: apiKeyInput.value.trim() || null,
        aiModel: modelInput.value.trim(),
        aiSystemPrompt: sysPromptInput.value.trim(),
      });
      currentConfig = saved;
      apiKeyInput.value = "";
      apiKeyInput.placeholder = saved.has_ai_key
        ? `Saved (${saved.ai_key_preview}) — leave blank to keep`
        : "Paste your API key (stored locally with 0600 permissions)";
      if (onConfigApplied) onConfigApplied(saved);
      setStatus("done", "Settings saved.");
    } catch (err) {
      setStatus("error", String(err));
    } finally {
      if (triggerBtn) triggerBtn.disabled = false;
    }
  }

  saveCfgBtn.addEventListener("click", () => saveAllSettings(saveCfgBtn));
  if (saveGeneralBtn) {
    saveGeneralBtn.addEventListener("click", () => saveAllSettings(saveGeneralBtn));
  }

  testAiBtn.addEventListener("click", async () => {
    testAiBtn.disabled = true;
    testAiBtn.textContent = "Testing...";
    setStatus("loading", "Testing AI BYOK connection...");
    try {
      // Save unsaved form fields first so Test uses what user just typed
      await invoke("save_app_config", {
        pixelWaveEnabled: waveToggle.checked,
        wiggleShelfEnabled: wiggleToggle ? wiggleToggle.checked : true,
        defaultIme: imeSelect.value,
        aiProvider: providerSelect.value,
        aiBaseUrl: baseUrlInput.value.trim(),
        aiApiKey: apiKeyInput.value.trim() || null,
        aiModel: modelInput.value.trim(),
        aiSystemPrompt: sysPromptInput.value.trim(),
      });
      await loadConfig();
      const res = await invoke("test_ai_byok");
      setStatus("done", `AI connected (${res.model} · ${res.elapsed_ms}ms)`);
    } catch (err) {
      setStatus("error", String(err));
    } finally {
      testAiBtn.disabled = false;
      testAiBtn.textContent = "Test AI";
    }
  });

  extOpenBtn.addEventListener("click", async () => {
    try {
      const msg = await invoke("open_extensions_folder");
      setStatus("done", msg);
    } catch (err) {
      setStatus("error", String(err));
    }
  });

  extReloadBtn.addEventListener("click", async () => {
    const exts = await refreshExtensionsList();
    setStatus("done", `Reloaded ${exts.length} extension(s).`);
  });

  const UPDATE_CHECK_TS_KEY = "ps_last_update_check_v1";
  const NOTIFIED_APP_VER_KEY = "ps_notified_app_ver_v1";
  const NOTIFIED_EXT_SIG_KEY = "ps_notified_ext_sig_v1";
  const SKIPPED_APP_VER_KEY = "ps_skipped_app_ver_v1";
  const SKIPPED_EXT_VERS_KEY = "ps_skipped_ext_vers_v1";

  let latestAppInfo = null;
  let latestExtItems = [];
  let storeLoadedOnce = false;

  const LAST_SEEN_APP_VER_KEY = "ps_last_seen_app_ver_v1";
  const whatsNewBtn = document.getElementById("cfg-whats-new-btn");
  const appReleaseNotesEl = document.getElementById("cfg-app-release-notes");
  const wnModalEl = document.getElementById("whats-new-modal");
  const wnBadgeEl = document.getElementById("wn-badge");
  const wnTitleEl = document.getElementById("wn-title");
  const wnBodyEl = document.getElementById("wn-body");
  const wnCloseBtn = document.getElementById("wn-close-btn");
  const wnOkBtn = document.getElementById("wn-ok-btn");

  function formatInlineMd(raw) {
    let s = escapeHtml(raw);
    s = s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/`([^`]+)`/g, '<code class="wn-code">$1</code>');
    return s;
  }

  function renderWhatsNewHtml(mdText) {
    const lines = String(mdText || "").split(/\r?\n/);
    let html = "";
    let inList = false;
    const closeList = () => {
      if (inList) {
        html += "</ul>";
        inList = false;
      }
    };
    for (const line of lines) {
      const t = line.trim();
      if (!t) {
        closeList();
        continue;
      }
      if (t.startsWith("## ") || t.startsWith("### ")) {
        closeList();
        const heading = t.replace(/^#{2,3}\s+/, "");
        html += `<div class="wn-h4">${formatInlineMd(heading)}</div>`;
      } else if (t.startsWith("- ") || t.startsWith("* ")) {
        if (!inList) {
          html += '<ul class="wn-list">';
          inList = true;
        }
        html += `<li>${formatInlineMd(t.slice(2).trim())}</li>`;
      } else {
        closeList();
        html += `<p class="wn-p">${formatInlineMd(t)}</p>`;
      }
    }
    closeList();
    return html || '<p class="wn-p">Không có ghi chú chi tiết cho phiên bản này.</p>';
  }

  function extractFirstHighlight(mdText) {
    const lines = String(mdText || "").split(/\r?\n/);
    for (const line of lines) {
      const t = line.trim();
      if (t.startsWith("- ") || t.startsWith("* ")) {
        const clean = t.slice(2).replace(/\*\*/g, "").replace(/`/g, "").trim();
        if (clean) return clean.length > 90 ? `${clean.slice(0, 87)}...` : clean;
      }
    }
    return "";
  }

  function openWhatsNewModal({ badge, title, notes }) {
    if (!wnModalEl || !wnBodyEl) return;
    if (wnBadgeEl) wnBadgeEl.textContent = badge || "What's New";
    if (wnTitleEl) wnTitleEl.textContent = title || "Có gì mới";
    wnBodyEl.innerHTML = renderWhatsNewHtml(notes);
    wnModalEl.classList.remove("hidden");
  }

  function closeWhatsNewModal() {
    if (wnModalEl) wnModalEl.classList.add("hidden");
  }

  if (wnCloseBtn) wnCloseBtn.addEventListener("click", closeWhatsNewModal);
  if (wnOkBtn) wnOkBtn.addEventListener("click", closeWhatsNewModal);
  if (wnModalEl) {
    wnModalEl.addEventListener("click", (e) => {
      if (e.target === wnModalEl) closeWhatsNewModal();
    });
  }
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && wnModalEl && !wnModalEl.classList.contains("hidden")) {
      closeWhatsNewModal();
    }
  });

  if (whatsNewBtn) {
    whatsNewBtn.addEventListener("click", async () => {
      try {
        const info = await invoke("get_app_whats_new");
        openWhatsNewModal({
          badge: `v${info.version}`,
          title: `Có gì mới trong Productivity Suite v${info.version}`,
          notes: info.notes || info.full_changelog || "",
        });
      } catch (err) {
        setStatus("error", String(err));
      }
    });
  }

  async function checkAndShowAppWhatsNewOnce() {
    try {
      const info = await invoke("get_app_whats_new");
      if (!info || !info.version) return;
      const lastSeen = localStorage.getItem(LAST_SEEN_APP_VER_KEY);
      if (lastSeen !== info.version) {
        localStorage.setItem(LAST_SEEN_APP_VER_KEY, info.version);
        if (info.notes && info.notes.trim()) {
          openWhatsNewModal({
            badge: `Mới v${info.version}`,
            title: `Chào mừng bạn đến với v${info.version}`,
            notes: info.notes,
          });
        }
      }
    } catch {
      // Ignore if command unavailable
    }
  }
  setTimeout(checkAndShowAppWhatsNewOnce, 900);

  function getSkippedAppVer() {
    return localStorage.getItem(SKIPPED_APP_VER_KEY) || "";
  }
  function isAppVerSkipped(ver) {
    return Boolean(ver && getSkippedAppVer() === ver);
  }
  function setSkippedAppVer(ver) {
    if (ver) localStorage.setItem(SKIPPED_APP_VER_KEY, ver);
    else localStorage.removeItem(SKIPPED_APP_VER_KEY);
  }

  function getSkippedExtMap() {
    try {
      const parsed = JSON.parse(localStorage.getItem(SKIPPED_EXT_VERS_KEY) || "{}");
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }
  function isExtVerSkipped(id, ver) {
    const map = getSkippedExtMap();
    return Boolean(ver && map[id] === ver);
  }
  function setSkippedExtVer(id, ver) {
    const map = getSkippedExtMap();
    if (ver) map[id] = ver;
    else delete map[id];
    localStorage.setItem(SKIPPED_EXT_VERS_KEY, JSON.stringify(map));
  }

  if (updateRepoLinkBtn) {
    updateRepoLinkBtn.addEventListener("click", async () => {
      try {
        await invoke("open_clipboard_url", {
          url: "https://github.com/mthuong265/productivity-suite",
        });
      } catch (err) {
        setStatus("error", String(err));
      }
    });
  }

  function syncUpdateIndicators() {
    const appHasUpdate = Boolean(
      latestAppInfo && latestAppInfo.has_update && !isAppVerSkipped(latestAppInfo.latest_version)
    );
    const activeExtUpdates = latestExtItems.filter(
      (e) => e.has_update && e.installed && !isExtVerSkipped(e.id, e.latest_version)
    );
    const allExtUpdatesCount = latestExtItems.filter((e) => e.has_update && e.installed).length;
    const extCount = activeExtUpdates.length;

    if (tabUpdDotEl) tabUpdDotEl.classList.toggle("hidden", !appHasUpdate);
    if (tabExtBadgeEl) {
      tabExtBadgeEl.classList.toggle("hidden", extCount === 0);
      tabExtBadgeEl.textContent = String(extCount);
    }
    if (storeUpdatePill) {
      storeUpdatePill.classList.toggle("hidden", allExtUpdatesCount === 0);
      storeUpdatePill.textContent = `${allExtUpdatesCount} update${allExtUpdatesCount > 1 ? "s" : ""}`;
    }

    if (skipAppBtn && latestAppInfo && latestAppInfo.has_update) {
      skipAppBtn.classList.remove("hidden");
      skipAppBtn.textContent = isAppVerSkipped(latestAppInfo.latest_version)
        ? "Hiện lại thông báo"
        : "Bỏ qua bản này";
    } else if (skipAppBtn) {
      skipAppBtn.classList.add("hidden");
    }

    if (!footerUpdateGroup || !footerUpdatePill) return;
    if (appHasUpdate) {
      footerUpdatePill.textContent = `Update v${latestAppInfo.latest_version}`;
      footerUpdateGroup.classList.remove("hidden");
    } else if (extCount > 0) {
      footerUpdatePill.textContent = `${extCount} ext update${extCount > 1 ? "s" : ""}`;
      footerUpdateGroup.classList.remove("hidden");
    } else {
      footerUpdateGroup.classList.add("hidden");
    }
  }

  function renderExtensionUpdatesList(extItems) {
    latestExtItems = Array.isArray(extItems) ? extItems : [];
    syncUpdateIndicators();
    if (!extUpdatesListEl) return;
    extUpdatesListEl.innerHTML = "";
    if (latestExtItems.length === 0) {
      extUpdatesListEl.innerHTML = `<div class="cfg-ext-empty">No remote extensions found in registry.</div>`;
      return;
    }

    const sorted = [...latestExtItems].sort((a, b) => {
      const rank = (x) => (x.has_update && x.installed ? 0 : !x.installed ? 1 : 2);
      return rank(a) - rank(b);
    });

    for (const item of sorted) {
      const isAvailUpdate = item.has_update && item.installed;
      const skipped = isAvailUpdate && isExtVerSkipped(item.id, item.latest_version);
      const row = document.createElement("div");
      row.className = `cfg-ext-item${isAvailUpdate && !skipped ? " has-update" : ""}`;
      const verLabel = item.installed
        ? item.has_update
          ? `v${item.current_version} → v${item.latest_version}`
          : `v${item.current_version}`
        : `New · v${item.latest_version}`;
      const skipBadge = skipped ? `<span class="cfg-ext-badge">Skipped</span>` : "";

      const firstLine = extractFirstHighlight(item.changelog || "");
      row.innerHTML = `
        <div class="cfg-ext-info">
          <span class="cfg-ext-name">${escapeHtml(item.name)} <span class="cfg-ext-badge">${escapeHtml(verLabel)}</span> ${skipBadge}</span>
          <span class="cfg-ext-sub">${escapeHtml(firstLine || item.changelog || item.id)}</span>
        </div>
        <div class="sticky-notion-actions">
          ${item.changelog ? `<button class="mini-btn" type="button" data-act="notes">Có gì mới ▾</button>` : ""}
          ${isAvailUpdate ? `<button class="mini-btn" type="button" data-act="skip">${skipped ? "Hiện lại" : "Bỏ qua"}</button>` : ""}
          <button class="mini-btn ${item.has_update ? "accent" : ""}" type="button" data-act="install" ${item.has_update ? "" : "disabled"}>${
            item.has_update ? (item.installed ? "Update" : "Install") : "Latest"
          }</button>
        </div>
        ${item.changelog ? `<div class="cfg-ext-notes-box hidden" data-role="notes-box"><div class="cfg-rn-title">Có gì mới ở v${escapeHtml(item.latest_version)}</div>${renderWhatsNewHtml(item.changelog)}</div>` : ""}
      `;

      const notesBtn = row.querySelector('[data-act="notes"]');
      const notesBox = row.querySelector('[data-role="notes-box"]');
      if (notesBtn && notesBox) {
        notesBtn.addEventListener("click", () => {
          const isHidden = notesBox.classList.toggle("hidden");
          notesBtn.textContent = isHidden ? "Có gì mới ▾" : "Thu gọn ▴";
        });
      }

      const skipBtn = row.querySelector('[data-act="skip"]');
      if (skipBtn) {
        skipBtn.addEventListener("click", () => {
          if (skipped) {
            setSkippedExtVer(item.id, null);
          } else {
            setSkippedExtVer(item.id, item.latest_version);
          }
          renderExtensionUpdatesList(latestExtItems);
        });
      }

      const btn = row.querySelector('[data-act="install"]');
      if (btn && item.has_update) {
        btn.addEventListener("click", async () => {
          btn.disabled = true;
          btn.textContent = "Updating...";
          setStatus("loading", `Updating ${item.name}...`);
          try {
            const msg = await invoke("install_extension_update", { id: item.id });
            setSkippedExtVer(item.id, null);
            setStatus("done", msg);
            if (item.changelog && item.changelog.trim()) {
              openWhatsNewModal({
                badge: `${item.installed ? "Đã cập nhật" : "Đã cài"} v${item.latest_version}`,
                title: `${item.name} v${item.latest_version}`,
                notes: item.changelog,
              });
            }
            await refreshExtensionsList();
            const refreshed = await invoke("check_extension_updates").catch(() => null);
            if (Array.isArray(refreshed)) renderExtensionUpdatesList(refreshed);
          } catch (err) {
            setStatus("error", String(err));
            btn.disabled = false;
            btn.textContent = item.installed ? "Update" : "Install";
          }
        });
      }
      extUpdatesListEl.appendChild(row);
    }
  }

  async function refreshExtensionStore(silent = false) {
    if (refreshStoreBtn && !silent) {
      refreshStoreBtn.disabled = true;
      refreshStoreBtn.textContent = "Refreshing...";
    }
    try {
      const extItems = await invoke("check_extension_updates");
      storeLoadedOnce = true;
      renderExtensionUpdatesList(extItems);
    } catch (err) {
      if (!silent) setStatus("error", String(err));
    } finally {
      if (refreshStoreBtn && !silent) {
        refreshStoreBtn.disabled = false;
        refreshStoreBtn.textContent = "Refresh Store";
      }
    }
  }

  async function runUpdateCheck(silent = false) {
    if (!silent && checkUpdateBtn) {
      checkUpdateBtn.disabled = true;
      checkUpdateBtn.textContent = "Checking...";
      if (updateStatusEl) updateStatusEl.textContent = "Checking GitHub Releases...";
    }
    try {
      const [appInfo, extItems] = await Promise.all([
        invoke("check_app_update").catch((err) => ({ __err: String(err) })),
        invoke("check_extension_updates").catch(() => null),
      ]);
      localStorage.setItem(UPDATE_CHECK_TS_KEY, String(Date.now()));
      const hasExtResult = Array.isArray(extItems);
      if (hasExtResult) storeLoadedOnce = true;
      const installedUpdExts = hasExtResult
        ? extItems.filter((e) => e.has_update && e.installed && !isExtVerSkipped(e.id, e.latest_version))
        : [];
      const activeExtCount = hasExtResult
        ? installedUpdExts.length
        : latestExtItems.filter((e) => e.has_update && e.installed && !isExtVerSkipped(e.id, e.latest_version)).length;
      const extSig = installedUpdExts
        .map((e) => `${e.id}@${e.latest_version}`)
        .sort()
        .join(",");

      let appVersionToNotify = "";
      let shouldNotify = false;

      if (appInfo && !appInfo.__err) {
        latestAppInfo = appInfo;
        if (updateStatusEl) {
          updateStatusEl.textContent = appInfo.has_update
            ? `New v${appInfo.latest_version} available (${appInfo.install_kind})${isAppVerSkipped(appInfo.latest_version) ? " · Skipped" : ""}`
            : `Up to date (v${appInfo.current_version} · ${appInfo.install_kind})`;
        }
        if (installAppBtn) {
          installAppBtn.classList.toggle("hidden", !appInfo.has_update);
          if (appInfo.has_update) {
            installAppBtn.textContent = `Update to v${appInfo.latest_version}`;
          }
        }
        if (appReleaseNotesEl) {
          if (appInfo.has_update && appInfo.notes && appInfo.notes.trim()) {
            appReleaseNotesEl.innerHTML = `<div class="cfg-rn-title">Có gì mới trong v${escapeHtml(appInfo.latest_version)}</div>${renderWhatsNewHtml(appInfo.notes)}`;
            appReleaseNotesEl.classList.remove("hidden");
          } else {
            appReleaseNotesEl.classList.add("hidden");
            appReleaseNotesEl.innerHTML = "";
          }
        }
        if (
          appInfo.has_update &&
          !isAppVerSkipped(appInfo.latest_version) &&
          localStorage.getItem(NOTIFIED_APP_VER_KEY) !== appInfo.latest_version
        ) {
          localStorage.setItem(NOTIFIED_APP_VER_KEY, appInfo.latest_version);
          appVersionToNotify = appInfo.latest_version;
          shouldNotify = true;
        }
      } else if (!silent && updateStatusEl) {
        updateStatusEl.textContent = appInfo?.__err || "Unable to check updates.";
      }

      if (hasExtResult) {
        if (activeExtCount > 0 && localStorage.getItem(NOTIFIED_EXT_SIG_KEY) !== extSig) {
          localStorage.setItem(NOTIFIED_EXT_SIG_KEY, extSig);
          shouldNotify = true;
        } else if (activeExtCount === 0) {
          localStorage.removeItem(NOTIFIED_EXT_SIG_KEY);
        }
      }

      if (shouldNotify) {
        let summary = "";
        if (appVersionToNotify && appInfo?.notes) {
          summary = extractFirstHighlight(appInfo.notes);
        } else if (activeExtCount > 0) {
          const firstExt = installedUpdExts[0];
          const hl = extractFirstHighlight(firstExt?.changelog || "");
          summary = hl ? `${firstExt.name}: ${hl}` : `${firstExt.name} v${firstExt.latest_version}`;
        }
        invoke("notify_update_available", {
          version: appVersionToNotify,
          extCount: activeExtCount,
          summary: summary || null,
        }).catch(() => {});
      }
      if (hasExtResult) renderExtensionUpdatesList(extItems);
    } finally {
      if (!silent && checkUpdateBtn) {
        checkUpdateBtn.disabled = false;
        checkUpdateBtn.textContent = "Check Updates";
      }
    }
  }

  if (refreshStoreBtn) {
    refreshStoreBtn.addEventListener("click", () => refreshExtensionStore(false));
  }

  if (checkUpdateBtn) {
    checkUpdateBtn.addEventListener("click", () => runUpdateCheck(false));
  }

  if (skipAppBtn) {
    skipAppBtn.addEventListener("click", () => {
      if (!latestAppInfo || !latestAppInfo.has_update) return;
      if (isAppVerSkipped(latestAppInfo.latest_version)) {
        setSkippedAppVer(null);
      } else {
        setSkippedAppVer(latestAppInfo.latest_version);
      }
      if (updateStatusEl) {
        updateStatusEl.textContent = `New v${latestAppInfo.latest_version} available (${latestAppInfo.install_kind})${isAppVerSkipped(latestAppInfo.latest_version) ? " · Skipped" : ""}`;
      }
      syncUpdateIndicators();
    });
  }

  if (installAppBtn) {
    installAppBtn.addEventListener("click", async () => {
      installAppBtn.disabled = true;
      installAppBtn.textContent = "Updating...";
      setStatus("loading", "Downloading & verifying update...");
      try {
        const msg = await invoke("install_app_update");
        setStatus("done", msg);
      } catch (err) {
        setStatus("error", String(err));
        installAppBtn.disabled = false;
        installAppBtn.textContent = "Install App Update";
      }
    });
  }

  if (footerUpdatePill) {
    footerUpdatePill.addEventListener("click", () => {
      const appHasUpdate = Boolean(
        latestAppInfo && latestAppInfo.has_update && !isAppVerSkipped(latestAppInfo.latest_version)
      );
      setSettingsTab(appHasUpdate ? "updates" : "extensions");
      if (onNavigateView) onNavigateView("settings");
    });
  }

  if (footerUpdateDismiss) {
    footerUpdateDismiss.addEventListener("click", (e) => {
      e.stopPropagation();
      if (latestAppInfo && latestAppInfo.has_update && !isAppVerSkipped(latestAppInfo.latest_version)) {
        setSkippedAppVer(latestAppInfo.latest_version);
      } else {
        for (const item of latestExtItems) {
          if (item.has_update && item.installed) {
            setSkippedExtVer(item.id, item.latest_version);
          }
        }
      }
      renderExtensionUpdatesList(latestExtItems);
      setStatus("done", "Đã bỏ qua thông báo cập nhật.");
    });
  }

  function handleUpdateProgress(payload) {
    if (!payload) return;
    if (updateProgressWrap && updateProgressFill && updateProgressText) {
      if (payload.stage === "done" || payload.stage === "error") {
        setTimeout(() => updateProgressWrap.classList.add("hidden"), 2500);
      } else {
        updateProgressWrap.classList.remove("hidden");
      }
      updateProgressFill.style.width = `${Math.min(100, Math.max(0, payload.percent || 0))}%`;
      updateProgressText.textContent = payload.message || payload.stage;
    }
    if (payload.stage === "error") {
      setStatus("error", payload.message || "Update failed");
    } else if (payload.stage === "done") {
      setStatus("done", payload.message || "Update complete");
    } else {
      setStatus("loading", `${payload.message || "Updating..."} (${payload.percent || 0}%)`);
    }
  }

  function checkUpdatesInBackground() {
    const lastTs = Number(localStorage.getItem(UPDATE_CHECK_TS_KEY) || "0");
    if (Date.now() - lastTs < 3 * 3600 * 1000) return;
    runUpdateCheck(true);
  }

  aiCopyBtn.addEventListener("click", async () => {
    if (!lastAiAnswer) return;
    try {
      const msg = await invoke("copy_plain_text", { text: lastAiAnswer });
      setStatus("done", msg);
    } catch (err) {
      setStatus("error", String(err));
    }
  });

  extCopyBtn.addEventListener("click", async () => {
    if (!lastExtText) return;
    try {
      const msg = await invoke("copy_plain_text", { text: lastExtText });
      setStatus("done", msg);
    } catch (err) {
      setStatus("error", String(err));
    }
  });

  function renderChatThread(thinking = false, latestState = null) {
    stopActiveMatrix();
    aiThreadEl.innerHTML = "";
    if (chatMessages.length === 0 && !thinking) {
      aiThreadEl.appendChild(aiEmptyHintEl);
      aiEmptyHintEl.classList.remove("hidden");
      return;
    }

    const lastIdx = chatMessages.length - 1;
    chatMessages.forEach((msg, idx) => {
      if (msg.role === "user") {
        const bubble = document.createElement("div");
        bubble.className = "ai-msg-user";
        if (msg.quote) {
          const qBox = document.createElement("div");
          qBox.className = "ai-msg-user-quote";
          qBox.textContent = msg.quote.slice(0, 320);
          bubble.appendChild(qBox);
        }
        const txt = document.createElement("div");
        txt.textContent = msg.content;
        bubble.appendChild(txt);
        aiThreadEl.appendChild(bubble);
      } else {
        const wrap = document.createElement("div");
        wrap.className = "ai-msg-assistant";
        const showStatusAnim = !thinking && idx === lastIdx && (latestState === "responding" || latestState === "error");
        if (showStatusAnim) {
          const statusRow = document.createElement("div");
          statusRow.className = "ai-msg-status-row";
          mountInlineMatrix(statusRow, latestState, latestState === "error" ? 3000 : 1800);
          wrap.appendChild(statusRow);
        }
        const body = document.createElement("div");
        body.innerHTML = renderAiMarkdown(msg.content);
        wrap.appendChild(body);
        if (Array.isArray(msg.actions) && msg.actions.length > 0) {
          const footer = document.createElement("div");
          footer.className = "ai-actions-footer";
          footer.innerHTML = msg.actions
            .map((a) => `<span class="ai-action-mark">${escapeHtml(a)}</span>`)
            .join('<span class="ai-action-sep">·</span>');
          wrap.appendChild(footer);
        }
        aiThreadEl.appendChild(wrap);
      }
    });

    if (thinking) {
      const th = document.createElement("div");
      th.className = "ai-msg-assistant ai-msg-thinking-row";
      mountInlineMatrix(th, "thinking", 0);
      const label = document.createElement("span");
      label.className = "ai-msg-thinking";
      label.textContent = "Thinking...";
      th.appendChild(label);
      aiThreadEl.appendChild(th);
    }

    aiThreadEl.scrollTop = aiThreadEl.scrollHeight;
  }

  function setAiSubMode(mode) {
    const showList = mode === "list";
    aiSessionsListEl.classList.toggle("hidden", !showList);
    aiThreadEl.classList.toggle("hidden", showList);
    aiComposerBar.classList.toggle("hidden", showList);
    aiCopyBtn.classList.toggle("hidden", showList);
    aiSessionsBtn.textContent = showList ? "+ New Chat" : `Chats (${sessions.length})`;
  }

  function renderSessionsList() {
    setAiSubMode("list");
    aiPromptEl.textContent = "Recent AI Chats";
    aiMetaEl.textContent = `${sessions.length}/${MAX_SESSIONS} saved locally`;
    aiSessionsListEl.innerHTML = "";

    if (sessions.length === 0) {
      const empty = document.createElement("div");
      empty.className = "ai-empty-hint";
      empty.innerHTML = `No saved AI chats yet.<br/>Click <strong>+ New Chat</strong> or type <code>/ai</code> to start.`;
      aiSessionsListEl.appendChild(empty);
      return;
    }

    for (const s of sessions) {
      const card = document.createElement("div");
      card.className = "ai-session-card";
      const turns = Math.ceil((s.messages?.length || 0) / 2);
      card.innerHTML = `
        <div class="ai-session-card-main">
          <div class="ai-session-card-title">${escapeHtml(s.title || "AI Chat")}</div>
          <div class="ai-session-card-meta">${turns} turn${turns === 1 ? "" : "s"} · ${formatRelSecs(s.updatedAt)}</div>
        </div>
        <button class="mini-btn danger" type="button" data-del="1">Delete</button>
      `;
      card.querySelector('[data-del="1"]').addEventListener("click", (e) => {
        e.stopPropagation();
        sessions = sessions.filter((x) => x.id !== s.id);
        if (activeSessionId === s.id) {
          activeSessionId = null;
          chatMessages = [];
        }
        persistSessions();
        renderSessionsList();
      });
      card.addEventListener("click", () => {
        openSessionById(s.id);
      });
      aiSessionsListEl.appendChild(card);
    }
  }

  function openSessionById(id) {
    const found = sessions.find((s) => s.id === id);
    if (!found) {
      resetChatSession();
      return;
    }
    activeSessionId = found.id;
    chatMessages = Array.isArray(found.messages) ? found.messages.map((m) => ({ ...m })) : [];
    const lastAssist = [...chatMessages].reverse().find((m) => m.role === "assistant");
    lastAiAnswer = lastAssist?.content || "";
    const isPending = pendingSessionIds.has(found.id);
    aiBusy = isPending;
    aiSendBtn.disabled = isPending;
    aiPromptEl.textContent = found.title || "AI Chat";
    aiMetaEl.textContent = isPending ? "Thinking..." : currentConfig?.ai_model || "Auto";
    setAiSubMode("chat");
    renderChatThread(isPending);
    setTimeout(() => aiChatInput.focus(), 30);
  }

  function setQuoteContext(text) {
    const clean = (text || "").trim();
    pendingAiContext = clean || null;
    aiContextPill.classList.toggle("hidden", !pendingAiContext);
    if (pendingAiContext) {
      aiQuoteTextEl.textContent = pendingAiContext.slice(0, 260);
      aiQuoteCard.classList.remove("hidden");
    } else {
      aiQuoteTextEl.textContent = "";
      aiQuoteCard.classList.add("hidden");
    }
  }

  aiQuoteClearBtn.addEventListener("click", () => {
    setQuoteContext(null);
    aiChatInput.focus();
  });

  function resetChatSession() {
    stopActiveMatrix();
    activeSessionId = null;
    chatMessages = [];
    lastAiAnswer = "";
    aiBusy = false;
    aiSendBtn.disabled = false;
    setQuoteContext(null);
    aiPromptEl.textContent = "New AI Chat";
    aiMetaEl.textContent = currentConfig?.ai_model || "Auto";
    aiChatInput.value = "";
    setAiSubMode("chat");
    renderChatThread(false);
    setTimeout(() => aiChatInput.focus(), 30);
  }

  aiSessionsBtn.addEventListener("click", () => {
    if (aiSessionsListEl.classList.contains("hidden")) {
      renderSessionsList();
    } else {
      resetChatSession();
    }
  });

  async function submitChatComposer() {
    const q = aiChatInput.value.trim();
    if (!q || aiBusy) return;
    aiChatInput.value = "";
    await askAi(q);
  }

  aiSendBtn.addEventListener("click", submitChatComposer);
  aiChatInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      submitChatComposer();
    }
  });

  async function askAi(prompt, context = undefined) {
    const q = (prompt || "").trim();
    if (context !== undefined) {
      setQuoteContext(context);
    }
    if (!q) {
      setAiSubMode("chat");
      aiMetaEl.textContent = currentConfig?.ai_model || "Configure in Settings (Ctrl+,)";
      renderChatThread(false);
      setTimeout(() => aiChatInput.focus(), 30);
      return;
    }
    if (aiBusy) return;

    setAiSubMode("chat");
    aiBusy = true;
    aiSendBtn.disabled = true;

    // Build prior turns (preserving any quoted text so follow-up turns remember the quote!)
    const priorHistory = chatMessages.map((m) => ({
      role: m.role,
      content: m.quote
        ? `Quoted text:\n"""\n${m.quote}\n"""\n\n${m.content}`
        : m.content,
    }));

    const ctxToSend = pendingAiContext || null;
    // Consume quote into the outgoing user message bubble
    setQuoteContext(null);

    const sessionTitle = q.length > 48 ? `${q.slice(0, 48)}…` : q;
    if (chatMessages.length === 0) {
      aiPromptEl.textContent = sessionTitle;
    }

    chatMessages.push({
      role: "user",
      content: q,
      ...(ctxToSend ? { quote: ctxToSend } : {}),
    });
    saveCurrentSession(sessionTitle);
    // Capture reqSessionId AFTER saveCurrentSession so brand-new chats have their real id!
    const reqSessionId = activeSessionId;
    if (reqSessionId) {
      pendingSessionIds.add(reqSessionId);
    }
    renderChatThread(true);
    aiMetaEl.textContent = "Thinking...";
    setStatus("loading", "Asking AI...");

    try {
      const res = await invoke("ask_ai_byok", {
        prompt: q,
        context: ctxToSend,
        history: priorHistory,
      });
      const replyMsg = {
        role: "assistant",
        content: res.answer,
        actions: res.actions || [],
      };
      if (reqSessionId) {
        pendingSessionIds.delete(reqSessionId);
      }
      if (activeSessionId !== reqSessionId) {
        const target = sessions.find((s) => s.id === reqSessionId);
        if (target) {
          target.messages = [...(target.messages || []), replyMsg].slice(-MAX_MSGS_PER_SESSION);
          target.updatedAt = Math.floor(Date.now() / 1000);
          persistSessions();
          setStatus("done", `AI replied in: ${target.title || sessionTitle}`);
        }
        return;
      }
      lastAiAnswer = res.answer;
      chatMessages.push(replyMsg);
      saveCurrentSession(sessionTitle);
      setAiSubMode("chat");
      renderChatThread(false, "responding");
      aiMetaEl.textContent = `${res.model} · ${(res.elapsed_ms / 1000).toFixed(2)}s`;
      if (Array.isArray(res.actions) && res.actions.length > 0) {
        setStatus("done", res.actions[0]);
      } else {
        setStatus("done", `AI replied (${res.model})`);
      }
      if (res.navigate_to && onNavigateView) {
        onNavigateView(res.navigate_to);
      }
    } catch (err) {
      if (reqSessionId) {
        pendingSessionIds.delete(reqSessionId);
      }
      const errMsg = {
        role: "assistant",
        content: `**Error:** ${String(err)}`,
      };
      if (activeSessionId !== reqSessionId) {
        const target = sessions.find((s) => s.id === reqSessionId);
        if (target) {
          target.messages = [...(target.messages || []), errMsg].slice(-MAX_MSGS_PER_SESSION);
          target.updatedAt = Math.floor(Date.now() / 1000);
          persistSessions();
        }
        return;
      }
      chatMessages.push(errMsg);
      saveCurrentSession(sessionTitle);
      renderChatThread(false, "error");
      aiMetaEl.textContent = "Error";
      setStatus("error", String(err));
    } finally {
      const stillBusy = activeSessionId ? pendingSessionIds.has(activeSessionId) : false;
      aiBusy = stillBusy;
      aiSendBtn.disabled = stillBusy;
      if (!stillBusy && activeSessionId === reqSessionId) {
        setTimeout(() => aiChatInput.focus(), 20);
      }
    }
  }

  function renderExtensionResult(res) {
    activeExtId = res.ext_id || null;
    syncExtPinButton();
    extTitleEl.textContent = res.title || "Extension";
    extDetailEl.classList.add("hidden");
    extResultListEl.classList.add("hidden");
    extTableWrapEl.classList.add("hidden");
    extTableActionsEl.classList.add("hidden");
    extTableActionsEl.innerHTML = "";
    clearExtensionWebview();
    extCopyBtn.textContent = "Copy";

    if (res.kind === "webview" && typeof res.html === "string") {
      extCopyBtn.classList.add("hidden");
      if (extFloatBtn) extFloatBtn.classList.remove("hidden");
      extMetaEl.textContent = res.text || "Mini-App";
      activeWebviewExtId = res.ext_id || null;
      activeWebviewToken = `ps_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      extWebviewFrameEl.classList.remove("hidden");
      extWebviewFrameEl.onload = () => {
        try {
          extWebviewFrameEl.focus();
          extWebviewFrameEl.contentWindow?.focus();
        } catch {
          // ignore
        }
      };
      extWebviewFrameEl.srcdoc = buildWebviewSrcdoc(res.html, activeWebviewToken);
      return;
    }

    if (res.kind === "table" && res.table) {
      const tbl = res.table;
      const editCfg = tbl.editable || null;
      const canEdit = Boolean(
        editCfg && Array.isArray(editCfg.fields) && editCfg.update_prefix && res.ext_id
      );
      const canAdd = Boolean(editCfg && editCfg.add_prefix && res.ext_id);
      const canDelete = Boolean(editCfg && editCfg.delete_prefix && res.ext_id);
      const hasRowActionCol = canDelete || canAdd;

      extTableWrapEl.classList.remove("hidden");
      extMetaEl.textContent = tbl.summary || `${tbl.rows.length} rows`;
      lastExtText = tbl.tsv || res.text || "";
      if (tbl.tsv) {
        extCopyBtn.classList.remove("hidden");
        extCopyBtn.textContent = "Copy Excel";
      } else {
        extCopyBtn.classList.add("hidden");
      }

      async function runTableMutation(query, loadingMsg) {
        setStatus("loading", loadingMsg);
        try {
          const next = await invoke("run_user_extension", {
            id: res.ext_id,
            query,
          });
          if (next.kind === "toast" || next.kind === "clipboard") {
            setStatus("done", next.text);
          } else {
            renderExtensionResult(next);
            setStatus("done", next.text || next.title || "Updated");
          }
        } catch (err) {
          setStatus("error", String(err));
        }
      }

      const actionsList = Array.isArray(tbl.actions) ? tbl.actions : [];
      if (actionsList.length > 0 || canAdd) {
        extTableActionsEl.classList.remove("hidden");
        for (const act of actionsList) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = act.accent ? "mini-btn accent" : "mini-btn";
          btn.textContent = act.label;
          btn.addEventListener("click", async () => {
            if (act.copy) {
              try {
                const msg = await invoke("copy_plain_text", { text: act.copy });
                setStatus("done", msg);
              } catch (err) {
                setStatus("error", String(err));
              }
              return;
            }
            if (act.query !== undefined && act.query !== null && res.ext_id) {
              await runTableMutation(act.query, `Running ${act.label}...`);
            }
          });
          extTableActionsEl.appendChild(btn);
        }
        if (canAdd) {
          const addBtn = document.createElement("button");
          addBtn.type = "button";
          addBtn.className = "mini-btn accent";
          addBtn.textContent = "+ Add Row";
          addBtn.addEventListener("click", () => {
            const firstInput = extTableWrapEl.querySelector(".ext-add-row input, .ext-add-row select");
            if (firstInput) {
              firstInput.scrollIntoView({ block: "nearest" });
              firstInput.focus();
            }
          });
          extTableActionsEl.appendChild(addBtn);
        }
      }

      if ((!tbl.rows || tbl.rows.length === 0) && !canAdd) {
        extTableWrapEl.innerHTML = `<div class="cfg-ext-empty">No rows yet. Ask AI (/ai) to log a task onto this board.</div>`;
        return;
      }

      const tableEl = document.createElement("table");
      tableEl.className = "ext-table";

      const thead = document.createElement("thead");
      const headRow = document.createElement("tr");
      for (const col of tbl.columns) {
        const th = document.createElement("th");
        th.textContent = col;
        headRow.appendChild(th);
      }
      if (hasRowActionCol) {
        const thAct = document.createElement("th");
        thAct.className = "ext-th-act";
        headRow.appendChild(thAct);
      }
      thead.appendChild(headRow);
      tableEl.appendChild(thead);

      const tbody = document.createElement("tbody");

      function startCellEdit(td, rowIdx, colIdx, field, originalVal) {
        if (td.dataset.editing === "1") return;
        td.dataset.editing = "1";
        td.classList.add("ext-td-editing");
        const opts = editCfg.options && Array.isArray(editCfg.options[field]) ? editCfg.options[field] : null;

        let editor;
        if (opts && opts.length > 0) {
          editor = document.createElement("select");
          editor.className = "ext-cell-select";
          const allOpts = opts.includes(originalVal) ? opts : [originalVal, ...opts];
          for (const optVal of allOpts) {
            const opt = document.createElement("option");
            opt.value = optVal;
            opt.textContent = optVal;
            if (optVal === originalVal) opt.selected = true;
            editor.appendChild(opt);
          }
        } else {
          editor = document.createElement("input");
          editor.type = "text";
          editor.className = "ext-cell-input";
          editor.value = originalVal;
          attachInlineTelex(editor, getImeMode);
        }

        td.textContent = "";
        td.appendChild(editor);
        editor.focus();
        if (editor.select) editor.select();

        let settled = false;
        const cancel = () => {
          if (settled) return;
          settled = true;
          delete td.dataset.editing;
          td.classList.remove("ext-td-editing");
          td.textContent = originalVal;
        };

        const commit = async (moveDelta = 0) => {
          if (settled) return;
          settled = true;
          const nextVal = editor.value.trim();
          delete td.dataset.editing;
          td.classList.remove("ext-td-editing");

          if (nextVal === originalVal.trim()) {
            td.textContent = originalVal;
            if (moveDelta !== 0) focusAdjacentEditable(td, moveDelta);
            return;
          }

          td.textContent = nextVal;
          const payload = Object.assign({}, editCfg.context || {}, {
            row: rowIdx + 1,
            [field]: nextVal,
          });
          await runTableMutation(`${editCfg.update_prefix}${JSON.stringify(payload)}`, "Saving...");
        };

        editor.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit(0);
          } else if (e.key === "Escape") {
            e.preventDefault();
            cancel();
          } else if (e.key === "Tab") {
            e.preventDefault();
            commit(e.shiftKey ? -1 : 1);
          }
        });

        if (editor.tagName === "SELECT") {
          editor.addEventListener("change", () => commit(0));
        }
        editor.addEventListener("blur", () => commit(0));
      }

      function focusAdjacentEditable(currentTd, delta) {
        const editables = Array.from(tableEl.querySelectorAll("tbody td.ext-td-editable"));
        const idx = editables.indexOf(currentTd);
        const nextTd = editables[idx + delta];
        if (nextTd) nextTd.click();
      }

      (tbl.rows || []).forEach((row, rowIdx) => {
        const tr = document.createElement("tr");
        row.forEach((cell, colIdx) => {
          const td = document.createElement("td");
          const isNum = colIdx === 0 || colIdx >= tbl.columns.length - 3;
          if (isNum) td.classList.add("ext-td-num");
          td.textContent = cell;

          const field = canEdit ? editCfg.fields[colIdx] || "" : "";
          if (canEdit && field) {
            td.classList.add("ext-td-editable");
            td.title = "Click to edit (Enter/Blur to save, Esc to cancel)";
            td.addEventListener("click", () => startCellEdit(td, rowIdx, colIdx, field, cell));
          }
          tr.appendChild(td);
        });

        if (hasRowActionCol) {
          const tdAct = document.createElement("td");
          tdAct.className = "ext-td-act";
          if (canDelete) {
            const delBtn = document.createElement("button");
            delBtn.type = "button";
            delBtn.className = "ext-row-del-btn";
            delBtn.title = "Delete row";
            delBtn.textContent = "×";
            delBtn.addEventListener("click", async (e) => {
              e.stopPropagation();
              const payload = Object.assign({}, editCfg.context || {}, { row: rowIdx + 1 });
              await runTableMutation(
                `${editCfg.delete_prefix}${JSON.stringify(payload)}`,
                `Deleting row #${rowIdx + 1}...`
              );
            });
            tdAct.appendChild(delBtn);
          }
          tr.appendChild(tdAct);
        }
        tbody.appendChild(tr);
      });

      if (canAdd) {
        const addTr = document.createElement("tr");
        addTr.className = "ext-add-row";
        const addControls = {};

        const submitNewRow = async () => {
          const payload = Object.assign({}, editCfg.context || {});
          let hasValue = false;
          for (const [f, el] of Object.entries(addControls)) {
            const v = el.value.trim();
            if (v) {
              payload[f] = v;
              if (f !== "username" && f !== "code") hasValue = true;
            }
          }
          if (!hasValue) {
            const firstCtrl = addControls.task || Object.values(addControls)[0];
            if (firstCtrl) firstCtrl.focus();
            setStatus("error", "Enter a value before adding a row.");
            return;
          }
          await runTableMutation(`${editCfg.add_prefix}${JSON.stringify(payload)}`, "Adding row...");
        };

        tbl.columns.forEach((colName, colIdx) => {
          const td = document.createElement("td");
          const field = editCfg.fields?.[colIdx] || "";
          if (!field) {
            td.className = "ext-td-num";
            td.textContent = "+";
          } else {
            const opts = editCfg.options && Array.isArray(editCfg.options[field]) ? editCfg.options[field] : null;
            let ctrl;
            if (opts && opts.length > 0) {
              ctrl = document.createElement("select");
              ctrl.className = "ext-cell-select";
              for (const optVal of opts) {
                const opt = document.createElement("option");
                opt.value = optVal;
                opt.textContent = optVal;
                ctrl.appendChild(opt);
              }
            } else {
              ctrl = document.createElement("input");
              ctrl.type = "text";
              ctrl.className = "ext-cell-input";
              ctrl.placeholder = colName;
              attachInlineTelex(ctrl, getImeMode);
            }
            ctrl.addEventListener("keydown", (e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submitNewRow();
              }
            });
            addControls[field] = ctrl;
            td.appendChild(ctrl);
          }
          addTr.appendChild(td);
        });

        const tdSave = document.createElement("td");
        tdSave.className = "ext-td-act";
        const saveBtn = document.createElement("button");
        saveBtn.type = "button";
        saveBtn.className = "ext-row-add-btn";
        saveBtn.title = "Add row (Enter)";
        saveBtn.textContent = "+";
        saveBtn.addEventListener("click", submitNewRow);
        tdSave.appendChild(saveBtn);
        addTr.appendChild(tdSave);
        tbody.appendChild(addTr);
      }

      tableEl.appendChild(tbody);
      extTableWrapEl.innerHTML = "";
      extTableWrapEl.appendChild(tableEl);
    } else if (res.kind === "list") {
      extCopyBtn.classList.add("hidden");
      extResultListEl.classList.remove("hidden");
      extMetaEl.textContent = `${res.items.length} item${res.items.length === 1 ? "" : "s"}`;
      extResultListEl.innerHTML = "";
      if (res.items.length === 0) {
        extResultListEl.innerHTML = `<div class="cfg-ext-empty">No items returned.</div>`;
        return;
      }
      for (const item of res.items) {
        const row = document.createElement("div");
        row.className = "ext-res-row";
        row.innerHTML = `
          <div class="ext-res-main">
            <div class="ext-res-title">${escapeHtml(item.title)}</div>
            ${item.subtitle ? `<div class="ext-res-sub">${escapeHtml(item.subtitle)}</div>` : ""}
          </div>
          <div class="ext-res-actions">
            ${item.tag ? `<span class="cfg-ext-badge">${escapeHtml(item.tag)}</span>` : ""}
            ${item.copy ? `<button class="mini-btn" type="button" data-act="copy">Copy</button>` : ""}
            ${item.url ? `<button class="mini-btn accent" type="button" data-act="open">Open</button>` : ""}
          </div>
        `;
        row.querySelector('[data-act="copy"]')?.addEventListener("click", async () => {
          const msg = await invoke("copy_plain_text", { text: item.copy });
          setStatus("done", msg);
        });
        row.querySelector('[data-act="open"]')?.addEventListener("click", async () => {
          const msg = await invoke("open_clipboard_url", { url: item.url });
          setStatus("done", msg);
        });
        extResultListEl.appendChild(row);
      }
    } else {
      extDetailEl.classList.remove("hidden");
      extCopyBtn.classList.remove("hidden");
      lastExtText = res.text || "";
      extMetaEl.textContent = "Output";
      extDetailEl.textContent = lastExtText;
    }
  }

  return {
    loadConfig,
    refreshExtensionsList,
    async openSettings() {
      setKeepOpen(true);
      await loadConfig();
      await refreshExtensionsList();
      if (!storeLoadedOnce) {
        refreshExtensionStore(true);
      }
    },
    closeSettings() {
      setKeepOpen(false);
    },
    askAi,
    resetChatSession,
    openWithQuote(text) {
      resetChatSession();
      setQuoteContext(text);
      setTimeout(() => aiChatInput.focus(), 30);
    },
    setAiVisible(visible) {
      if (!visible) stopActiveMatrix();
    },
    openSessionsList() {
      stopActiveMatrix();
      sessions = loadSessionsFromStorage();
      renderSessionsList();
    },
    focusAiInput() {
      if (aiSessionsListEl.classList.contains("hidden")) {
        setTimeout(() => aiChatInput.focus(), 30);
      }
    },
    clearAiContext() {
      setQuoteContext(null);
    },
    renderExtensionResult,
    clearExtensionWebview,
    handleUpdateProgress,
    checkUpdatesInBackground,
    getConfig: () => currentConfig,
  };
}
