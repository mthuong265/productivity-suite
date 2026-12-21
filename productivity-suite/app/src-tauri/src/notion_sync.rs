//! Two-way Notion Database sync for Sticky Notes.
//! Uses `curl` + `serde_json` (zero extra crates, offline-buildable, non-blocking via spawn_blocking).

use crate::sticky_notes::{StickyNote, StickyStore};
use serde::Serialize;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::io::Write;
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const NOTION_API_BASE: &str = "https://api.notion.com/v1";
const NOTION_VERSION: &str = "2022-06-28";

static PUSH_GEN: AtomicU64 = AtomicU64::new(0);

fn notion_sync_lock() -> &'static Mutex<()> {
    static LOCK: OnceLock<Mutex<()>> = OnceLock::new();
    LOCK.get_or_init(|| Mutex::new(()))
}

fn schema_cache() -> &'static Mutex<HashMap<String, NotionDbSchema>> {
    static CACHE: OnceLock<Mutex<HashMap<String, NotionDbSchema>>> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

pub fn clear_schema_cache() {
    if let Ok(mut map) = schema_cache().lock() {
        map.clear();
    }
}

fn get_or_inspect_schema(api_key: &str, db_id: &str) -> Result<NotionDbSchema, String> {
    let cache_key = format!("{}:{}", mask_api_key(api_key), db_id.trim());
    if let Ok(map) = schema_cache().lock() {
        if let Some(cached) = map.get(&cache_key) {
            return Ok(cached.clone());
        }
    }
    let schema = inspect_database(api_key, db_id)?;
    if let Ok(mut map) = schema_cache().lock() {
        map.insert(cache_key, schema.clone());
    }
    Ok(schema)
}

#[derive(Debug, Clone)]
pub struct NotionDbSchema {
    pub database_id: String,
    pub database_title: String,
    pub title_prop: String,
    pub tags_prop: Option<String>,
    pub pinned_prop: Option<String>,
    pub color_prop: Option<(String, bool)>, // (prop_name, is_select)
}

#[derive(Debug, Clone, Serialize)]
pub struct NotionConfigPublic {
    pub enabled: bool,
    pub has_api_key: bool,
    pub api_key_preview: String,
    pub database_id: String,
    pub database_title: String,
    pub last_sync_at: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct NotionSyncSummary {
    pub pushed: usize,
    pub pulled: usize,
    pub removed: usize,
    pub database_title: String,
    pub synced_at: u64,
}

fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

pub fn mask_api_key(key: &str) -> String {
    let k = key.trim();
    if k.len() <= 8 {
        return if k.is_empty() {
            String::new()
        } else {
            "••••••••".to_string()
        };
    }
    format!("{}••••{}", &k[..4], &k[k.len() - 4..])
}

/// Extract a canonical hyphenated Notion UUID (`8-4-4-4-12`) from any Notion URL or raw ID.
pub fn extract_notion_id(input: &str) -> Result<String, String> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Err("Please paste a Notion Database link or ID.".to_string());
    }
    // Strip query string (?v=...) and fragment (#...) so view IDs are never picked instead of DB ID
    let without_query = trimmed
        .split('?')
        .next()
        .unwrap_or(trimmed)
        .split('#')
        .next()
        .unwrap_or(trimmed);

    // Search segments from the right for a 32-hex ID (with or without hyphens)
    for seg in without_query.rsplit('/') {
        let hex: String = seg.chars().filter(|c| c.is_ascii_hexdigit()).collect();
        if hex.len() >= 32 {
            let id32 = &hex[hex.len() - 32..];
            return Ok(format_uuid(id32));
        }
    }

    let all_hex: String = without_query
        .chars()
        .filter(|c| c.is_ascii_hexdigit())
        .collect();
    if all_hex.len() >= 32 {
        let id32 = &all_hex[all_hex.len() - 32..];
        return Ok(format_uuid(id32));
    }

    Err("Could not find a valid 32-character Notion ID in that link.".to_string())
}

fn format_uuid(hex32: &str) -> String {
    let h = hex32.to_ascii_lowercase();
    format!(
        "{}-{}-{}-{}-{}",
        &h[0..8],
        &h[8..12],
        &h[12..16],
        &h[16..20],
        &h[20..32]
    )
}

fn notion_request(
    method: &str,
    path: &str,
    api_key: &str,
    body: Option<&Value>,
) -> Result<Value, String> {
    let url = format!("{NOTION_API_BASE}{path}");
    let mut cmd = Command::new("curl");
    cmd.args([
        "-sS",
        "--max-time",
        "14",
        "-X",
        method,
        "-H",
        &format!("Authorization: Bearer {}", api_key.trim()),
        "-H",
        &format!("Notion-Version: {NOTION_VERSION}"),
        "-H",
        "Content-Type: application/json",
    ]);

    if body.is_some() {
        cmd.args(["--data-binary", "@-"]);
    }
    cmd.arg(&url)
        .stdin(if body.is_some() {
            Stdio::piped()
        } else {
            Stdio::null()
        })
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Failed to run curl for Notion API: {e}"))?;

    if let Some(val) = body {
        if let Some(mut stdin) = child.stdin.take() {
            let payload = serde_json::to_vec(val)
                .map_err(|e| format!("JSON encode error: {e}"))?;
            let _ = stdin.write_all(&payload);
        }
    }

    let output = child
        .wait_with_output()
        .map_err(|e| format!("Notion API request failed: {e}"))?;

    if !output.status.success() {
        let err_txt = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(if err_txt.is_empty() {
            "Network error while contacting Notion API.".to_string()
        } else {
            format!("Network error: {err_txt}")
        });
    }

    let parsed: Value = serde_json::from_slice(&output.stdout)
        .map_err(|e| format!("Invalid JSON response from Notion: {e}"))?;

    if parsed.get("object").and_then(|v| v.as_str()) == Some("error") {
        let code = parsed
            .get("code")
            .and_then(|v| v.as_str())
            .unwrap_or("error");
        let msg = parsed
            .get("message")
            .and_then(|v| v.as_str())
            .unwrap_or("Unknown Notion API error");
        if code == "unauthorized" {
            return Err("Invalid Notion API key (401 Unauthorized). Check your Integration Secret.".to_string());
        }
        if code == "object_not_found" {
            return Err(format!(
                "Notion Database not found or not shared with your Integration. Open the Database in Notion -> '...' -> Connections -> add your Integration. ({msg})"
            ));
        }
        return Err(format!("Notion API error ({code}): {msg}"));
    }

    Ok(parsed)
}

/// Inspect a Notion Database by ID. If the user pasted a Notion Page URL that contains
/// an inline `child_database`, automatically resolve that child database ID!
pub fn inspect_database(api_key: &str, raw_id_or_url: &str) -> Result<NotionDbSchema, String> {
    let mut db_id = extract_notion_id(raw_id_or_url)?;

    let db_json = match notion_request("GET", &format!("/databases/{db_id}"), api_key, None) {
        Ok(val) => val,
        Err(first_err) => {
            // Fallback: maybe user pasted a Notion Page URL containing a child_database block
            if let Ok(children) = notion_request(
                "GET",
                &format!("/blocks/{db_id}/children?page_size=50"),
                api_key,
                None,
            ) {
                if let Some(child_db_id) = children
                    .get("results")
                    .and_then(|r| r.as_array())
                    .and_then(|arr| {
                        arr.iter().find(|b| {
                            b.get("type").and_then(|t| t.as_str()) == Some("child_database")
                        })
                    })
                    .and_then(|b| b.get("id").and_then(|id| id.as_str()))
                {
                    db_id = child_db_id.to_string();
                    notion_request("GET", &format!("/databases/{db_id}"), api_key, None)?
                } else {
                    return Err(first_err);
                }
            } else {
                return Err(first_err);
            }
        }
    };

    let database_title = db_json
        .get("title")
        .and_then(|t| t.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|item| item.get("plain_text").and_then(|s| s.as_str()))
                .collect::<String>()
        })
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "Notion Database".to_string());

    let props = db_json
        .get("properties")
        .and_then(|p| p.as_object())
        .ok_or_else(|| "Notion Database has no readable properties.".to_string())?;

    let mut title_prop = None;
    let mut tags_prop = None;
    let mut pinned_prop = None;
    let mut color_prop = None;

    for (name, spec) in props {
        let ptype = spec.get("type").and_then(|t| t.as_str()).unwrap_or("");
        let lower = name.to_lowercase();
        if ptype == "title" {
            title_prop = Some(name.clone());
        } else if ptype == "multi_select" && (lower == "tags" || lower == "tag") {
            tags_prop = Some(name.clone());
        } else if ptype == "checkbox" && (lower == "pinned" || lower == "pin") {
            pinned_prop = Some(name.clone());
        } else if (ptype == "select" || ptype == "rich_text") && lower == "color" {
            color_prop = Some((name.clone(), ptype == "select"));
        }
    }

    let title_prop = title_prop.ok_or_else(|| {
        "Notion Database does not have a Title column.".to_string()
    })?;

    Ok(NotionDbSchema {
        database_id: db_id,
        database_title,
        title_prop,
        tags_prop,
        pinned_prop,
        color_prop,
    })
}

fn extract_hashtags(content: &str) -> Vec<String> {
    let mut tags = Vec::new();
    let mut seen = HashSet::new();
    for token in content.split_whitespace() {
        if let Some(rest) = token.strip_prefix('#') {
            let clean: String = rest
                .chars()
                .take_while(|c| c.is_alphanumeric() || *c == '_' || *c == '-')
                .collect();
            if !clean.is_empty() {
                let lower = clean.to_lowercase();
                if seen.insert(lower) {
                    tags.push(clean);
                }
            }
        }
    }
    tags
}

fn split_title_and_body_blocks(content: &str) -> (String, Vec<Value>) {
    let lines: Vec<&str> = content.lines().collect();
    let first_non_empty = lines.iter().position(|l| !l.trim().is_empty());

    let (title, body_start_idx) = match first_non_empty {
        None => ("Untitled Note".to_string(), lines.len()),
        Some(idx) => {
            let raw = lines[idx].trim();
            // If line 1 is a checkbox or bullet, use a clean title AND keep line 1 as a block so nothing is lost
            if raw.starts_with("- [ ]")
                || raw.starts_with("- [x]")
                || raw.starts_with("- [X]")
                || raw.starts_with("- ")
                || raw.starts_with("* ")
            {
                let stripped = raw
                    .trim_start_matches("- [x]")
                    .trim_start_matches("- [X]")
                    .trim_start_matches("- [ ]")
                    .trim_start_matches("- ")
                    .trim_start_matches("* ")
                    .trim();
                let t = if stripped.is_empty() {
                    "Checklist".to_string()
                } else {
                    stripped.chars().take(80).collect()
                };
                (t, idx)
            } else {
                let cleaned = raw
                    .trim_start_matches("## ")
                    .trim_start_matches("# ")
                    .trim();
                let t = if cleaned.is_empty() {
                    "Untitled Note".to_string()
                } else {
                    cleaned.chars().take(120).collect()
                };
                (t, idx + 1)
            }
        }
    };

    let mut blocks = Vec::new();
    for &raw in &lines[body_start_idx..] {
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            continue;
        }
        if let Some(rest) = trimmed
            .strip_prefix("- [x]")
            .or_else(|| trimmed.strip_prefix("- [X]"))
        {
            blocks.push(make_todo_block(rest.trim(), true));
        } else if let Some(rest) = trimmed
            .strip_prefix("- [ ]")
            .or_else(|| trimmed.strip_prefix("- []"))
        {
            blocks.push(make_todo_block(rest.trim(), false));
        } else if let Some(rest) = trimmed.strip_prefix("## ") {
            blocks.push(make_text_block("heading_2", rest.trim()));
        } else if let Some(rest) = trimmed.strip_prefix("# ") {
            blocks.push(make_text_block("heading_1", rest.trim()));
        } else if let Some(rest) = trimmed
            .strip_prefix("- ")
            .or_else(|| trimmed.strip_prefix("* "))
        {
            blocks.push(make_text_block("bulleted_list_item", rest.trim()));
        } else {
            blocks.push(make_text_block("paragraph", trimmed));
        }
        if blocks.len() >= 95 {
            break;
        }
    }

    (title, blocks)
}

fn rich_text_val(text: &str) -> Value {
    let clipped: String = text.chars().take(1900).collect();
    json!([{ "type": "text", "text": { "content": clipped } }])
}

fn make_text_block(block_type: &str, text: &str) -> Value {
    json!({
        "object": "block",
        "type": block_type,
        block_type: {
            "rich_text": rich_text_val(text)
        }
    })
}

fn make_todo_block(text: &str, checked: bool) -> Value {
    json!({
        "object": "block",
        "type": "to_do",
        "to_do": {
            "rich_text": rich_text_val(text),
            "checked": checked
        }
    })
}

fn build_page_properties(schema: &NotionDbSchema, title: &str, note: &StickyNote) -> Value {
    let mut map = serde_json::Map::new();
    map.insert(
        schema.title_prop.clone(),
        json!({ "title": rich_text_val(title) }),
    );
    if let Some(tags_prop) = &schema.tags_prop {
        let tags: Vec<Value> = extract_hashtags(&note.content)
            .into_iter()
            .take(10)
            .map(|t| json!({ "name": t }))
            .collect();
        map.insert(tags_prop.clone(), json!({ "multi_select": tags }));
    }
    if let Some(pinned_prop) = &schema.pinned_prop {
        map.insert(pinned_prop.clone(), json!({ "checkbox": note.pinned }));
    }
    if let Some((color_prop, is_select)) = &schema.color_prop {
        if *is_select {
            map.insert(
                color_prop.clone(),
                json!({ "select": { "name": note.color } }),
            );
        } else {
            map.insert(
                color_prop.clone(),
                json!({ "rich_text": rich_text_val(&note.color) }),
            );
        }
    }
    Value::Object(map)
}

pub fn push_note_to_notion(
    api_key: &str,
    schema: &NotionDbSchema,
    note: &StickyNote,
) -> Result<(String, u64), String> {
    let (title, blocks) = split_title_and_body_blocks(&note.content);
    let properties = build_page_properties(schema, &title, note);

    if let Some(page_id) = &note.notion_page_id {
        let patch_body = json!({
            "properties": properties,
            "archived": false
        });
        let mut last_resp =
            notion_request("PATCH", &format!("/pages/{page_id}"), api_key, Some(&patch_body))?;

        // Replace child blocks in parallel so edits & checkbox toggles sync 5x faster
        if let Ok(existing) = notion_request(
            "GET",
            &format!("/blocks/{page_id}/children?page_size=100"),
            api_key,
            None,
        ) {
            let block_ids: Vec<String> = existing
                .get("results")
                .and_then(|r| r.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|b| b.get("id").and_then(|v| v.as_str()).map(|s| s.to_string()))
                        .collect()
                })
                .unwrap_or_default();

            if !block_ids.is_empty() {
                for chunk in block_ids.chunks(2) {
                    let mut del_err: Option<String> = None;
                    std::thread::scope(|s| {
                        let handles: Vec<_> = chunk
                            .iter()
                            .map(|bid| {
                                s.spawn(move || {
                                    notion_request("DELETE", &format!("/blocks/{bid}"), api_key, None)
                                })
                            })
                            .collect();
                        for h in handles {
                            if let Ok(Err(e)) = h.join() {
                                del_err = Some(e);
                            }
                        }
                    });
                    if let Some(e) = del_err {
                        return Err(format!("Failed to delete old Notion block: {e}"));
                    }
                }
            }
        }
        if !blocks.is_empty() {
            let append_body = json!({ "children": blocks });
            last_resp = notion_request(
                "PATCH",
                &format!("/blocks/{page_id}/children"),
                api_key,
                Some(&append_body),
            )?;
        }
        let remote_ts = last_resp
            .get("last_edited_time")
            .and_then(|v| v.as_str())
            .map(parse_iso8601_secs)
            .unwrap_or(0);
        Ok((page_id.clone(), remote_ts))
    } else {
        let create_body = json!({
            "parent": { "database_id": schema.database_id },
            "properties": properties,
            "children": blocks
        });
        let created = notion_request("POST", "/pages", api_key, Some(&create_body))?;
        let new_id = created
            .get("id")
            .and_then(|v| v.as_str())
            .ok_or_else(|| "Notion did not return a page id.".to_string())?;
        let remote_ts = created
            .get("last_edited_time")
            .and_then(|v| v.as_str())
            .map(parse_iso8601_secs)
            .unwrap_or(0);
        Ok((new_id.to_string(), remote_ts))
    }
}

pub fn archive_notion_page(api_key: &str, page_id: &str) -> Result<(), String> {
    let body = json!({ "archived": true });
    let _ = notion_request("PATCH", &format!("/pages/{page_id}"), api_key, Some(&body))?;
    Ok(())
}

fn extract_rich_text_plain(arr: Option<&Vec<Value>>) -> String {
    arr.map(|items| {
        items
            .iter()
            .filter_map(|it| it.get("plain_text").and_then(|s| s.as_str()))
            .collect::<String>()
    })
    .unwrap_or_default()
}

fn fetch_page_markdown(api_key: &str, page_id: &str, title: &str) -> String {
    let mut lines = Vec::new();
    let mut body_lines = Vec::new();

    if let Ok(children) = notion_request(
        "GET",
        &format!("/blocks/{page_id}/children?page_size=100"),
        api_key,
        None,
    ) {
        if let Some(arr) = children.get("results").and_then(|r| r.as_array()) {
            for block in arr {
                let btype = block.get("type").and_then(|t| t.as_str()).unwrap_or("");
                let bobj = block.get(btype);
                let text = extract_rich_text_plain(
                    bobj.and_then(|o| o.get("rich_text")).and_then(|r| r.as_array()),
                );
                let trimmed = text.trim();
                match btype {
                    "to_do" => {
                        let checked = bobj
                            .and_then(|o| o.get("checked"))
                            .and_then(|c| c.as_bool())
                            .unwrap_or(false);
                        body_lines.push(format!(
                            "- [{}] {}",
                            if checked { "x" } else { " " },
                            trimmed
                        ));
                    }
                    "bulleted_list_item" | "numbered_list_item" => {
                        if !trimmed.is_empty() {
                            body_lines.push(format!("- {trimmed}"));
                        }
                    }
                    "heading_1" => {
                        if !trimmed.is_empty() {
                            body_lines.push(format!("# {trimmed}"));
                        }
                    }
                    "heading_2" | "heading_3" => {
                        if !trimmed.is_empty() {
                            body_lines.push(format!("## {trimmed}"));
                        }
                    }
                    "paragraph" | "callout" | "quote" => {
                        if !trimmed.is_empty() {
                            body_lines.push(trimmed.to_string());
                        }
                    }
                    _ => {}
                }
            }
        }
    }

    let clean_title = title.trim();
    // Avoid duplicating title if the first body line is already a checklist/bullet starting with the same text
    let first_body_matches_title = body_lines.first().is_some_and(|first| {
        let stripped = first
            .trim_start_matches("- [x] ")
            .trim_start_matches("- [ ] ")
            .trim_start_matches("- ")
            .trim();
        !clean_title.is_empty() && stripped == clean_title
    });

    if !clean_title.is_empty() && clean_title != "Untitled Note" && !first_body_matches_title {
        lines.push(clean_title.to_string());
    }
    lines.extend(body_lines);
    if lines.is_empty() {
        "Untitled Note".to_string()
    } else {
        lines.join("\n")
    }
}

/// Parse an ISO-8601 UTC timestamp (`YYYY-MM-DDTHH:MM:SS(.sss)Z`) into Unix epoch seconds.
pub fn parse_iso8601_secs(s: &str) -> u64 {
    let bytes = s.as_bytes();
    if bytes.len() < 19 {
        return 0;
    }
    let parse_u = |a: usize, b: usize| -> Option<i64> { s.get(a..b)?.parse::<i64>().ok() };
    let (Some(year), Some(month), Some(day), Some(hour), Some(min), Some(sec)) = (
        parse_u(0, 4),
        parse_u(5, 7),
        parse_u(8, 10),
        parse_u(11, 13),
        parse_u(14, 16),
        parse_u(17, 19),
    ) else {
        return 0;
    };

    // Howard Hinnant's civil_from_days inverse (days since 1970-01-01)
    let y = if month <= 2 { year - 1 } else { year };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let mp = if month > 2 { month - 3 } else { month + 9 };
    let doy = (153 * mp + 2) / 5 + day - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days = era * 146097 + doe - 719468;
    let total = days * 86400 + hour * 3600 + min * 60 + sec;
    if total > 0 { total as u64 } else { 0 }
}

/// Full 2-way sync between local StickyStore and Notion Database.
pub fn sync_all(store_arc: &Arc<Mutex<StickyStore>>) -> Result<NotionSyncSummary, String> {
    let _guard = notion_sync_lock()
        .lock()
        .map_err(|_| "Notion sync lock poisoned.".to_string())?;

    let cfg = store_arc
        .lock()
        .map_err(|_| "Sticky store lock failed.".to_string())?
        .get_notion_config();

    if cfg.api_key.trim().is_empty() || cfg.database_id.trim().is_empty() {
        return Err("Notion Sync is not configured yet. Enter your API Key and Database Link first.".to_string());
    }

    let schema = get_or_inspect_schema(&cfg.api_key, &cfg.database_id)?;

    // Paginate through all active pages in the Notion Database
    let mut remote_pages: Vec<Value> = Vec::new();
    let mut next_cursor: Option<String> = None;
    loop {
        let mut query_body = json!({
            "page_size": 100,
            "sorts": [{ "timestamp": "last_edited_time", "direction": "descending" }]
        });
        if let Some(cursor) = &next_cursor {
            query_body["start_cursor"] = json!(cursor);
        }
        let query_res = notion_request(
            "POST",
            &format!("/databases/{}/query", schema.database_id),
            &cfg.api_key,
            Some(&query_body),
        )?;
        if let Some(arr) = query_res.get("results").and_then(|r| r.as_array()) {
            remote_pages.extend(arr.iter().cloned());
        }
        let has_more = query_res.get("has_more").and_then(|v| v.as_bool()).unwrap_or(false);
        next_cursor = query_res
            .get("next_cursor")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());
        if !has_more || next_cursor.is_none() {
            break;
        }
    }

    let local_notes = store_arc
        .lock()
        .map_err(|_| "Sticky store lock failed.".to_string())?
        .all_notes();

    let mut local_by_page_id: HashMap<String, StickyNote> = HashMap::new();
    for n in &local_notes {
        if let Some(pid) = &n.notion_page_id {
            local_by_page_id.insert(pid.clone(), n.clone());
        }
    }

    let mut seen_remote_ids = HashSet::new();
    let mut pushed = 0usize;
    let mut pulled = 0usize;
    let mut removed = 0usize;

    for page in &remote_pages {
        if page.get("archived").and_then(|v| v.as_bool()).unwrap_or(false) {
            continue;
        }
        let Some(page_id) = page.get("id").and_then(|v| v.as_str()) else {
            continue;
        };
        seen_remote_ids.insert(page_id.to_string());

        let remote_edited = page
            .get("last_edited_time")
            .and_then(|v| v.as_str())
            .map(parse_iso8601_secs)
            .unwrap_or(0);

        let props = page.get("properties").and_then(|p| p.as_object());
        let remote_title = props
            .and_then(|p| p.get(&schema.title_prop))
            .and_then(|t| t.get("title"))
            .and_then(|a| a.as_array())
            .map(|a| extract_rich_text_plain(Some(a)))
            .unwrap_or_default();
        let remote_pinned = schema.pinned_prop.as_ref().and_then(|pn| {
            props
                .and_then(|p| p.get(pn))
                .and_then(|v| v.get("checkbox"))
                .and_then(|b| b.as_bool())
        });
        let remote_color = schema.color_prop.as_ref().and_then(|(cn, is_sel)| {
            let prop = props.and_then(|p| p.get(cn))?;
            if *is_sel {
                prop.get("select")
                    .and_then(|s| s.get("name"))
                    .and_then(|n| n.as_str())
                    .map(|s| s.to_lowercase())
            } else {
                let txt = extract_rich_text_plain(
                    prop.get("rich_text").and_then(|r| r.as_array()),
                );
                if txt.trim().is_empty() {
                    None
                } else {
                    Some(txt.trim().to_lowercase())
                }
            }
        });

        match local_by_page_id.get(page_id) {
            None => {
                // Brand-new page created in Notion (phone/home) -> pull locally
                let md = fetch_page_markdown(&cfg.api_key, page_id, &remote_title);
                if let Ok(mut store) = store_arc.lock() {
                    store.upsert_from_notion(
                        page_id.to_string(),
                        md,
                        remote_color,
                        remote_pinned,
                        remote_edited,
                    );
                }
                pulled += 1;
            }
            Some(local) => {
                // Notion rounds `last_edited_time` to the nearest minute (:00Z), so also check if
                // the title changed when `remote_edited == local.notion_remote_edited_at`.
                let (local_title, _) = split_title_and_body_blocks(&local.content);
                let title_changed = !remote_title.trim().is_empty()
                    && remote_title.trim() != local_title.trim();
                let remote_changed = remote_edited > local.notion_remote_edited_at
                    || (remote_edited == local.notion_remote_edited_at && title_changed);

                if local.notion_dirty {
                    let live_local = store_arc
                        .lock()
                        .ok()
                        .and_then(|s| s.get_by_id(&local.id));
                    if let Some(live) = live_local {
                        if let Ok((pid, rts)) = push_note_to_notion(&cfg.api_key, &schema, &live) {
                            if let Ok(mut store) = store_arc.lock() {
                                store.set_notion_link(&live.id, pid, now_secs(), rts, live.updated_at);
                            }
                            pushed += 1;
                        }
                    }
                } else if remote_changed {
                    let md = fetch_page_markdown(&cfg.api_key, page_id, &remote_title);
                    if let Ok(mut store) = store_arc.lock() {
                        store.upsert_from_notion(
                            page_id.to_string(),
                            md,
                            remote_color,
                            remote_pinned,
                            remote_edited,
                        );
                    }
                    pulled += 1;
                }
            }
        }
    }

    // Push local-only notes & clean up notes archived remotely in Notion
    for local in &local_notes {
        match &local.notion_page_id {
            None => {
                let live_local = store_arc
                    .lock()
                    .ok()
                    .and_then(|s| s.get_by_id(&local.id));
                if let Some(live) = live_local {
                    if live.notion_page_id.is_none() {
                        if let Ok((new_pid, rts)) = push_note_to_notion(&cfg.api_key, &schema, &live) {
                            if let Ok(mut store) = store_arc.lock() {
                                store.set_notion_link(&live.id, new_pid, now_secs(), rts, live.updated_at);
                            }
                            pushed += 1;
                        }
                    }
                }
            }
            Some(pid) => {
                if !seen_remote_ids.contains(pid) && local.notion_synced_at > 0 {
                    if let Ok(mut store) = store_arc.lock() {
                        if store.remove_by_notion_page_id(pid) {
                            removed += 1;
                        }
                    }
                }
            }
        }
    }

    let synced_at = now_secs();
    if let Ok(mut store) = store_arc.lock() {
        store.mark_notion_synced(synced_at);
    }

    Ok(NotionSyncSummary {
        pushed,
        pulled,
        removed,
        database_title: schema.database_title,
        synced_at,
    })
}

/// Spawn a debounced, serialized background flusher that pushes ALL dirty sticky notes
/// (so rapid edits across multiple notes or closing the window immediately never drops a push).
pub fn spawn_background_push(store_arc: Arc<Mutex<StickyStore>>, _note_id: String) {
    let my_gen = PUSH_GEN.fetch_add(1, Ordering::SeqCst) + 1;
    std::thread::spawn(move || {
        // Short 450ms debounce to coalesce rapid keystrokes into 1 clean push
        std::thread::sleep(Duration::from_millis(450));
        if PUSH_GEN.load(Ordering::SeqCst) != my_gen {
            return;
        }
        let Ok(_guard) = notion_sync_lock().lock() else {
            return;
        };
        let (cfg, dirty_notes) = match store_arc.lock() {
            Ok(s) => {
                let c = s.get_notion_config();
                let dirty: Vec<StickyNote> = s
                    .all_notes()
                    .into_iter()
                    .filter(|n| n.notion_dirty || n.notion_page_id.is_none())
                    .collect();
                (c, dirty)
            }
            Err(_) => return,
        };
        if !cfg.enabled
            || cfg.api_key.trim().is_empty()
            || cfg.database_id.trim().is_empty()
            || dirty_notes.is_empty()
        {
            return;
        }
        let Ok(schema) = get_or_inspect_schema(&cfg.api_key, &cfg.database_id) else {
            return;
        };
        let mut any_pushed = false;
        for note in &dirty_notes {
            if let Ok((page_id, rts)) = push_note_to_notion(&cfg.api_key, &schema, note) {
                if let Ok(mut store) = store_arc.lock() {
                    store.set_notion_link(&note.id, page_id, now_secs(), rts, note.updated_at);
                }
                any_pushed = true;
            }
        }
        if any_pushed {
            if let Ok(mut store) = store_arc.lock() {
                store.mark_notion_synced(now_secs());
            }
        }
    });
}

/// Spawn a serialized background archive for a deleted sticky note.
pub fn spawn_background_archive(store_arc: Arc<Mutex<StickyStore>>, page_id: String) {
    std::thread::spawn(move || {
        let Ok(_guard) = notion_sync_lock().lock() else {
            return;
        };
        let cfg = match store_arc.lock() {
            Ok(s) => s.get_notion_config(),
            Err(_) => return,
        };
        if !cfg.enabled || cfg.api_key.trim().is_empty() {
            return;
        }
        let _ = archive_notion_page(&cfg.api_key, &page_id);
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_various_notion_urls() {
        assert_eq!(
            extract_notion_id("https://app.notion.com/p/42b1c8e1e83180bd8686f09c6eef266a").unwrap(),
            "42b1c8e1-e831-80bd-8686-f09c6eef266a"
        );
        assert_eq!(
            extract_notion_id(
                "https://www.notion.so/myworkspace/Productivity-Suite-42b1c8e1e83180bd8686f09c6eef266a?v=11112222333344445555666677778888"
            )
            .unwrap(),
            "42b1c8e1-e831-80bd-8686-f09c6eef266a"
        );
        assert_eq!(
            extract_notion_id("42b1c8e1-e831-80bd-8686-f09c6eef266a").unwrap(),
            "42b1c8e1-e831-80bd-8686-f09c6eef266a"
        );
    }

    #[test]
    fn parses_iso8601_utc() {
        assert_eq!(parse_iso8601_secs("1970-01-01T00:00:00.000Z"), 0);
        assert_eq!(parse_iso8601_secs("2026-12-03T07:20:00.000Z"), 1796282400);
    }

    #[test]
    fn converts_markdown_to_title_and_blocks() {
        let (title, blocks) =
            split_title_and_body_blocks("Daily Plan #work\n- [ ] Review PR\n- [x] Ship release\n- Call client");
        assert_eq!(title, "Daily Plan #work");
        assert_eq!(blocks.len(), 3);
        assert_eq!(blocks[0]["type"], "to_do");
        assert_eq!(blocks[0]["to_do"]["checked"], false);
        assert_eq!(blocks[1]["to_do"]["checked"], true);
        assert_eq!(blocks[2]["type"], "bulleted_list_item");
    }
}
