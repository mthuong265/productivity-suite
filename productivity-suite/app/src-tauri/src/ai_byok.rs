//! Lightweight BYOK (Bring Your Own Key) AI Agent with Extensible Tool-Calling.
//! Works with Gemini, OpenAI, OpenRouter, Ollama local, and custom OpenAI-compatible endpoints.
//! Zero extra Rust crates: uses `curl` + `serde_json` via `spawn_blocking`.

use crate::app_config::AppConfig;
use crate::extensions;
use crate::notion_sync;
use crate::sticky_notes::StickyStore;
use core_history::HistoryStore;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::io::Write;
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex};
use std::time::Instant;
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Deserialize)]
pub struct ChatMessageInput {
    pub role: String,
    pub content: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct AiResponse {
    pub answer: String,
    pub model: String,
    pub elapsed_ms: u64,
    pub actions: Vec<String>,
    pub navigate_to: Option<String>,
}

pub struct AiToolContext {
    pub app: AppHandle,
    pub sticky: Arc<Mutex<StickyStore>>,
    pub history: Arc<Mutex<HistoryStore>>,
}

fn chat_completions_url(base_url: &str) -> String {
    let trimmed = base_url.trim().trim_end_matches('/');
    if trimmed.ends_with("/chat/completions") {
        trimmed.to_string()
    } else {
        format!("{trimmed}/chat/completions")
    }
}

fn truncate_chars(s: &str, max_chars: usize) -> String {
    if s.chars().count() <= max_chars {
        return s.to_string();
    }
    let mut out: String = s.chars().take(max_chars).collect();
    out.push_str("\n...[truncated]");
    out
}

fn extension_matches_prompt(e: &extensions::UserExtension, prompt_lower: &str) -> bool {
    if prompt_lower.is_empty() {
        return false;
    }
    let id_l = e.id.to_lowercase();
    let title_l = e.title.to_lowercase();
    let kw_l = e.keyword.to_lowercase();
    if prompt_lower.contains(&id_l)
        || (!kw_l.is_empty() && prompt_lower.contains(&kw_l))
        || title_l
            .split(|c: char| !c.is_alphanumeric())
            .any(|w| w.len() >= 3 && prompt_lower.contains(w))
    {
        return true;
    }
    if id_l.contains("kpi") || id_l.contains("task") {
        return [
            "task", "kpi", "log", "họp", "hop", "est", "act", "project",
            "dự án", "du an", "sprint", "backlog", "code", "ipms", "sheet",
            "cập nhật", "cap nhat", "ghi đi", "ghi task", "sửa task", "xóa task",
            "bảng", "extension", "dgn-", "def-", "dsc-", "dpl-",
        ]
            .iter()
            .any(|k| prompt_lower.contains(k));
    }
    if id_l.contains("pet") || title_l.contains("mochi") {
        return ["mochi", "pet", "nuôi", "nuoi", "cho ăn", "gacha", "tu tiên", "travel", "du lịch", "focus"]
            .iter()
            .any(|k| prompt_lower.contains(k));
    }
    if id_l.contains("kanban") {
        return ["kanban", "todo", "doing", "done", "board"]
            .iter()
            .any(|k| prompt_lower.contains(k));
    }
    if id_l.contains("converter") {
        return ["convert", "compress", "nén", "nen", "pdf", "docx", "png", "webp", "svg"]
            .iter()
            .any(|k| prompt_lower.contains(k));
    }
    false
}

/// Extensible Tool Registry: built-in Productivity Suite capabilities + dynamically discovered User Extensions.
fn build_tool_definitions() -> Value {
    build_tool_definitions_for_prompt("")
}

fn build_tool_definitions_for_prompt(prompt_hint: &str) -> Value {
    let ext_list = extensions::list_extensions();
    let prompt_lower = prompt_hint.to_lowercase();
    let ext_desc = if ext_list.is_empty() {
        "Run a user extension script by id.".to_string()
    } else {
        let catalog: Vec<String> = ext_list
            .iter()
            .take(15)
            .map(|e| {
                let mut s = format!("{} ({})", e.id, e.title);
                if !e.description.is_empty() {
                    let short_desc = truncate_chars(&e.description, 160);
                    s.push_str(&format!(": {short_desc}"));
                }
                if !e.ai_hint.is_empty() && extension_matches_prompt(e, &prompt_lower) {
                    s.push_str(&format!(" | Usage: {}", e.ai_hint));
                }
                s
            })
            .collect();
        format!(
            "Run a user-installed extension script. Available extensions:\n- {}",
            catalog.join("\n- ")
        )
    };

    json!([
        {
            "type": "function",
            "function": {
                "name": "create_sticky_note",
                "description": "Create a new Sticky Note with an optional timed system notification reminder (supports Markdown headings #, bullets -, checkboxes - [ ] and #hashtags). Use remind_in_minutes for relative times like 'in 30 minutes' or remind_at_hhmm for clock times like '16:30'.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "content": { "type": "string", "description": "Full Markdown content of the note. Use '- [ ] ' for todo items and '#tag' for tags." },
                        "color": { "type": "string", "enum": ["amber", "mint", "violet", "rose", "sky", "slate"], "description": "Optional pastel card color." },
                        "pinned": { "type": "boolean", "description": "Whether to pin this note to the top." },
                        "remind_in_minutes": { "type": "integer", "minimum": 1, "maximum": 43200, "description": "Trigger a critical OS floating notification after N minutes from now (e.g. 30 for '30 minutes from now')." },
                        "remind_at_hhmm": { "type": "string", "description": "Trigger a critical OS floating notification at local clock time HH:MM today (or tomorrow if already passed), e.g. '15:30'." }
                    },
                    "required": ["content"]
                }
            }
        },
        {
            "type": "function",
            "function": {
                "name": "list_sticky_notes",
                "description": "List or search existing Sticky Notes to answer questions about user's notes or pending tasks.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "query": { "type": "string", "description": "Optional search filter or #hashtag. Leave empty to list all notes." }
                    }
                }
            }
        },
        {
            "type": "function",
            "function": {
                "name": "set_daily_reminder",
                "description": "Enable, disable, or change the time of the end-of-day critical system notification reminder.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "enabled": { "type": "boolean" },
                        "hour": { "type": "integer", "minimum": 0, "maximum": 23 },
                        "minute": { "type": "integer", "minimum": 0, "maximum": 59 }
                    },
                    "required": ["enabled", "hour", "minute"]
                }
            }
        },
        {
            "type": "function",
            "function": {
                "name": "sync_notion_notes",
                "description": "Run an immediate 2-way sync between local Sticky Notes and the connected Notion Database.",
                "parameters": { "type": "object", "properties": {} }
            }
        },
        {
            "type": "function",
            "function": {
                "name": "search_clipboard_history",
                "description": "Search recent text items saved in the user's Clipboard History.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "query": { "type": "string", "description": "Optional search keyword." }
                    }
                }
            }
        },
        {
            "type": "function",
            "function": {
                "name": "copy_to_clipboard",
                "description": "Copy plain text directly into the system clipboard for the user.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "text": { "type": "string", "description": "Text to copy to clipboard." }
                    },
                    "required": ["text"]
                }
            }
        },
        {
            "type": "function",
            "function": {
                "name": "open_app_view",
                "description": "Navigate the Productivity Suite window to a specific built-in view.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "view": { "type": "string", "enum": ["sticky", "history", "scratchpad", "translate", "drop", "settings"] }
                    },
                    "required": ["view"]
                }
            }
        },
        {
            "type": "function",
            "function": {
                "name": "web_search",
                "description": "Search the live web using DuckDuckGo for up-to-date information, news, prices, weather, software versions, documentation, or facts you are unsure about. Returns top web results with titles, URLs, and snippets.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "query": { "type": "string", "description": "Concise search query keywords." }
                    },
                    "required": ["query"]
                }
            }
        },
        {
            "type": "function",
            "function": {
                "name": "run_user_extension",
                "description": ext_desc,
                "parameters": {
                    "type": "object",
                    "properties": {
                        "extension_id": { "type": "string", "description": "The extension id, e.g. 'ext:01-uuid.sh'." },
                        "query": { "type": "string", "description": "Optional argument passed to the extension." }
                    },
                    "required": ["extension_id"]
                }
            }
        }
    ])
}

fn resolve_hhmm_to_unix_secs(hhmm: &str) -> Option<u64> {
    let mut parts = hhmm.trim().split(':');
    let h: u32 = parts.next()?.parse().ok()?;
    let m: u32 = parts.next()?.parse().ok()?;
    if h > 23 || m > 59 {
        return None;
    }
    let out = Command::new("date")
        .args(["-d", &format!("{h:02}:{m:02}"), "+%s"])
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let mut ts: u64 = String::from_utf8_lossy(&out.stdout).trim().parse().ok()?;
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    // If that HH:MM already passed today, schedule for tomorrow
    if ts <= now {
        ts += 86400;
    }
    Some(ts)
}

fn format_local_hhmm(unix_secs: u64) -> String {
    Command::new("date")
        .args(["-d", &format!("@{unix_secs}"), "+%H:%M"])
        .output()
        .ok()
        .filter(|o| o.status.success())
        .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| format!("{unix_secs}"))
}

fn url_encode_query(s: &str) -> String {
    let mut out = String::with_capacity(s.len() * 2);
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char);
            }
            b' ' => out.push('+'),
            _ => out.push_str(&format!("%{:02X}", b)),
        }
    }
    out
}

fn percent_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%'
            && i + 2 < bytes.len()
            && bytes[i + 1].is_ascii_hexdigit()
            && bytes[i + 2].is_ascii_hexdigit()
        {
            if let Ok(val) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(val);
                i += 3;
                continue;
            }
        }
        if bytes[i] == b'+' {
            out.push(b' ');
        } else {
            out.push(bytes[i]);
        }
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn decode_numeric_entities(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some(amp) = rest.find("&#") {
        out.push_str(&rest[..amp]);
        let after = &rest[amp + 2..];
        if let Some(semi) = after.find(';').filter(|&idx| idx <= 8) {
            let code = &after[..semi];
            let parsed = if let Some(hex) = code.strip_prefix('x').or_else(|| code.strip_prefix('X')) {
                u32::from_str_radix(hex, 16).ok()
            } else {
                code.parse::<u32>().ok()
            };
            if let Some(ch) = parsed.and_then(char::from_u32) {
                out.push(ch);
                rest = &after[semi + 1..];
                continue;
            }
        }
        out.push_str("&#");
        rest = after;
    }
    out.push_str(rest);
    out
}

fn strip_html_and_decode(input: &str) -> String {
    let mut no_tags = String::with_capacity(input.len());
    let mut in_tag = false;
    for ch in input.chars() {
        match ch {
            '<' => in_tag = true,
            '>' => in_tag = false,
            _ if !in_tag => no_tags.push(ch),
            _ => {}
        }
    }
    let decoded = decode_numeric_entities(&no_tags)
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&apos;", "'")
        .replace("&#x27;", "'")
        .replace("&#39;", "'")
        .replace("&nbsp;", " ")
        .replace("&ndash;", "-")
        .replace("&mdash;", "—")
        .replace("&rsquo;", "'")
        .replace("&lsquo;", "'")
        .replace("&rdquo;", "\"")
        .replace("&ldquo;", "\"")
        .replace("&hellip;", "...");
    decoded.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn parse_ddg_html_results(html: &str, max_items: usize) -> Vec<Value> {
    let mut results = Vec::new();
    let mut cursor = 0usize;

    while results.len() < max_items {
        let Some(rel_pos) = html[cursor..].find("class=\"result__a\"") else {
            break;
        };
        let marker = cursor + rel_pos;
        // Find opening `<a ` before `class="result__a"`
        let a_start = html[..marker].rfind("<a ").unwrap_or(marker);
        let Some(tag_end_rel) = html[marker..].find('>') else {
            break;
        };
        let tag_end = marker + tag_end_rel;
        let Some(a_close_rel) = html[tag_end..].find("</a>") else {
            break;
        };
        let a_close = tag_end + a_close_rel;

        // Extract href="..."
        let tag_slice = &html[a_start..tag_end];
        let raw_href = tag_slice
            .find("href=\"")
            .and_then(|hp| {
                let s = &tag_slice[hp + 6..];
                s.find('"').map(|e| &s[..e])
            })
            .unwrap_or("");
        let url = if let Some(u_idx) = raw_href.find("uddg=") {
            let rest = &raw_href[u_idx + 5..];
            let end = rest.find('&').unwrap_or(rest.len());
            percent_decode(&rest[..end])
        } else if raw_href.starts_with("//") {
            format!("https:{raw_href}")
        } else {
            raw_href.to_string()
        };

        let title = strip_html_and_decode(&html[tag_end + 1..a_close]);

        // Look ahead within next ~1600 bytes for `result__snippet` (UTF-8 char-boundary safe!)
        let mut look_end = (a_close + 1600).min(html.len());
        while look_end > a_close && !html.is_char_boundary(look_end) {
            look_end -= 1;
        }
        let snippet = html[a_close..look_end]
            .find("result__snippet")
            .and_then(|sp| {
                let s_after = &html[a_close + sp..look_end];
                let gt = s_after.find('>')?;
                let inner = &s_after[gt + 1..];
                let end = inner.find("</a>").or_else(|| inner.find("</div>"))?;
                Some(strip_html_and_decode(&inner[..end]))
            })
            .unwrap_or_default();

        if !title.is_empty() && !url.is_empty() {
            results.push(json!({
                "title": title,
                "url": url,
                "snippet": snippet
            }));
        }
        cursor = a_close + 4;
    }

    results
}

fn run_web_search(query: &str) -> Result<Vec<Value>, String> {
    let q = query.trim();
    if q.is_empty() {
        return Err("Empty web search query.".to_string());
    }
    let encoded = url_encode_query(q);

    // 1. Primary: DuckDuckGo lightweight HTML search (no API key, no JS needed)
    let ddg_url = format!("https://html.duckduckgo.com/html/?q={encoded}");
    if let Ok(out) = Command::new("curl")
        .args([
            "-sSL",
            "--max-time",
            "10",
            "-A",
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
            "-H",
            "Accept-Language: vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
            &ddg_url,
        ])
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .output()
    {
        if out.status.success() {
            let html = String::from_utf8_lossy(&out.stdout);
            let parsed = parse_ddg_html_results(&html, 6);
            if !parsed.is_empty() {
                return Ok(parsed);
            }
        }
    }

    // 2. Fallback: DuckDuckGo Instant Answer JSON API
    let mut fallback = Vec::new();
    let ia_url = format!(
        "https://api.duckduckgo.com/?q={encoded}&format=json&no_html=1&skip_disambig=1"
    );
    if let Ok(out) = Command::new("curl")
        .args(["-sSL", "--max-time", "8", &ia_url])
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .output()
    {
        if let Ok(v) = serde_json::from_slice::<Value>(&out.stdout) {
            if let Some(abs) = v.get("AbstractText").and_then(|s| s.as_str()).filter(|s| !s.is_empty()) {
                fallback.push(json!({
                    "title": v.get("Heading").and_then(|s| s.as_str()).unwrap_or(q),
                    "url": v.get("AbstractURL").and_then(|s| s.as_str()).unwrap_or(""),
                    "snippet": abs
                }));
            }
            if let Some(topics) = v.get("RelatedTopics").and_then(|a| a.as_array()) {
                for t in topics.iter().take(5) {
                    if let Some(txt) = t.get("Text").and_then(|s| s.as_str()) {
                        fallback.push(json!({
                            "title": txt.chars().take(72).collect::<String>(),
                            "url": t.get("FirstURL").and_then(|s| s.as_str()).unwrap_or(""),
                            "snippet": txt
                        }));
                    }
                }
            }
        }
    }

    // 3. Fallback: Wikipedia Search API
    if fallback.is_empty() {
        let wiki_url = format!(
            "https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch={encoded}&format=json&srlimit=5"
        );
        if let Ok(out) = Command::new("curl")
            .args(["-sSL", "--max-time", "8", &wiki_url])
            .stdin(Stdio::null())
            .stderr(Stdio::null())
            .output()
        {
            if let Ok(v) = serde_json::from_slice::<Value>(&out.stdout) {
                if let Some(arr) = v
                    .get("query")
                    .and_then(|q| q.get("search"))
                    .and_then(|s| s.as_array())
                {
                    for item in arr.iter().take(5) {
                        let title = item.get("title").and_then(|s| s.as_str()).unwrap_or("");
                        let snip = strip_html_and_decode(
                            item.get("snippet").and_then(|s| s.as_str()).unwrap_or(""),
                        );
                        if !title.is_empty() {
                            fallback.push(json!({
                                "title": title,
                                "url": format!("https://en.wikipedia.org/wiki/{}", title.replace(' ', "_")),
                                "snippet": snip
                            }));
                        }
                    }
                }
            }
        }
    }

    if fallback.is_empty() {
        Err("No web search results found (check internet/proxy).".to_string())
    } else {
        Ok(fallback)
    }
}

fn execute_tool_call(
    name: &str,
    args: &Value,
    ctx: &AiToolContext,
    actions_log: &mut Vec<String>,
    navigate_to: &mut Option<String>,
) -> String {
    match name {
        "create_sticky_note" => {
            let content = args
                .get("content")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            if content.is_empty() {
                return "Error: content is empty.".to_string();
            }
            let color = args
                .get("color")
                .and_then(|v| v.as_str())
                .unwrap_or("amber")
                .to_string();
            let pinned = args
                .get("pinned")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);

            let now_secs = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_secs())
                .unwrap_or(0);
            let remind_at: Option<u64> = args
                .get("remind_in_minutes")
                .and_then(|v| v.as_u64())
                .filter(|&mins| mins > 0)
                .map(|mins| now_secs + mins * 60)
                .or_else(|| {
                    args.get("remind_at_hhmm")
                        .and_then(|v| v.as_str())
                        .and_then(resolve_hhmm_to_unix_secs)
                });

            match ctx.sticky.lock() {
                Ok(mut store) => {
                    let note = store.upsert(None, content.clone(), color, pinned, Some(remind_at));
                    drop(store);
                    notion_sync::spawn_background_push(Arc::clone(&ctx.sticky), note.id.clone());
                    let _ = ctx.app.emit("sticky-updated", ());
                    let preview: String = content.lines().next().unwrap_or("Note").chars().take(42).collect();
                    if let Some(ts) = remind_at {
                        let hhmm = format_local_hhmm(ts);
                        actions_log.push(format!("Created Note + Reminder {hhmm}: {preview}"));
                        json!({ "ok": true, "id": note.id, "preview": preview, "remind_at_local": hhmm }).to_string()
                    } else {
                        actions_log.push(format!("Created Sticky Note: {preview}"));
                        json!({ "ok": true, "id": note.id, "preview": preview }).to_string()
                    }
                }
                Err(_) => "Error: failed to lock sticky store.".to_string(),
            }
        }
        "list_sticky_notes" => {
            let query = args.get("query").and_then(|v| v.as_str()).unwrap_or("");
            match ctx.sticky.lock() {
                Ok(store) => {
                    let notes = store.list(query);
                    let items: Vec<Value> = notes
                        .into_iter()
                        .take(20)
                        .map(|n| json!({ "id": n.id, "pinned": n.pinned, "color": n.color, "content": n.content }))
                        .collect();
                    actions_log.push(format!("Read {} Sticky Note(s)", items.len()));
                    json!({ "count": items.len(), "notes": items }).to_string()
                }
                Err(_) => "Error: failed to lock sticky store.".to_string(),
            }
        }
        "set_daily_reminder" => {
            let enabled = args.get("enabled").and_then(|v| v.as_bool()).unwrap_or(true);
            let hour = args.get("hour").and_then(|v| v.as_u64()).unwrap_or(17).min(23) as u8;
            let minute = args.get("minute").and_then(|v| v.as_u64()).unwrap_or(30).min(59) as u8;
            match ctx.sticky.lock() {
                Ok(mut store) => {
                    store.save_reminder(enabled, hour, minute);
                    let label = if enabled {
                        format!("Reminder set for {:02}:{:02}", hour, minute)
                    } else {
                        "Daily reminder disabled".to_string()
                    };
                    actions_log.push(label.clone());
                    json!({ "ok": true, "message": label }).to_string()
                }
                Err(_) => "Error: failed to lock sticky store.".to_string(),
            }
        }
        "sync_notion_notes" => match notion_sync::sync_all(&ctx.sticky) {
            Ok(summary) => {
                let _ = ctx.app.emit("sticky-updated", ());
                let msg = format!(
                    "Notion synced (↑{} ↓{})",
                    summary.pushed, summary.pulled
                );
                actions_log.push(msg.clone());
                json!({ "ok": true, "message": msg }).to_string()
            }
            Err(e) => json!({ "ok": false, "error": e }).to_string(),
        },
        "search_clipboard_history" => {
            let query = args.get("query").and_then(|v| v.as_str()).unwrap_or("");
            match ctx.history.lock() {
                Ok(store) => {
                    let items: Vec<Value> = store
                        .list(query)
                        .into_iter()
                        .filter(|i| i.image_path.is_none())
                        .take(12)
                        .map(|i| {
                            let snippet: String = i.plain.chars().take(240).collect();
                            json!({ "id": i.id, "pinned": i.pinned, "text": snippet })
                        })
                        .collect();
                    actions_log.push(format!("Searched Clipboard ({} items)", items.len()));
                    json!({ "count": items.len(), "items": items }).to_string()
                }
                Err(_) => "Error: failed to lock clipboard history.".to_string(),
            }
        }
        "copy_to_clipboard" => {
            let text = args.get("text").and_then(|v| v.as_str()).unwrap_or("");
            if text.is_empty() {
                return "Error: empty text.".to_string();
            }
            let _ = core_clipboard::write_rich_html(text, text);
            actions_log.push("Copied result to clipboard".to_string());
            json!({ "ok": true }).to_string()
        }
        "open_app_view" => {
            let view = args.get("view").and_then(|v| v.as_str()).unwrap_or("");
            if matches!(view, "sticky" | "history" | "scratchpad" | "translate" | "drop" | "settings") {
                *navigate_to = Some(view.to_string());
                actions_log.push(format!("Open view: {view}"));
                json!({ "ok": true, "view": view }).to_string()
            } else {
                json!({ "ok": false, "error": "Unsupported view" }).to_string()
            }
        }
        "web_search" => {
            let query = args.get("query").and_then(|v| v.as_str()).unwrap_or("").trim();
            match run_web_search(query) {
                Ok(items) => {
                    let short_q: String = if query.chars().count() > 48 {
                        format!("{}…", query.chars().take(48).collect::<String>())
                    } else {
                        query.to_string()
                    };
                    actions_log.push(format!("Web Search: {short_q}"));
                    let mut summary = format!("Web search results for \"{query}\":\n");
                    for (idx, item) in items.iter().enumerate() {
                        let title = item.get("title").and_then(|v| v.as_str()).unwrap_or("");
                        let snippet = item.get("snippet").and_then(|v| v.as_str()).unwrap_or("");
                        let url = item.get("url").and_then(|v| v.as_str()).unwrap_or("");
                        summary.push_str(&format!("{}. {}\n", idx + 1, title));
                        if !snippet.is_empty() {
                            summary.push_str(&format!("   {}\n", snippet));
                        }
                        if !url.is_empty() {
                            summary.push_str(&format!("   Source: {}\n", url));
                        }
                    }
                    summary.push_str(
                        "\nInstruction: Synthesize these results into a clear, natural, easy-to-read answer in the same language as the user's question (e.g. natural Vietnamese if asked in Vietnamese). Do NOT dump raw search results, raw JSON, or walls of raw URLs. Present the key facts smoothly and mention 1-2 short source names only if helpful."
                    );
                    summary
                }
                Err(e) => format!("Web search failed: {e}. Explain this briefly in natural language."),
            }
        }
        "run_user_extension" => {
            let ext_id = args.get("extension_id").and_then(|v| v.as_str()).unwrap_or("");
            let query = args.get("query").and_then(|v| v.as_str()).unwrap_or("");
            let clip = core_clipboard::read_clipboard().map(|c| c.plain).unwrap_or_default();
            match extensions::run_extension(ext_id, query, &clip) {
                Ok(res) => {
                    actions_log.push(format!("Ran extension: {}", res.title));
                    if let Some(tbl) = res.table {
                        let total_rows = tbl.rows.len();
                        let rows_capped: Vec<_> = tbl.rows.into_iter().take(30).collect();
                        json!({
                            "ok": true,
                            "kind": "table",
                            "title": res.title,
                            "summary": tbl.summary,
                            "columns": tbl.columns,
                            "total_rows": total_rows,
                            "rows": rows_capped,
                            "text": truncate_chars(&res.text, 4000)
                        })
                        .to_string()
                    } else {
                        let items_capped: Vec<_> = res.items.into_iter().take(25).collect();
                        json!({
                            "ok": true,
                            "kind": res.kind,
                            "text": truncate_chars(&res.text, 4000),
                            "items": items_capped
                        })
                        .to_string()
                    }
                }
                Err(e) => json!({ "ok": false, "error": e }).to_string(),
            }
        }
        _ => json!({ "ok": false, "error": format!("Unknown tool: {name}") }).to_string(),
    }
}

fn call_llm(cfg: &AppConfig, payload: &Value) -> Result<Value, String> {
    let url = chat_completions_url(&cfg.ai_base_url);
    let mut owned_payload: Option<Value> = None;
    let is_nvidia_nemotron = cfg.ai_base_url.to_lowercase().contains("integrate.api.nvidia.com")
        && cfg.ai_model.to_lowercase().contains("nemotron");
    if is_nvidia_nemotron && payload.get("chat_template_kwargs").is_none() {
        let mut p = payload.clone();
        p["chat_template_kwargs"] = json!({ "enable_thinking": false });
        owned_payload = Some(p);
    }
    let body_payload = owned_payload.as_ref().unwrap_or(payload);

    let mut cmd = Command::new("curl");
    cmd.args([
        "-sS",
        "--connect-timeout",
        "10",
        "--max-time",
        "90",
        "-X",
        "POST",
        "-H",
        "Content-Type: application/json",
    ]);
    if !cfg.ai_api_key.trim().is_empty() {
        cmd.args(["-H", &format!("Authorization: Bearer {}", cfg.ai_api_key.trim())]);
    }
    if cfg.ai_base_url.contains("openrouter.ai") {
        cmd.args(["-H", "HTTP-Referer: https://productivity-suite.local"]);
        cmd.args(["-H", "X-Title: Productivity Suite"]);
    }
    cmd.args(["--data-binary", "@-", &url])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Failed to invoke curl for AI request: {e}"))?;

    if let Some(mut stdin) = child.stdin.take() {
        let bytes = serde_json::to_vec(body_payload).map_err(|e| format!("JSON encode error: {e}"))?;
        let _ = stdin.write_all(&bytes);
    }

    let output = child
        .wait_with_output()
        .map_err(|e| format!("AI request failed: {e}"))?;

    if !output.status.success() {
        let err = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(if err.is_empty() {
            "Network error while contacting AI endpoint.".to_string()
        } else {
            format!("Network error: {err}")
        });
    }

    let parsed: Value = serde_json::from_slice(&output.stdout).map_err(|e| {
        let preview = String::from_utf8_lossy(&output.stdout);
        let short: String = preview.chars().take(180).collect();
        format!("Invalid JSON from AI endpoint ({e}): {short}")
    })?;

    if let Some(err_obj) = parsed.get("error") {
        let msg = err_obj
            .get("message")
            .and_then(|v| v.as_str())
            .or_else(|| err_obj.as_str())
            .unwrap_or("Unknown AI API error");
        return Err(format!("AI API error: {msg}"));
    }

    Ok(parsed)
}

fn looks_like_unexecuted_action(user_prompt: &str, assistant_reply: &str) -> bool {
    let u = user_prompt.to_lowercase();
    let a = assistant_reply.to_lowercase();
    let user_requested_write = [
        "log task",
        "thêm task",
        "them task",
        "ghi task",
        "sửa task",
        "sua task",
        "cập nhật task",
        "cap nhat task",
        "xóa task",
        "xoa task",
        "ghi đi",
        "ghi di",
        "cập nhật đi",
        "log hộ",
        "log ho",
        "add task",
        "update task",
        "delete task",
    ]
    .iter()
    .any(|k| u.contains(k));
    let assistant_claimed_write = [
        "đã log",
        "đã thêm",
        "đã cập nhật",
        "đã ghi",
        "đã sửa",
        "đã xóa",
        "task #",
        "bảng kpi",
        "added to",
        "logged task",
        "updated task",
    ]
    .iter()
    .any(|k| a.contains(k));
    user_requested_write || assistant_claimed_write
}

fn strip_think_blocks(s: &str) -> String {
    let mut out = s.to_string();
    while let Some(start) = out.find("<think>") {
        if let Some(end_rel) = out[start..].find("</think>") {
            let end = start + end_rel + "</think>".len();
            out.replace_range(start..end, "");
        } else {
            // Unclosed <think> block: strip from <think> to end
            out.truncate(start);
            break;
        }
    }
    out.trim().to_string()
}

fn extract_message_text(msg: &Value) -> Option<String> {
    if let Some(content) = msg.get("content") {
        if let Some(s) = content.as_str() {
            let cleaned = strip_think_blocks(s);
            if !cleaned.is_empty() {
                return Some(cleaned);
            }
        } else if let Some(parts) = content.as_array() {
            let joined: String = parts
                .iter()
                .filter_map(|p| {
                    p.get("text")
                        .and_then(|t| t.as_str())
                        .or_else(|| p.as_str())
                })
                .collect::<Vec<_>>()
                .join("\n");
            let cleaned = strip_think_blocks(&joined);
            if !cleaned.is_empty() {
                return Some(cleaned);
            }
        }
    }
    None
}

fn synthesize_from_tool_outputs(
    cfg: &AppConfig,
    model: &str,
    user_content: &str,
    tool_outputs: &[String],
) -> Option<String> {
    if tool_outputs.is_empty() {
        return None;
    }
    let combined = tool_outputs.join("\n\n");
    let synth_payload = json!({
        "model": model,
        "messages": [
            {
                "role": "system",
                "content": "You are a concise, accurate productivity assistant. Answer the user's question directly in clear, natural conversational language matching the user's language (Vietnamese if asked in Vietnamese). Synthesize the provided tool data smoothly — never dump raw JSON or raw URLs."
            },
            {
                "role": "user",
                "content": format!("User request:\n{user_content}\n\nRetrieved data:\n{combined}\n\nWrite a clear, natural answer to the user's request.")
            }
        ],
        "temperature": 0.3
    });
    let parsed = call_llm(cfg, &synth_payload).ok()?;
    let msg = parsed
        .get("choices")
        .and_then(|c| c.as_array())
        .and_then(|a| a.first())
        .and_then(|f| f.get("message"))?;
    extract_message_text(msg)
}

pub fn ask_ai(
    cfg: &AppConfig,
    prompt: &str,
    context: Option<&str>,
    history: Option<&[ChatMessageInput]>,
    tool_ctx: Option<&AiToolContext>,
) -> Result<AiResponse, String> {
    let base = cfg.ai_base_url.trim();
    if base.is_empty() {
        return Err("AI Base URL is not configured. Open Settings (Ctrl+,) to set up AI BYOK.".to_string());
    }
    let is_local_ollama = base.contains("127.0.0.1") || base.contains("localhost");
    if cfg.ai_api_key.trim().is_empty() && !is_local_ollama {
        return Err("AI API Key is missing. Open Settings (Ctrl+,) to enter your BYOK API key.".to_string());
    }
    let model = if cfg.ai_model.trim().is_empty() {
        "gpt-4o-mini"
    } else {
        cfg.ai_model.trim()
    };

    let user_content = match context.map(|s| s.trim()).filter(|s| !s.is_empty()) {
        Some(ctx) => format!(
            "Quoted text selected by the user:\n\"\"\"\n{ctx}\n\"\"\"\n\nUser request:\n{}",
            prompt.trim()
        ),
        None => prompt.trim().to_string(),
    };
    if user_content.is_empty() {
        return Err("Please enter a prompt for AI.".to_string());
    }

    let base_sys = if cfg.ai_system_prompt.trim().is_empty() {
        "You are a concise, accurate productivity assistant."
    } else {
        cfg.ai_system_prompt.trim()
    };
    let today_ddmmyyyy = Command::new("date")
        .arg("+%d/%m/%Y")
        .output()
        .ok()
        .filter(|o| o.status.success())
        .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
        .unwrap_or_default();
    let date_ctx = if today_ddmmyyyy.is_empty() {
        String::new()
    } else {
        format!(" Today's local date is {today_ddmmyyyy} (DD/MM/YYYY).")
    };
    let system_prompt = if tool_ctx.is_some() {
        format!(
            "{base_sys} You can directly operate Productivity Suite using the provided tools (web_search via DuckDuckGo for live web info, create/list sticky notes with reminders, set daily reminder, sync Notion, search clipboard, copy text, open views, run user extensions). Use web_search whenever the user asks for recent news, prices, weather, versions, or facts needing live web lookup. Always answer concisely in clear, natural language matching the user's language (never dump raw JSON, raw search snippets, long raw URLs, or walls of rules). CRITICAL RULES: (1) When asked to log, add, update, delete, or correct a task/note/action, call the tool IMMEDIATELY in this turn — do NOT ask for confirmation unless critical information is truly ambiguous. (2) NEVER claim you created, updated, or deleted anything unless you actually invoked the tool in THIS turn and got ok=true. (3) If the user corrects a previous task/entry (e.g. 'không phải X mà là Y'), immediately update the existing item via tool instead of replying with text only.{date_ctx}"
        )
    } else {
        format!("{base_sys}{date_ctx}")
    };

    let started = Instant::now();
    let mut messages = vec![json!({ "role": "system", "content": system_prompt })];
    let mut prompt_for_hints = user_content.clone();
    if let Some(prev) = history {
        let start_idx = prev.len().saturating_sub(8);
        for m in &prev[start_idx..] {
            let r = if m.role == "assistant" { "assistant" } else { "user" };
            let c = m.content.trim();
            if !c.is_empty() {
                messages.push(json!({ "role": r, "content": c }));
                // Include all turns in the active window so follow-ups like
                // "cập nhật lại nhé" or "chưa thấy đổi" keep the active extension's ai_hint.
                prompt_for_hints.push(' ');
                prompt_for_hints.push_str(c);
            }
        }
    }
    messages.push(json!({ "role": "user", "content": user_content }));

    let tools = tool_ctx.map(|_| build_tool_definitions_for_prompt(&prompt_for_hints));
    let mut actions_log: Vec<String> = Vec::new();
    let mut tool_outputs: Vec<String> = Vec::new();
    let mut navigate_to: Option<String> = None;
    let mut use_tools = tools.is_some();
    let mut force_tool_once = false;

    for round in 0..3 {
        let mut payload = json!({
            "model": model,
            "messages": messages,
            "temperature": 0.3
        });
        // Disable tool-calling on the final round so the model always writes a natural-language summary
        if use_tools && round < 2 {
            if let Some(t) = &tools {
                payload["tools"] = t.clone();
                payload["tool_choice"] = if force_tool_once {
                    force_tool_once = false;
                    json!("required")
                } else {
                    json!("auto")
                };
            }
        }

        let parsed = match call_llm(cfg, &payload) {
            Ok(v) => v,
            Err(e) if use_tools && e.to_lowercase().contains("tool") => {
                // Graceful fallback for models that don't support OpenAI tool-calling
                use_tools = false;
                continue;
            }
            Err(e) => return Err(e),
        };

        let used_model = parsed
            .get("model")
            .and_then(|v| v.as_str())
            .unwrap_or(model)
            .to_string();

        let msg = parsed
            .get("choices")
            .and_then(|c| c.as_array())
            .and_then(|a| a.first())
            .and_then(|f| f.get("message"))
            .cloned()
            .ok_or_else(|| "AI endpoint returned no message.".to_string())?;

        let tool_calls = msg
            .get("tool_calls")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default();

        if !tool_calls.is_empty() {
            if let Some(tctx) = tool_ctx {
                // Push a clean OpenAI-spec assistant message (strip provider-specific fields
                // like reasoning_content / refusal that can confuse tool-result turns)
                messages.push(json!({
                    "role": "assistant",
                    "content": msg.get("content").and_then(|v| v.as_str()).unwrap_or(""),
                    "tool_calls": tool_calls
                }));
                for tc in &tool_calls {
                    let tc_id = tc.get("id").and_then(|v| v.as_str()).unwrap_or("call_1");
                    let fn_obj = tc.get("function");
                    let fn_name = fn_obj
                        .and_then(|f| f.get("name"))
                        .and_then(|v| v.as_str())
                        .unwrap_or("");
                    let raw_args = fn_obj
                        .and_then(|f| f.get("arguments"))
                        .and_then(|v| v.as_str())
                        .unwrap_or("{}");
                    let parsed_args: Value =
                        serde_json::from_str(raw_args).unwrap_or_else(|_| json!({}));

                    let result_str = execute_tool_call(
                        fn_name,
                        &parsed_args,
                        tctx,
                        &mut actions_log,
                        &mut navigate_to,
                    );
                    tool_outputs.push(result_str.clone());
                    messages.push(json!({
                        "role": "tool",
                        "tool_call_id": tc_id,
                        "name": fn_name,
                        "content": result_str
                    }));
                }
                continue;
            }
        }

        let answer = extract_message_text(&msg)
            .or_else(|| synthesize_from_tool_outputs(cfg, &used_model, &user_content, &tool_outputs))
            .unwrap_or_else(|| {
                if !actions_log.is_empty() {
                    format!("Done: {}", actions_log.join(" · "))
                } else {
                    "(Empty response)".to_string()
                }
            });

        if round == 0
            && use_tools
            && actions_log.is_empty()
            && looks_like_unexecuted_action(&user_content, &answer)
        {
            // Model replied with text claiming/ignoring a write action without calling any tool.
            // Force a real tool call on the next round instead of trusting a hallucinated reply.
            messages.push(json!({
                "role": "system",
                "content": "VERIFICATION FAILED: You did NOT invoke any tool in this turn. Do NOT reply with text pretending a task was logged or updated. You MUST call the appropriate tool (e.g. run_user_extension) RIGHT NOW to execute the user's request."
            }));
            force_tool_once = true;
            continue;
        }

        return Ok(AiResponse {
            answer,
            model: used_model,
            elapsed_ms: started.elapsed().as_millis() as u64,
            actions: actions_log,
            navigate_to,
        });
    }

    let fallback_answer = synthesize_from_tool_outputs(cfg, model, &user_content, &tool_outputs)
        .unwrap_or_else(|| {
            if actions_log.is_empty() {
                "Completed.".to_string()
            } else {
                format!("Done: {}", actions_log.join(" · "))
            }
        });

    Ok(AiResponse {
        answer: fallback_answer,
        model: model.to_string(),
        elapsed_ms: started.elapsed().as_millis() as u64,
        actions: actions_log,
        navigate_to,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_chat_completions_url() {
        assert_eq!(
            chat_completions_url("https://api.openai.com/v1/"),
            "https://api.openai.com/v1/chat/completions"
        );
        assert_eq!(
            chat_completions_url("https://generativelanguage.googleapis.com/v1beta/openai"),
            "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
        );
        assert_eq!(
            chat_completions_url("http://127.0.0.1:11434/v1/chat/completions"),
            "http://127.0.0.1:11434/v1/chat/completions"
        );
    }

    #[test]
    fn builds_extensible_tool_schema() {
        let tools = build_tool_definitions();
        let arr = tools.as_array().unwrap();
        assert!(arr.len() >= 9);
        assert_eq!(arr[0]["function"]["name"], "create_sticky_note");
        assert!(arr.iter().any(|t| t["function"]["name"] == "web_search"));
        assert!(arr.iter().any(|t| t["function"]["name"] == "run_user_extension"));
    }

    #[test]
    fn detects_unexecuted_action_claim() {
        assert!(looks_like_unexecuted_action(
            "Ngày 23 log task: Hỗ trợ điều chỉnh Background",
            "Đã log task ngày 23/12/2026 (task #12)."
        ));
        assert!(looks_like_unexecuted_action(
            "Không phải bổ sung giao diện mà là tổ chức design library",
            "Đã cập nhật task #12 thành công."
        ));
        assert!(!looks_like_unexecuted_action(
            "Hôm nay thời tiết thế nào?",
            "Trời hôm nay nắng nhẹ."
        ));
    }

    #[test]
    fn truncates_text_utf8_safely() {
        let s = "Xin chào thế giới tiếng Việt";
        let out = truncate_chars(s, 8);
        assert!(out.starts_with("Xin chào"));
        assert!(out.ends_with("[truncated]"));
        assert_eq!(truncate_chars("short", 10), "short");
    }

    #[test]
    fn parses_ddg_html_snippet() {
        let sample = r#"<a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fdocs&amp;rut=1">Example <b>Docs</b></a><a class="result__snippet">Fast &amp; clean guide.</a>"#;
        let res = parse_ddg_html_results(sample, 5);
        assert_eq!(res.len(), 1);
        assert_eq!(res[0]["title"], "Example Docs");
        assert_eq!(res[0]["url"], "https://example.com/docs");
        assert_eq!(res[0]["snippet"], "Fast & clean guide.");
    }

    #[test]
    fn extracts_message_text_variants() {
        let plain = json!({ "content": "<think>internal</think>\nTổng thống Mỹ hiện tại là Donald Trump." });
        assert_eq!(
            extract_message_text(&plain).as_deref(),
            Some("Tổng thống Mỹ hiện tại là Donald Trump.")
        );
        let parts = json!({ "content": [{ "type": "text", "text": "Hello" }, { "type": "text", "text": "World" }] });
        assert_eq!(extract_message_text(&parts).as_deref(), Some("Hello\nWorld"));
        let empty = json!({ "content": null });
        assert_eq!(extract_message_text(&empty), None);
    }

    #[test]
    fn parses_ddg_html_with_vietnamese_utf8_across_1600_boundary() {
        let pad = "ề".repeat(600); // 1800 bytes of 3-byte Vietnamese UTF-8 chars
        let sample = format!(
            r#"<a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fvi.example.com%2F%E1%BB%81">Mớm cung là gì</a><a class="result__snippet">Giải thích về mớm cung.</a>{pad}"#
        );
        let res = parse_ddg_html_results(&sample, 5);
        assert_eq!(res.len(), 1);
        assert_eq!(res[0]["title"], "Mớm cung là gì");
        assert_eq!(res[0]["snippet"], "Giải thích về mớm cung.");
        // Also ensure percent_decode never panics on non-ASCII after '%'
        assert_eq!(percent_decode("100%ề"), "100%ề");
    }
}
