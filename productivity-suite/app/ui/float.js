(() => {
  const { invoke } = window.__TAURI__.core;
  const { listen } = window.__TAURI__.event || {};
  const { getCurrentWindow } = window.__TAURI__.window;
  const win = getCurrentWindow();

  const params = new URLSearchParams(window.location.search);
  const extId = params.get("id") || "";
  const shellEl = document.querySelector(".pip-shell");

  function applySurface(opts = {}) {
    if (typeof opts.transparent === "boolean") {
      document.body.classList.toggle("pip-transparent", opts.transparent);
      if (opts.transparent && shellEl) {
        shellEl.style.background = "";
      }
    }
    if (typeof opts.border === "boolean") {
      document.body.classList.toggle("pip-no-border", !opts.border);
    }
    if (typeof opts.background === "string" && shellEl) {
      const bg = opts.background.trim();
      if (!bg || bg === "transparent" || bg === "none") {
        document.body.classList.add("pip-transparent");
        shellEl.style.background = "";
      } else {
        document.body.classList.remove("pip-transparent");
        shellEl.style.background = bg;
      }
    }
  }

  applySurface({
    transparent: params.get("transparent") === "1",
    border: params.get("border") !== "0",
    background: params.get("bg") || undefined,
  });

  const frameEl = document.getElementById("pip-frame");
  const dragStripEl = document.getElementById("pip-drag-strip");
  const dragBtnEl = document.getElementById("pip-drag-btn");
  const pinBtnEl = document.getElementById("pip-pin-btn");
  const closeBtnEl = document.getElementById("pip-close-btn");
  const resizeGripEl = document.getElementById("pip-resize-grip");
  const toastEl = document.getElementById("pip-toast");
  const errorEl = document.getElementById("pip-error");

  let toastTimer = null;
  let alwaysOnTop = true;
  const bridgeToken = `ps_float_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

  function showToast(msg, state = "done") {
    if (!toastEl || !msg) return;
    toastEl.textContent = String(msg);
    toastEl.classList.toggle("error", state === "error");
    toastEl.classList.add("visible");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("visible");
    }, 2200);
  }

  document.documentElement.addEventListener("mouseenter", () => {
    document.body.classList.add("pip-hovered");
  });
  document.documentElement.addEventListener("mouseleave", () => {
    document.body.classList.remove("pip-hovered");
  });

  function bindStartDrag(el) {
    if (!el) return;
    el.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      win.startDragging().catch(() => {});
    });
  }

  bindStartDrag(dragStripEl);
  bindStartDrag(dragBtnEl);

  if (resizeGripEl) {
    resizeGripEl.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      win.startResizeDragging("SouthEast").catch(() => {});
    });
  }

  if (pinBtnEl) {
    win.isAlwaysOnTop()
      .then((val) => {
        alwaysOnTop = Boolean(val);
        pinBtnEl.classList.toggle("active", alwaysOnTop);
      })
      .catch(() => {});

    pinBtnEl.addEventListener("click", async () => {
      alwaysOnTop = !alwaysOnTop;
      try {
        await win.setAlwaysOnTop(alwaysOnTop);
        pinBtnEl.classList.toggle("active", alwaysOnTop);
        showToast(alwaysOnTop ? "Pinned on top" : "Unpinned");
      } catch (err) {
        alwaysOnTop = !alwaysOnTop;
        showToast(String(err), "error");
      }
    });
  }

  if (closeBtnEl) {
    closeBtnEl.addEventListener("click", () => {
      win.close().catch(() => {});
    });
  }

  function buildWebviewSrcdoc(rawHtml, token) {
    const closeScript = "</" + "script>";
    const chevronSvg =
      "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23a1a1aa' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")";
    const bridge = `<style id="ps-theme-vars">:root{color-scheme:dark;--ps-bg:transparent;--ps-surface:rgba(255,255,255,0.045);--ps-surface-2:rgba(255,255,255,0.08);--ps-border:rgba(255,255,255,0.11);--ps-text:#f4f4f5;--ps-muted:#a1a1aa;--ps-dim:#71717a;--ps-ok:#34d399;--ps-error:#f87171;}*{box-sizing:border-box;}html,body{margin:0;padding:0;background:transparent;color:var(--ps-text);font-family:Inter,-apple-system,BlinkMacSystemFont,sans-serif;font-size:13px;}select{appearance:none!important;-webkit-appearance:none!important;background-color:rgba(22,24,30,0.88)!important;background-image:${chevronSvg}!important;background-repeat:no-repeat!important;background-position:right 7px center!important;background-size:12px 12px!important;padding-right:24px!important;color:var(--ps-text)!important;border:1px solid var(--ps-border);border-radius:6px;cursor:pointer;}select:hover{border-color:rgba(255,255,255,0.24);background-color:rgba(32,34,42,0.95)!important;}select:focus{outline:none;border-color:rgba(244,244,245,0.45);}select option{background-color:#18191e;color:#f4f4f5;}input[type="number"]::-webkit-inner-spin-button,input[type="number"]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0;}input[type="number"]{-moz-appearance:textfield;appearance:textfield;}::-webkit-scrollbar{width:5px;height:5px;}::-webkit-scrollbar-thumb{background:rgba(255,255,255,0.16);border-radius:99px;}</style><script>(function(){const TOKEN=${JSON.stringify(token)};let seq=0;const pending=new Map();const eventListeners=new Map();window.addEventListener("message",function(e){const d=e.data;if(!d)return;if(d.__ps_event===TOKEN){const set=eventListeners.get(d.event);if(set){set.forEach(function(fn){try{fn(d.payload);}catch(_){}});}return;}if(d.__ps_reply!==TOKEN)return;const p=pending.get(d.id);if(!p)return;pending.delete(d.id);if(d.ok)p.resolve(d.result);else p.reject(new Error(d.error||"Bridge error"));});function call(method,args){return new Promise(function(resolve,reject){const id=++seq;pending.set(id,{resolve,reject});window.parent.postMessage({__ps_bridge:TOKEN,id,method,args},"*");});}function onEvent(ev,fn){if(typeof fn!=="function")return function(){};if(!eventListeners.has(ev))eventListeners.set(ev,new Set());eventListeners.get(ev).add(fn);return function(){const s=eventListeners.get(ev);if(s)s.delete(fn);};}window.ps={isFloating:true,run:function(query){return call("run",{query:query==null?"":String(query)});},askAi:function(prompt,context){return call("askAi",{prompt:String(prompt||""),context:context==null?null:String(context)});},copy:function(text){return call("copy",{text:String(text||"")});},openUrl:function(url){return call("openUrl",{url:String(url||"")});},toast:function(message,state){return call("toast",{message:String(message||""),state:state||"done"});},setMeta:function(text){return call("setMeta",{text:String(text||"")});},pickFiles:function(opts){const o=opts||{};return call("pickFiles",{multiple:Boolean(o.multiple),title:o.title==null?null:String(o.title),extensions:Array.isArray(o.extensions)?o.extensions.map(String):null});},pickFolder:function(opts){const o=opts||{};return call("pickFolder",{title:o.title==null?null:String(o.title)});},setSurface:function(opts){return call("setSurface",opts||{});},close:function(){return call("close",{});},core:{evaluateHeartbeat:function(force){return call("core.evaluateHeartbeat",{force:Boolean(force)});},saveNudgeLog:function(nudgeId,generatedMessage,availableActions,meta){const m=meta||{};return call("core.saveNudgeLog",{nudgeId:String(nudgeId||""),generatedMessage:String(generatedMessage||""),availableActions:Array.isArray(availableActions)?availableActions:[],ruleCode:m.ruleCode||null,entityType:m.entityType||null,entityId:m.entityId||null,score:m.score==null?null:Number(m.score)});},getNudgeLogs:function(opts){return call("core.getNudgeLogs",opts||{});},markNudgeRead:function(nudgeId){return call("core.markNudgeRead",{nudgeId:String(nudgeId||"")});},ingestParsedChat:function(payload){return call("core.ingestParsedChat",{payload:payload});},executeNudgeAction:function(payload){return call("core.executeNudgeAction",{payload:payload});},listProjects:function(opts){return call("core.listProjects",opts||{});},listTasks:function(opts){return call("core.listTasks",opts||{});},listBacklog:function(opts){return call("core.listBacklog",opts||{});},listMissedReqs:function(opts){return call("core.listMissedReqs",opts||{});},getKpiSummary:function(opts){return call("core.getKpiSummary",opts||{});},getDbPath:function(){return call("core.getDbPath",{});},onNudgeTriggered:function(fn){return onEvent("core:nudge_triggered",fn);}}};})();${closeScript}`;
    const src = String(rawHtml || "");
    if (/<\/head>/i.test(src)) {
      return src.replace(/<\/head>/i, bridge + "</head>");
    }
    if (/<body[^>]*>/i.test(src)) {
      return src.replace(/<body[^>]*>/i, (m) => bridge + m);
    }
    return `<!doctype html><html><head><meta charset="utf-8"/>${bridge}</head><body>${src}</body></html>`;
  }

  window.addEventListener("message", async (event) => {
    if (!frameEl || event.source !== frameEl.contentWindow) return;
    const msg = event.data;
    if (!msg || msg.__ps_bridge !== bridgeToken) return;

    const reply = (ok, payload) => {
      try {
        frameEl.contentWindow?.postMessage(
          ok
            ? { __ps_reply: bridgeToken, id: msg.id, ok: true, result: payload }
            : { __ps_reply: bridgeToken, id: msg.id, ok: false, error: String(payload) },
          "*"
        );
      } catch {
        // ignore if unloaded
      }
    };

    try {
      const { method, args = {} } = msg;
      if (method === "run") {
        const res = await invoke("run_user_extension", {
          id: extId,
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
        showToast("Asking AI...");
        const res = await invoke("ask_ai_byok", {
          prompt: args.prompt || "",
          context: args.context || null,
          history: [],
        });
        showToast(`AI replied (${res.model})`);
        reply(true, res);
      } else if (method === "copy") {
        const res = await invoke("copy_plain_text", { text: args.text || "" });
        showToast(res || "Copied");
        reply(true, res);
      } else if (method === "openUrl") {
        const res = await invoke("open_clipboard_url", { url: args.url || "" });
        showToast(res || "Opened");
        reply(true, res);
      } else if (method === "toast") {
        showToast(args.message || "", args.state || "done");
        reply(true, true);
      } else if (method === "setMeta") {
        reply(true, true);
      } else if (method === "pickFiles") {
        const paths = await invoke("ps_pick_files", {
          multiple: Boolean(args.multiple),
          title: args.title || null,
          extensions: Array.isArray(args.extensions) ? args.extensions : null,
        });
        frameEl.focus();
        reply(true, paths);
      } else if (method === "pickFolder") {
        const folder = await invoke("ps_pick_folder", {
          title: args.title || null,
        });
        frameEl.focus();
        reply(true, folder);
      } else if (method === "setSurface") {
        applySurface(args || {});
        reply(true, true);
      } else if (method === "close") {
        await win.close();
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

  async function boot() {
    if (!extId) {
      errorEl.textContent = "Missing extension id.";
      errorEl.classList.add("visible");
      return;
    }
    try {
      const res = await invoke("run_user_extension", { id: extId, query: "" });
      if (res.kind !== "webview" || typeof res.html !== "string") {
        throw new Error("Extension does not provide a webview UI.");
      }
      frameEl.srcdoc = buildWebviewSrcdoc(res.html, bridgeToken);
    } catch (err) {
      errorEl.textContent = String(err);
      errorEl.classList.add("visible");
    }
  }

  if (listen) {
    listen("core:nudge_triggered", (ev) => {
      try {
        frameEl?.contentWindow?.postMessage(
          { __ps_event: bridgeToken, event: "core:nudge_triggered", payload: ev.payload },
          "*"
        );
      } catch {
        // ignore if unloaded
      }
    }).catch(() => {});
  }

  boot();
})();
