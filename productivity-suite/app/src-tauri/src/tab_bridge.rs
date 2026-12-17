//! Localhost HTTP bridge (127.0.0.1:47891) connecting Chrome, Cốc Cốc, Brave, Edge,
//! and Firefox companion extensions to the Productivity Suite with < 2ms tab switching.

use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

pub const BRIDGE_ADDR: &str = "127.0.0.1:47891";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BrowserTab {
    pub browser_id: String,
    pub browser_name: String,
    pub tab_id: i64,
    pub window_id: i64,
    pub title: String,
    pub url: String,
    #[serde(default)]
    pub fav_icon_url: Option<String>,
    #[serde(default)]
    pub active: bool,
    #[serde(default)]
    pub window_active_title: String,
}

#[derive(Debug, Deserialize)]
struct TabsSyncPayload {
    browser_id: String,
    browser_name: String,
    tabs: Vec<IncomingTab>,
}

#[derive(Debug, Deserialize)]
struct IncomingTab {
    id: i64,
    #[serde(rename = "windowId")]
    window_id: i64,
    #[serde(default)]
    title: String,
    #[serde(default)]
    url: String,
    #[serde(rename = "favIconUrl", default)]
    fav_icon_url: Option<String>,
    #[serde(default)]
    active: bool,
    #[serde(rename = "windowActiveTitle", default)]
    window_active_title: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct SwitchTabCommand {
    pub action: &'static str,
    pub tab_id: i64,
    pub window_id: i64,
}

struct BrowserBucket {
    updated_at: u64,
    tabs: Vec<BrowserTab>,
}

#[derive(Default)]
struct BridgeInner {
    buckets: HashMap<String, BrowserBucket>,
    pending_cmds: HashMap<String, VecDeque<SwitchTabCommand>>,
}

#[derive(Clone, Default)]
pub struct TabBridge {
    inner: Arc<(Mutex<BridgeInner>, Condvar)>,
}

fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

impl TabBridge {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn update_browser_tabs(&self, browser_id: String, browser_name: String, tabs: Vec<BrowserTab>) {
        let (lock, _) = &*self.inner;
        if let Ok(mut guard) = lock.lock() {
            guard.buckets.insert(
                browser_id,
                BrowserBucket {
                    updated_at: now_secs(),
                    tabs,
                },
            );
            let _ = browser_name;
        }
    }

    pub fn search_tabs(&self, query: &str, limit: usize) -> Vec<BrowserTab> {
        let (lock, _) = &*self.inner;
        let Ok(guard) = lock.lock() else {
            return Vec::new();
        };
        let now = now_secs();
        let q = query.trim().to_lowercase();
        let terms: Vec<&str> = q.split_whitespace().collect();

        // Sort buckets newest-first so reloaded extension instances win over stale ones
        let mut buckets: Vec<&BrowserBucket> = guard
            .buckets
            .values()
            .filter(|b| now.saturating_sub(b.updated_at) <= 75)
            .collect();
        buckets.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));

        let mut out = Vec::new();
        let mut seen = std::collections::HashSet::new();
        for bucket in buckets {
            for tab in &bucket.tabs {
                let norm_url = tab
                    .url
                    .split('#')
                    .next()
                    .unwrap_or(&tab.url)
                    .trim_end_matches('/');
                // Deduplicate across stale/reloaded browser_ids of the same browser
                let dedup_key = format!(
                    "{}:{}",
                    tab.browser_name.to_lowercase(),
                    norm_url.to_lowercase()
                );
                if !seen.insert(dedup_key) {
                    continue;
                }
                if !terms.is_empty() {
                    let hay = format!(
                        "{} {} {}",
                        tab.title.to_lowercase(),
                        tab.url.to_lowercase(),
                        tab.browser_name.to_lowercase()
                    );
                    if !terms.iter().all(|t| hay.contains(t)) {
                        continue;
                    }
                }
                out.push(tab.clone());
            }
        }
        out.sort_by(|a, b| b.active.cmp(&a.active).then_with(|| a.title.cmp(&b.title)));
        out.truncate(limit);
        out
    }

    pub fn queue_switch(&self, browser_id: &str, tab_id: i64, window_id: i64) {
        let (lock, cvar) = &*self.inner;
        if let Ok(mut guard) = lock.lock() {
            guard
                .pending_cmds
                .entry(browser_id.to_string())
                .or_default()
                .push_back(SwitchTabCommand {
                    action: "focus_tab",
                    tab_id,
                    window_id,
                });
            cvar.notify_all();
        }
    }

    fn wait_next_command(&self, browser_id: &str, timeout: Duration) -> Option<SwitchTabCommand> {
        let (lock, cvar) = &*self.inner;
        let mut guard = lock.lock().ok()?;
        if let Some(cmd) = guard
            .pending_cmds
            .get_mut(browser_id)
            .and_then(|q| q.pop_front())
        {
            return Some(cmd);
        }
        let (mut guard, _) = cvar.wait_timeout(guard, timeout).ok()?;
        guard
            .pending_cmds
            .get_mut(browser_id)
            .and_then(|q| q.pop_front())
    }

    /// Start the localhost HTTP listener on 127.0.0.1:47891 in a background thread.
    pub fn start_server(&self) {
        let bridge = self.clone();
        std::thread::spawn(move || {
            let Ok(listener) = TcpListener::bind(BRIDGE_ADDR) else {
                eprintln!("TabBridge: could not bind {BRIDGE_ADDR}");
                return;
            };
            for stream in listener.incoming().flatten() {
                let b = bridge.clone();
                std::thread::spawn(move || handle_client(stream, b));
            }
        });
    }
}

fn is_allowed_origin(origin: Option<&str>) -> bool {
    let Some(o) = origin else {
        return true;
    };
    let lower = o.trim().to_ascii_lowercase();
    lower.starts_with("chrome-extension://")
        || lower.starts_with("moz-extension://")
        || lower.starts_with("extension://")
        || lower.starts_with("safari-web-extension://")
}

fn handle_client(mut stream: TcpStream, bridge: TabBridge) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
    let mut reader = BufReader::new(match stream.try_clone() {
        Ok(s) => s,
        Err(_) => return,
    });

    let mut request_line = String::new();
    if reader.read_line(&mut request_line).is_err() || request_line.is_empty() {
        return;
    }
    let parts: Vec<&str> = request_line.split_whitespace().collect();
    if parts.len() < 2 {
        return;
    }
    let method = parts[0];
    let target = parts[1];

    let mut content_length: usize = 0;
    let mut origin: Option<String> = None;
    loop {
        let mut line = String::new();
        if reader.read_line(&mut line).is_err() || line.trim().is_empty() {
            break;
        }
        if let Some((k, v)) = line.split_once(':') {
            if k.eq_ignore_ascii_case("Content-Length") {
                content_length = v.trim().parse().unwrap_or(0);
            } else if k.eq_ignore_ascii_case("Origin") {
                origin = Some(v.trim().to_string());
            }
        }
    }

    if !is_allowed_origin(origin.as_deref()) {
        write_http(&mut stream, "403 Forbidden", r#"{"error":"forbidden origin"}"#, None);
        return;
    }
    let allowed_origin = origin.as_deref();

    if method == "OPTIONS" {
        write_http(&mut stream, "204 No Content", "", allowed_origin);
        return;
    }

    if method == "POST" && target == "/tabs" {
        if content_length > 2_000_000 {
            write_http(&mut stream, "413 Payload Too Large", r#"{"ok":false}"#, allowed_origin);
            return;
        }
        let mut body = vec![0u8; content_length];
        if reader.read_exact(&mut body).is_err() {
            return;
        }
        if let Ok(payload) = serde_json::from_slice::<TabsSyncPayload>(&body) {
            let b_id = payload.browser_id.clone();
            let b_name = payload.browser_name.clone();
            let mapped: Vec<BrowserTab> = payload
                .tabs
                .into_iter()
                .filter(|t| !t.url.starts_with("chrome://") && !t.url.starts_with("about:"))
                .map(|t| BrowserTab {
                    browser_id: b_id.clone(),
                    browser_name: b_name.clone(),
                    tab_id: t.id,
                    window_id: t.window_id,
                    title: if t.title.is_empty() { t.url.clone() } else { t.title },
                    url: t.url,
                    fav_icon_url: t.fav_icon_url,
                    active: t.active,
                    window_active_title: t.window_active_title,
                })
                .collect();
            bridge.update_browser_tabs(b_id, b_name, mapped);
            write_http(&mut stream, "200 OK", r#"{"ok":true}"#, allowed_origin);
        } else {
            write_http(&mut stream, "400 Bad Request", r#"{"ok":false}"#, allowed_origin);
        }
        return;
    }

    if method == "GET" && target.starts_with("/next-command") {
        let browser_id = target
            .split_once("browser=")
            .map(|(_, v)| v.split('&').next().unwrap_or(""))
            .unwrap_or("");
        if browser_id.is_empty() {
            write_http(&mut stream, "400 Bad Request", r#"{"error":"missing browser"}"#, allowed_origin);
            return;
        }
        if let Some(cmd) = bridge.wait_next_command(browser_id, Duration::from_secs(15)) {
            let json = serde_json::to_string(&cmd).unwrap_or_else(|_| "{}".to_string());
            write_http(&mut stream, "200 OK", &json, allowed_origin);
        } else {
            write_http(&mut stream, "204 No Content", "", allowed_origin);
        }
        return;
    }

    if method == "GET" && target == "/health" {
        write_http(&mut stream, "200 OK", r#"{"ok":true}"#, allowed_origin);
        return;
    }

    write_http(&mut stream, "404 Not Found", r#"{"error":"not found"}"#, allowed_origin);
}

fn write_http(stream: &mut TcpStream, status: &str, body: &str, allowed_origin: Option<&str>) {
    let cors_header = match allowed_origin {
        Some(origin) => format!(
            "Access-Control-Allow-Origin: {origin}\r\n\
             Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n\
             Access-Control-Allow-Headers: Content-Type\r\n"
        ),
        None => String::new(),
    };
    let resp = format!(
        "HTTP/1.1 {status}\r\n\
         Content-Type: application/json\r\n\
         {cors_header}\
         Content-Length: {}\r\n\
         Connection: close\r\n\r\n{body}",
        body.len()
    );
    let _ = stream.write_all(resp.as_bytes());
    let _ = stream.flush();
}
