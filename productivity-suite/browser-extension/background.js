/**
 * Universal WebExtension background script (MV3 Chromium + Firefox).
 * Event-driven tab sync + resilient long-poll tab switching via 127.0.0.1:47891.
 */

const api = globalThis.browser || globalThis.chrome;
const BRIDGE = "http://127.0.0.1:47891";

function detectBrowserName() {
  const brands = (navigator.userAgentData?.brands || [])
    .map((b) => (b.brand || "").toLowerCase())
    .join(" ");
  const ua = (navigator.userAgent || "").toLowerCase();

  if (brands.includes("coc") || ua.includes("coc_coc") || ua.includes("coccoc")) return "Coc Coc";
  if (ua.includes("firefox/")) return "Firefox";
  if (brands.includes("edge") || ua.includes("edg/")) return "Edge";
  if (brands.includes("opera") || ua.includes("opr/")) return "Opera";
  if (brands.includes("vivaldi") || ua.includes("vivaldi/")) return "Vivaldi";
  if (brands.includes("brave") || navigator.brave) return "Brave";
  if (ua.includes("chrome/")) return "Chrome";
  return "Browser";
}

async function getBrowserId() {
  const stored = await api.storage.local.get("ps_browser_id");
  if (stored?.ps_browser_id) return stored.ps_browser_id;
  const id = `${detectBrowserName().toLowerCase().replace(/\s+/g, "-")}-${Math.random().toString(36).slice(2, 8)}`;
  await api.storage.local.set({ ps_browser_id: id });
  return id;
}

let syncTimer = null;

function scheduleSync() {
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTabs().catch(() => {});
  }, 150);
}

function isIgnoredUrl(url) {
  if (!url) return true;
  return (
    url.startsWith("chrome://") ||
    url.startsWith("chrome-extension://") ||
    url.startsWith("coccoc://") ||
    url.startsWith("edge://") ||
    url.startsWith("brave://") ||
    url.startsWith("about:") ||
    url.startsWith("moz-extension://") ||
    url.startsWith("devtools://")
  );
}

async function syncTabs() {
  const browserId = await getBrowserId();
  const browserName = detectBrowserName();

  // Strictly inspect windows via windows.getAll({ populate: true }) so standalone
  // PWA windows (type === "app" or "popup") are ALWAYS excluded on Chrome, Coc Coc,
  // Brave, Edge, and Firefox — they are handled once by Open Windows instead.
  const windows = await api.windows.getAll({ populate: true });
  const seenUrls = new Set();
  const deduped = [];

  for (const win of windows) {
    if (win.type !== "normal") continue;
    const tabs = win.tabs || [];
    const activeTab = tabs.find((t) => t.active);
    const windowActiveTitle = activeTab?.title || "";

    for (const t of tabs) {
      const url = t.url || "";
      if (isIgnoredUrl(url)) continue;
      const normUrl = url.replace(/#.*$/, "");
      if (seenUrls.has(normUrl)) continue;
      seenUrls.add(normUrl);
      deduped.push({
        id: t.id,
        windowId: t.windowId,
        title: t.title || "",
        url,
        favIconUrl: t.favIconUrl || null,
        active: Boolean(t.active),
        windowActiveTitle,
      });
    }
  }

  const payload = {
    browser_id: browserId,
    browser_name: browserName,
    tabs: deduped,
  };

  await fetch(`${BRIDGE}/tabs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

let polling = false;

async function pollCommandsLoop() {
  if (polling) return;
  polling = true;
  try {
    const browserId = await getBrowserId();
    while (true) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 20000);
      try {
        const res = await fetch(
          `${BRIDGE}/next-command?browser=${encodeURIComponent(browserId)}`,
          { signal: controller.signal }
        );
        clearTimeout(timeoutId);
        if (res.status === 200) {
          const cmd = await res.json();
          if (cmd?.action === "focus_tab" && typeof cmd.tab_id === "number") {
            if (typeof cmd.window_id === "number") {
              try {
                const winInfo = await api.windows.get(cmd.window_id);
                const updateOpts = { focused: true };
                if (winInfo?.state === "minimized") updateOpts.state = "normal";
                await api.windows.update(cmd.window_id, updateOpts);
              } catch {
                await api.windows.update(cmd.window_id, { focused: true }).catch(() => {});
              }
            }
            await api.tabs.update(cmd.tab_id, { active: true });
            // Refresh tab metadata so windowActiveTitle stays accurate
            scheduleSync();
          }
        } else if (res.status !== 204) {
          await new Promise((r) => setTimeout(r, 1500));
        }
      } catch {
        clearTimeout(timeoutId);
        // App not running yet or timeout after sleep; retry immediately
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  } finally {
    polling = false;
  }
}

function boot() {
  syncTabs().catch(() => {});
  pollCommandsLoop().catch(() => {});
  if (api.alarms) {
    api.alarms.create("ps-keepalive", { periodInMinutes: 0.5 });
  }
}

api.runtime.onInstalled.addListener(boot);
api.runtime.onStartup.addListener(boot);
if (api.alarms) {
  api.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === "ps-keepalive") {
      syncTabs().catch(() => {});
      pollCommandsLoop().catch(() => {});
    }
  });
}

api.tabs.onCreated.addListener(scheduleSync);
api.tabs.onRemoved.addListener(scheduleSync);
api.tabs.onActivated.addListener(scheduleSync);
api.tabs.onUpdated.addListener((_id, changeInfo) => {
  if (changeInfo.title || changeInfo.url || changeInfo.status === "complete") {
    scheduleSync();
  }
});
if (api.windows?.onCreated) api.windows.onCreated.addListener(scheduleSync);
if (api.windows?.onRemoved) api.windows.onRemoved.addListener(scheduleSync);

boot();
