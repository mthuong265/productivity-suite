mod ai_byok;
mod app_config;
mod extensions;
mod notion_sync;
mod shelf;
mod sticky_notes;
mod tab_bridge;
mod updater;
mod wiggle_detector;

use ai_byok::AiResponse;
use app_config::{AppConfig, AppConfigPublic, ConfigStore};
use core_context::{ContextSuggestion, LocalFileMatch, UsageStore};
use core_history::{HistoryItem, HistoryStore};
use extensions::{ExtensionRunResult, UserExtension};
use mod_launcher::DesktopApp;
use notion_sync::{NotionConfigPublic, NotionSyncSummary};
use serde::Serialize;
use sticky_notes::{NotionConfig, ReminderConfig, StickyNote, StickyStore};
use tab_bridge::{BrowserTab, TabBridge};
use updater::{AppUpdateInfo, ExtensionUpdateItem};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};
use tauri_plugin_global_shortcut::ShortcutState;

struct PickingGuard(AtomicBool);

struct AppState {
    last_file: Mutex<Option<String>>,
    pending_selection: Mutex<Option<String>>,
    dialog_open: AtomicBool,
    keep_open: AtomicBool,
    last_shown_ms: AtomicU64,
    show_epoch: AtomicU64,
    apps: Arc<Mutex<Vec<DesktopApp>>>,
    icon_cache: Arc<Mutex<HashMap<String, Option<String>>>>,
    thumb_cache: Arc<Mutex<HashMap<String, Option<String>>>>,
    dict_cache: Arc<Mutex<HashMap<String, TranslationResult>>>,
    history: Arc<Mutex<HistoryStore>>,
    sticky: Arc<Mutex<StickyStore>>,
    config: Arc<Mutex<ConfigStore>>,
    usage: Arc<Mutex<UsageStore>>,
    tab_bridge: TabBridge,
    core_engine: Arc<Mutex<core_engine::CoreEngine>>,
    latest_clipboard: Arc<Mutex<Option<core_clipboard::ClipboardSnapshot>>>,
}

#[derive(Debug, Clone, Serialize)]
pub struct AppSearchItem {
    pub id: String,
    pub name: String,
    pub exec: String,
    pub icon_data_url: Option<String>,
}

fn now_millis() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[derive(Debug, Clone, Serialize)]
pub struct CommandSpec {
    pub id: &'static str,
    pub title: String,
    pub category: &'static str,
    pub icon: &'static str,
    pub keywords: &'static [&'static str],
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct AppInfo {
    pub name: &'static str,
    pub version: &'static str,
}

#[tauri::command]
fn get_app_info() -> AppInfo {
    AppInfo {
        name: "Productivity Suite",
        version: env!("CARGO_PKG_VERSION"),
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct CalcResult {
    pub expression: String,
    pub formatted: String,
    pub hint: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct OpenWindowItem {
    pub xid: u32,
    pub title: String,
    pub app_class: String,
    pub workspace: u32,
    pub icon_data_url: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct PickedColor {
    pub hex: String,
    pub rgb: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct DictEntry {
    pub pos: String,
    pub terms: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct TranslationResult {
    pub source: String,
    pub translated: String,
    pub ipa: Option<String>,
    pub entries: Vec<DictEntry>,
    pub from_cache: bool,
    pub did_you_mean: Option<String>,
    pub not_in_dict: bool,
}

fn percent_encode_query(input: &str) -> String {
    let mut out = String::with_capacity(input.len() * 2);
    for b in input.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char);
            }
            b' ' => out.push_str("%20"),
            _ => {
                use std::fmt::Write;
                let _ = write!(out, "%{b:02X}");
            }
        }
    }
    out
}

fn is_single_english_word(word: &str) -> bool {
    let clean = word.trim();
    !clean.is_empty()
        && clean.len() <= 48
        && !clean.contains(' ')
        && clean
            .chars()
            .all(|c| c.is_ascii_alphabetic() || c == '-' || c == '\'')
}

fn fetch_ipa_and_en_defs(word: &str) -> (Option<String>, Vec<DictEntry>, bool) {
    let clean = word.trim().to_lowercase();
    if !is_single_english_word(&clean) {
        return (None, Vec::new(), false);
    }
    let url = format!(
        "https://api.dictionaryapi.dev/api/v2/entries/en/{}",
        percent_encode_query(&clean)
    );
    let Ok(out) = Command::new("curl")
        .args(["-sS", "-L", "--connect-timeout", "3", "--max-time", "3", &url])
        .output()
    else {
        return (None, Vec::new(), false);
    };
    if !out.status.success() {
        return (None, Vec::new(), false);
    }
    let Ok(json) = serde_json::from_slice::<serde_json::Value>(&out.stdout) else {
        return (None, Vec::new(), false);
    };
    let Some(first) = json.as_array().and_then(|a| a.first()) else {
        return (None, Vec::new(), false);
    };

    let mut ipa = first
        .get("phonetic")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    if ipa.is_none() {
        if let Some(phonetics) = first.get("phonetics").and_then(|v| v.as_array()) {
            for item in phonetics {
                if let Some(t) = item.get("text").and_then(|v| v.as_str()) {
                    let t = t.trim();
                    if !t.is_empty() {
                        ipa = Some(t.to_string());
                        break;
                    }
                }
            }
        }
    }

    let mut defs = Vec::new();
    if let Some(meanings) = first.get("meanings").and_then(|v| v.as_array()) {
        for m in meanings.iter().take(4) {
            let pos = m
                .get("partOfSpeech")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            let terms: Vec<String> = m
                .get("definitions")
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|d| d.get("definition").and_then(|v| v.as_str()))
                        .map(|s| s.trim().to_string())
                        .filter(|s| !s.is_empty())
                        .take(2)
                        .collect()
                })
                .unwrap_or_default();
            if !pos.is_empty() && !terms.is_empty() {
                defs.push(DictEntry { pos, terms });
            }
        }
    }

    (ipa, defs, true)
}

fn fetch_spell_suggestion(word: &str) -> Option<String> {
    let trimmed = word.trim();
    if trimmed.is_empty() {
        return None;
    }
    // 1. Primary: Google Translate spell-check (`dt=qca` -> json[7][1])
    let gtx_url = format!(
        "https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=vi&dt=qca&q={}",
        percent_encode_query(trimmed)
    );
    if let Ok(out) = Command::new("curl")
        .args([
            "-sS",
            "-L",
            "--connect-timeout",
            "2",
            "--max-time",
            "3",
            "-A",
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36",
            &gtx_url,
        ])
        .output()
    {
        if out.status.success() {
            if let Ok(json) = serde_json::from_slice::<serde_json::Value>(&out.stdout) {
                if let Some(corr) = json
                    .get(7)
                    .and_then(|v| v.get(1))
                    .and_then(|v| v.as_str())
                    .map(|s| s.trim().to_string())
                    .filter(|s| !s.is_empty() && !s.eq_ignore_ascii_case(trimmed))
                {
                    return Some(corr);
                }
            }
        }
    }

    // 2. Fallback: Datamuse spelling suggestion API for single English words
    if is_single_english_word(trimmed) {
        let dm_url = format!(
            "https://api.datamuse.com/sug?s={}&max=3",
            percent_encode_query(trimmed)
        );
        if let Ok(out) = Command::new("curl")
            .args(["-sS", "-L", "--connect-timeout", "2", "--max-time", "3", &dm_url])
            .output()
        {
            if out.status.success() {
                if let Ok(json) = serde_json::from_slice::<serde_json::Value>(&out.stdout) {
                    if let Some(arr) = json.as_array() {
                        for item in arr {
                            if let Some(w) = item
                                .get("word")
                                .and_then(|v| v.as_str())
                                .map(|s| s.trim().to_string())
                                .filter(|s| !s.is_empty() && !s.eq_ignore_ascii_case(trimmed))
                            {
                                return Some(w);
                            }
                        }
                    }
                }
            }
        }
    }
    None
}

fn translate_via_mymemory(trimmed: &str) -> Option<(String, Vec<DictEntry>)> {
    let url = format!(
        "https://api.mymemory.translated.net/get?q={}&langpair=en|vi",
        percent_encode_query(trimmed)
    );
    let out = Command::new("curl")
        .args(["-sS", "-L", "--connect-timeout", "3", "--max-time", "4", &url])
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let json: serde_json::Value = serde_json::from_slice(&out.stdout).ok()?;
    let main_text = json
        .pointer("/responseData/translatedText")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())?;

    // Collect distinct alternative Vietnamese translations from matches
    let mut alts = Vec::new();
    let mut seen = std::collections::HashSet::new();
    seen.insert(main_text.to_lowercase());
    if let Some(matches) = json.get("matches").and_then(|v| v.as_array()) {
        for m in matches {
            if let Some(tr) = m.get("translation").and_then(|v| v.as_str()) {
                let tr = tr.trim();
                if !tr.is_empty()
                    && tr.len() <= 60
                    && !tr.eq_ignore_ascii_case(trimmed)
                    && seen.insert(tr.to_lowercase())
                {
                    alts.push(tr.to_string());
                    if alts.len() >= 8 {
                        break;
                    }
                }
            }
        }
    }

    let mut entries = Vec::new();
    if !alts.is_empty() {
        entries.push(DictEntry {
            pos: "vi".to_string(),
            terms: alts,
        });
    }
    Some((main_text, entries))
}

fn translate_via_google_gtx(trimmed: &str) -> Option<(String, Vec<DictEntry>)> {
    let url = format!(
        "https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=vi&dt=t&dt=bd&q={}",
        percent_encode_query(trimmed)
    );
    let out = Command::new("curl")
        .args([
            "-sS",
            "-L",
            "--connect-timeout",
            "2",
            "--max-time",
            "3",
            "-A",
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36",
            &url,
        ])
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let json: serde_json::Value = serde_json::from_slice(&out.stdout).ok()?;
    let mut translated = String::new();
    if let Some(segs) = json.get(0).and_then(|v| v.as_array()) {
        for seg in segs {
            if let Some(part) = seg.get(0).and_then(|v| v.as_str()) {
                translated.push_str(part);
            }
        }
    }
    let translated = translated.trim().to_string();
    if translated.is_empty() {
        return None;
    }
    let mut entries = Vec::new();
    if let Some(dict_arr) = json.get(1).and_then(|v| v.as_array()) {
        for block in dict_arr {
            let pos = block
                .get(0)
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            let terms: Vec<String> = block
                .get(1)
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|v| v.as_str().map(|s| s.trim().to_string()))
                        .filter(|s| !s.is_empty())
                        .take(8)
                        .collect()
                })
                .unwrap_or_default();
            if !pos.is_empty() && !terms.is_empty() {
                entries.push(DictEntry { pos, terms });
            }
        }
    }
    Some((translated, entries))
}

fn translate_via_google_clients5(trimmed: &str) -> Option<(String, Vec<DictEntry>)> {
    let url = format!(
        "https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=vi&q={}",
        percent_encode_query(trimmed)
    );
    let out = Command::new("curl")
        .args(["-sS", "-L", "--connect-timeout", "2", "--max-time", "3", &url])
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let json: serde_json::Value = serde_json::from_slice(&out.stdout).ok()?;
    let first = json
        .as_array()
        .and_then(|a| a.first())
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())?;
    Some((first, Vec::new()))
}

#[tauri::command]
async fn translate_en_vi(
    query: String,
    state: State<'_, AppState>,
) -> Result<TranslationResult, String> {
    let trimmed = query.trim().to_string();
    if trimmed.is_empty() {
        return Err("Enter an English word or phrase to translate.".to_string());
    }
    let cache_arc = state.dict_cache.clone();

    tauri::async_runtime::spawn_blocking(move || {
        let cache_key = trimmed.to_lowercase();
        if let Ok(cache) = cache_arc.lock() {
            if let Some(hit) = cache.get(&cache_key) {
                let mut res = hit.clone();
                res.from_cache = true;
                return Ok(res);
            }
        }

        // Fetch IPA + English definitions in parallel for single words
        let word_for_ipa = trimmed.clone();
        let ipa_handle = std::thread::spawn(move || fetch_ipa_and_en_defs(&word_for_ipa));

        // Resilient multi-provider fallback: MyMemory -> Google gtx -> Google clients5
        let (translated, mut entries) = translate_via_mymemory(&trimmed)
            .or_else(|| translate_via_google_gtx(&trimmed))
            .or_else(|| translate_via_google_clients5(&trimmed))
            .ok_or_else(|| {
                "Could not reach translation service (check internet or proxy).".to_string()
            })?;

        let (ipa, en_defs, found_in_dict) = ipa_handle.join().unwrap_or((None, Vec::new(), false));
        for def in en_defs {
            entries.push(def);
        }

        // Only run spell-check when a single English word was NOT found in the dictionary
        // (0ms overhead for correctly spelled words!)
        let single_en = is_single_english_word(&trimmed);
        let not_in_dict = single_en && !found_in_dict;
        let did_you_mean = if not_in_dict {
            fetch_spell_suggestion(&trimmed)
        } else {
            None
        };

        let result = TranslationResult {
            source: trimmed,
            translated,
            ipa,
            entries,
            from_cache: false,
            did_you_mean,
            not_in_dict,
        };

        if let Ok(mut cache) = cache_arc.lock() {
            if cache.len() > 400 {
                cache.clear();
            }
            cache.insert(cache_key, result.clone());
        }

        Ok(result)
    })
    .await
    .map_err(|e| format!("Translation worker failed: {e}"))?
}

fn scratchpad_path() -> PathBuf {
    if let Ok(home) = std::env::var("HOME") {
        return PathBuf::from(home).join(".local/share/productivity-suite/scratchpad.md");
    }
    PathBuf::from("/tmp/productivity_suite_scratchpad.md")
}

#[tauri::command]
fn list_sticky_notes(query: String, state: State<'_, AppState>) -> Vec<StickyNote> {
    state
        .sticky
        .lock()
        .map(|s| s.list(&query))
        .unwrap_or_default()
}

#[tauri::command]
fn upsert_sticky_note(
    id: Option<String>,
    content: String,
    color: String,
    pinned: bool,
    remind_at: Option<u64>,
    clear_reminder: Option<bool>,
    state: State<'_, AppState>,
) -> Result<StickyNote, String> {
    let rem_update = if clear_reminder.unwrap_or(false) {
        Some(None)
    } else if let Some(ts) = remind_at {
        Some(Some(ts))
    } else {
        None
    };
    let note = state
        .sticky
        .lock()
        .map(|mut s| s.upsert(id, content, color, pinned, rem_update))
        .map_err(|_| "Sticky notes lock failed.".to_string())?;
    notion_sync::spawn_background_push(Arc::clone(&state.sticky), note.id.clone());
    Ok(note)
}

#[tauri::command]
fn delete_sticky_note(id: String, state: State<'_, AppState>) -> Result<bool, String> {
    let removed = state
        .sticky
        .lock()
        .map(|mut s| s.delete(&id))
        .map_err(|_| "Sticky notes lock failed.".to_string())?;
    if let Some(note) = removed {
        if let Some(pid) = note.notion_page_id {
            notion_sync::spawn_background_archive(Arc::clone(&state.sticky), pid);
        }
        return Ok(true);
    }
    Ok(false)
}

#[tauri::command]
fn toggle_pin_sticky_note(id: String, state: State<'_, AppState>) -> Result<bool, String> {
    let pinned = state
        .sticky
        .lock()
        .map_err(|_| "Sticky notes lock failed.".to_string())?
        .toggle_pin(&id)
        .ok_or_else(|| "Sticky note not found.".to_string())?;
    notion_sync::spawn_background_push(Arc::clone(&state.sticky), id);
    Ok(pinned)
}

#[tauri::command]
fn get_notion_config(state: State<'_, AppState>) -> NotionConfigPublic {
    let cfg = state
        .sticky
        .lock()
        .map(|s| s.get_notion_config())
        .unwrap_or_default();
    NotionConfigPublic {
        enabled: cfg.enabled,
        has_api_key: !cfg.api_key.trim().is_empty(),
        api_key_preview: notion_sync::mask_api_key(&cfg.api_key),
        database_id: cfg.database_id,
        database_title: cfg.database_title,
        last_sync_at: cfg.last_sync_at,
    }
}

#[tauri::command]
async fn save_and_test_notion_config(
    enabled: bool,
    api_key: Option<String>,
    database_input: String,
    state: State<'_, AppState>,
) -> Result<NotionConfigPublic, String> {
    let store_arc = Arc::clone(&state.sticky);
    let existing = store_arc
        .lock()
        .map_err(|_| "Sticky notes lock failed.".to_string())?
        .get_notion_config();

    let resolved_key = api_key
        .map(|k| k.trim().to_string())
        .filter(|k| !k.is_empty())
        .unwrap_or_else(|| existing.api_key.clone());

    let db_input = database_input.trim().to_string();

    // If disabling and fields are empty, allow saving disabled state directly without network call
    if !enabled && (resolved_key.is_empty() || db_input.is_empty()) {
        let saved = NotionConfig {
            enabled: false,
            api_key: resolved_key,
            database_id: db_input,
            database_title: existing.database_title,
            last_sync_at: existing.last_sync_at,
        };
        if let Ok(mut s) = store_arc.lock() {
            s.save_notion_config(saved.clone());
        }
        return Ok(NotionConfigPublic {
            enabled: saved.enabled,
            has_api_key: !saved.api_key.is_empty(),
            api_key_preview: notion_sync::mask_api_key(&saved.api_key),
            database_id: saved.database_id,
            database_title: saved.database_title,
            last_sync_at: saved.last_sync_at,
        });
    }

    if resolved_key.is_empty() {
        return Err("Please enter your Notion Integration API key (ntn_... or secret_...).".to_string());
    }
    if db_input.is_empty() {
        return Err("Please paste your Notion Database link or ID.".to_string());
    }

    let key_clone = resolved_key.clone();
    let db_clone = db_input.clone();
    let schema = tauri::async_runtime::spawn_blocking(move || {
        notion_sync::clear_schema_cache();
        notion_sync::inspect_database(&key_clone, &db_clone)
    })
    .await
    .map_err(|e| format!("Notion connection task failed: {e}"))??;

    let saved = NotionConfig {
        enabled,
        api_key: resolved_key,
        database_id: schema.database_id.clone(),
        database_title: schema.database_title.clone(),
        last_sync_at: existing.last_sync_at,
    };
    if let Ok(mut s) = store_arc.lock() {
        s.save_notion_config(saved.clone());
    }

    Ok(NotionConfigPublic {
        enabled: saved.enabled,
        has_api_key: !saved.api_key.is_empty(),
        api_key_preview: notion_sync::mask_api_key(&saved.api_key),
        database_id: saved.database_id,
        database_title: saved.database_title,
        last_sync_at: saved.last_sync_at,
    })
}

#[tauri::command]
async fn sync_notion_notes(state: State<'_, AppState>) -> Result<NotionSyncSummary, String> {
    let store_arc = Arc::clone(&state.sticky);
    tauri::async_runtime::spawn_blocking(move || notion_sync::sync_all(&store_arc))
        .await
        .map_err(|e| format!("Notion sync task failed: {e}"))?
}

#[tauri::command]
fn get_reminder_config(state: State<'_, AppState>) -> ReminderConfig {
    state
        .sticky
        .lock()
        .map(|s| s.get_reminder())
        .unwrap_or_default()
}

#[tauri::command]
fn save_reminder_config(
    enabled: bool,
    hour: u8,
    minute: u8,
    state: State<'_, AppState>,
) -> Result<ReminderConfig, String> {
    state
        .sticky
        .lock()
        .map(|mut s| s.save_reminder(enabled, hour, minute))
        .map_err(|_| "Sticky notes lock failed.".to_string())
}

/// Read currently highlighted text from Linux PRIMARY selection (without touching Ctrl+C Clipboard).
#[cfg(target_os = "linux")]
fn read_primary_selection_fast() -> Option<String> {
    core_clipboard::read_primary_selection_fast()
}

#[cfg(not(target_os = "linux"))]
fn read_primary_selection_fast() -> Option<String> {
    None
}

#[tauri::command]
fn take_pending_selection(state: State<'_, AppState>) -> Option<String> {
    state
        .pending_selection
        .lock()
        .ok()
        .and_then(|mut g| g.take())
}

#[tauri::command]
fn get_app_config(state: State<'_, AppState>) -> AppConfigPublic {
    state
        .config
        .lock()
        .map(|s| s.get_public())
        .unwrap_or_else(|_| ConfigStore::load_or_new(app_config::default_config_path()).get_public())
}

pub(crate) fn set_wiggle_setting_persisted(app: &AppHandle, enabled: bool) {
    app.state::<shelf::ShelfState>()
        .wiggle_enabled
        .store(enabled, Ordering::Relaxed);
    if let Ok(mut store) = app.state::<AppState>().config.lock() {
        let mut next = store.get();
        next.wiggle_shelf_enabled = enabled;
        let _ = store.update(next);
    }
}

#[tauri::command]
fn save_app_config(
    app: AppHandle,
    pixel_wave_enabled: bool,
    wiggle_shelf_enabled: Option<bool>,
    default_ime: String,
    ai_provider: String,
    ai_base_url: String,
    ai_api_key: Option<String>,
    ai_model: String,
    ai_system_prompt: String,
    update_repo: Option<String>,
    state: State<'_, AppState>,
) -> Result<AppConfigPublic, String> {
    let mut store = state
        .config
        .lock()
        .map_err(|_| "Config store lock failed.".to_string())?;
    let existing = store.get();
    let resolved_wiggle = wiggle_shelf_enabled.unwrap_or(existing.wiggle_shelf_enabled);
    let resolved_key = ai_api_key
        .map(|k| k.trim().to_string())
        .filter(|k| !k.is_empty())
        .unwrap_or(existing.ai_api_key);
    let resolved_repo = update_repo
        .map(|r| r.trim().trim_matches('/').to_string())
        .filter(|r| !r.is_empty())
        .unwrap_or(existing.update_repo);
    let ime = match default_ime.as_str() {
        "telex" | "vni" | "en" => default_ime,
        _ => "en".to_string(),
    };
    let next = AppConfig {
        pixel_wave_enabled,
        wiggle_shelf_enabled: resolved_wiggle,
        default_ime: ime,
        ai_provider: ai_provider.trim().to_string(),
        ai_base_url: ai_base_url.trim().to_string(),
        ai_api_key: resolved_key,
        ai_model: ai_model.trim().to_string(),
        ai_system_prompt: ai_system_prompt.trim().to_string(),
        update_repo: resolved_repo,
    };
    app.state::<shelf::ShelfState>()
        .wiggle_enabled
        .store(resolved_wiggle, Ordering::Relaxed);
    Ok(store.update(next))
}

#[tauri::command]
async fn ask_ai_byok(
    prompt: String,
    context: Option<String>,
    history: Option<Vec<ai_byok::ChatMessageInput>>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<AiResponse, String> {
    let cfg = state
        .config
        .lock()
        .map_err(|_| "Config store lock failed.".to_string())?
        .get();
    let tool_ctx = ai_byok::AiToolContext {
        app,
        sticky: Arc::clone(&state.sticky),
        history: Arc::clone(&state.history),
    };
    tauri::async_runtime::spawn_blocking(move || {
        ai_byok::ask_ai(
            &cfg,
            &prompt,
            context.as_deref(),
            history.as_deref(),
            Some(&tool_ctx),
        )
    })
    .await
    .map_err(|e| format!("AI task failed: {e}"))?
}

#[tauri::command]
async fn test_ai_byok(state: State<'_, AppState>) -> Result<AiResponse, String> {
    let cfg = state
        .config
        .lock()
        .map_err(|_| "Config store lock failed.".to_string())?
        .get();
    tauri::async_runtime::spawn_blocking(move || {
        ai_byok::ask_ai(&cfg, "Reply with exactly: OK", None, None, None)
    })
    .await
    .map_err(|e| format!("AI test failed: {e}"))?
}

#[tauri::command]
async fn list_user_extensions() -> Vec<UserExtension> {
    tauri::async_runtime::spawn_blocking(extensions::list_extensions)
        .await
        .unwrap_or_default()
}

#[tauri::command]
fn get_extensions_dir() -> String {
    extensions::ensure_extensions_dir_seeded()
        .to_string_lossy()
        .to_string()
}

#[tauri::command]
fn open_extensions_folder() -> Result<String, String> {
    let dir = extensions::ensure_extensions_dir_seeded();
    let dir_str = dir.to_string_lossy().to_string();
    let _ = Command::new("xdg-open")
        .arg(&dir_str)
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| format!("Failed to open extensions folder: {e}"))?;
    Ok(format!("Opened {dir_str}"))
}

#[tauri::command]
async fn run_user_extension(id: String, query: String) -> Result<ExtensionRunResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let clip = core_clipboard::read_clipboard()
            .map(|c| c.plain)
            .unwrap_or_default();
        extensions::run_extension(&id, &query, &clip)
    })
    .await
    .map_err(|e| format!("Extension task failed: {e}"))?
}

#[tauri::command]
fn test_reminder_notification(state: State<'_, AppState>) -> Result<String, String> {
    let (note_count, open_todos) = state
        .sticky
        .lock()
        .map(|s| s.pending_summary())
        .unwrap_or((0, 0));
    let body = if open_todos > 0 {
        format!("You have {open_todos} pending task(s) across {note_count} sticky note(s). Time to wrap up your day!")
    } else {
        format!("Time for your end-of-day review ({note_count} sticky note(s)).")
    };
    send_critical_system_notification("End-of-Day Sticky Notes Reminder", &body)?;
    Ok("Critical system notification sent.".to_string())
}

#[tauri::command]
fn load_scratchpad() -> String {
    fs::read_to_string(scratchpad_path()).unwrap_or_default()
}

#[tauri::command]
fn save_scratchpad(content: String) -> Result<(), String> {
    let path = scratchpad_path();
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    fs::write(&path, content).map_err(|e| format!("Failed to save scratchpad: {e}"))
}

#[tauri::command]
fn set_keep_open(keep: bool, state: State<'_, AppState>) {
    state.keep_open.store(keep, Ordering::SeqCst);
}

fn restore_main_window_from_fullscreen(win: &tauri::WebviewWindow) {
    let _ = win.set_fullscreen(false);
    let _ = win.set_size(tauri::LogicalSize::new(740.0, 470.0));
    let _ = win.set_resizable(false);
    position_on_cursor_monitor(win);
}

#[tauri::command]
fn set_image_editor_fullscreen(enabled: bool, app: AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        if enabled {
            let _ = win.set_resizable(true);
            let _ = win.set_min_size(None::<tauri::PhysicalSize<u32>>);
            let _ = win.set_max_size(None::<tauri::PhysicalSize<u32>>);
            if let Some(mon) = active_cursor_monitor(&win) {
                let _ = win.set_position(*mon.position());
                let _ = win.set_size(*mon.size());
            }
            let _ = win.set_fullscreen(true);
            let _ = win.set_focus();
        } else {
            restore_main_window_from_fullscreen(&win);
        }
    }
}

#[tauri::command]
fn export_scratchpad_txt(
    content: String,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<String, String> {
    if content.trim().is_empty() {
        return Err("Scratchpad is empty.".to_string());
    }
    let stamp = Command::new("date")
        .arg("+%Y%m%d-%H%M")
        .output()
        .ok()
        .filter(|o| o.status.success())
        .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| format!("{}", now_millis()));

    let base_dir = std::env::var("HOME")
        .map(|h| {
            let docs = PathBuf::from(&h).join("Documents");
            if docs.is_dir() {
                docs
            } else {
                PathBuf::from(h)
            }
        })
        .unwrap_or_else(|_| PathBuf::from("/tmp"));
    let default_dest = base_dir.join(format!("note-{stamp}.txt"));

    let was_fs = prepare_window_for_dialog(&app, &state);
    let dest_opt = save_file_native("Save Scratchpad as .txt", &default_dest, "txt");
    let result = match dest_opt {
        Some(mut dest) => {
            if dest.extension().is_none() {
                dest.set_extension("txt");
            }
            fs::write(&dest, &content)
                .map_err(|e| format!("Failed to save .txt file: {e}"))?;
            open_folder_for_path(&dest);
            Ok(format!("Saved to {}", dest.display()))
        }
        None => Err("Save cancelled.".to_string()),
    };
    restore_window_after_dialog(&app, &state);
    if was_fs {
        if let Some(win) = app.get_webview_window("main") {
            let _ = win.set_fullscreen(true);
        }
    }
    result
}

/// Native GNOME Screen Color Picker via `org.gnome.Shell.Screenshot.PickColor`.
#[tauri::command]
fn pick_screen_color(state: State<'_, AppState>, app: AppHandle) -> Result<PickedColor, String> {
    state.dialog_open.store(true, Ordering::SeqCst);
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.hide();
    }
    // Give compositor a moment to hide our popup so we don't pick our own glass color.
    std::thread::sleep(Duration::from_millis(120));

    let out = Command::new("gdbus")
        .args([
            "call",
            "--session",
            "--dest",
            "org.gnome.Shell.Screenshot",
            "--object-path",
            "/org/gnome/Shell/Screenshot",
            "--method",
            "org.gnome.Shell.Screenshot.PickColor",
        ])
        .output()
        .map_err(|e| {
            state.dialog_open.store(false, Ordering::SeqCst);
            format!("gdbus failed: {e}")
        })?;

    if !out.status.success() {
        restore_window_after_dialog(&app, &state);
        return Err("Color picking cancelled.".to_string());
    }

    let stdout = String::from_utf8_lossy(&out.stdout);
    // Output format: "({'color': <(0.123, 0.456, 0.789)>},)"
    let floats: Vec<f64> = stdout
        .split(|c: char| !(c.is_ascii_digit() || c == '.'))
        .filter(|s| !s.is_empty() && s.contains('.'))
        .filter_map(|s| s.parse::<f64>().ok())
        .collect();

    if floats.len() < 3 {
        restore_window_after_dialog(&app, &state);
        return Err(format!("Could not parse picked color: {stdout}"));
    }

    let r = (floats[0].clamp(0.0, 1.0) * 255.0).round() as u8;
    let g = (floats[1].clamp(0.0, 1.0) * 255.0).round() as u8;
    let b = (floats[2].clamp(0.0, 1.0) * 255.0).round() as u8;
    let hex = format!("#{r:02X}{g:02X}{b:02X}");
    let rgb = format!("rgb({r}, {g}, {b})");

    let _ = core_clipboard::write_rich_html(&format!("<p>{hex}</p>"), &hex);
    restore_window_after_dialog(&app, &state);

    Ok(PickedColor { hex, rgb })
}

#[cfg(target_os = "linux")]
#[tauri::command]
async fn list_open_windows(query: String, state: State<'_, AppState>) -> Result<Vec<OpenWindowItem>, String> {
    let icon_cache = Arc::clone(&state.icon_cache);
    let results = tauri::async_runtime::spawn_blocking(move || {
        use x11rb::connection::Connection;
        use x11rb::protocol::xproto::{AtomEnum, ConnectionExt};

        let Ok((conn, screen_num)) = x11rb::connect(None) else {
            return Vec::new();
        };
        let root = conn.setup().roots[screen_num].root;

        let intern = |name: &[u8]| -> Option<u32> {
            conn.intern_atom(false, name)
                .ok()?
                .reply()
                .ok()
                .map(|r| r.atom)
        };

        let Some(atom_client_list) = intern(b"_NET_CLIENT_LIST") else {
            return Vec::new();
        };
        let atom_wm_name = intern(b"_NET_WM_NAME");
        let atom_utf8 = intern(b"UTF8_STRING");
        let atom_desktop = intern(b"_NET_WM_DESKTOP");

        let Ok(prop) = conn
            .get_property(false, root, atom_client_list, AtomEnum::WINDOW, 0, 256)
            .and_then(|c| Ok(c.reply()))
        else {
            return Vec::new();
        };
        let Ok(reply) = prop else {
            return Vec::new();
        };
        let Some(xids) = reply.value32() else {
            return Vec::new();
        };

        let q = query.trim().to_lowercase();
        let terms: Vec<&str> = q.split_whitespace().collect();
        let mut results = Vec::new();

        for xid in xids {
            // Read UTF-8 _NET_WM_NAME, fallback to WM_NAME
            let title = atom_wm_name
                .and_then(|a| {
                    let ty = atom_utf8.unwrap_or(AtomEnum::STRING.into());
                    conn.get_property(false, xid, a, ty, 0, 512)
                        .ok()?
                        .reply()
                        .ok()
                        .map(|r| String::from_utf8_lossy(&r.value).trim().to_string())
                })
                .filter(|s| !s.is_empty())
                .or_else(|| {
                    conn.get_property(false, xid, AtomEnum::WM_NAME, AtomEnum::STRING, 0, 512)
                        .ok()?
                        .reply()
                        .ok()
                        .map(|r| String::from_utf8_lossy(&r.value).trim().to_string())
                })
                .unwrap_or_default();

            if title.is_empty() || title == "Productivity Suite" {
                continue;
            }

            let app_class = conn
                .get_property(false, xid, AtomEnum::WM_CLASS, AtomEnum::STRING, 0, 256)
                .ok()
                .and_then(|c| c.reply().ok())
                .map(|r| {
                    r.value
                        .split(|&b| b == 0)
                        .filter(|s| !s.is_empty())
                        .last()
                        .map(|s| String::from_utf8_lossy(s).to_string())
                        .unwrap_or_default()
                })
                .unwrap_or_default();

            if app_class.eq_ignore_ascii_case("productivity-suite")
                || app_class.eq_ignore_ascii_case("productivity-suite-app")
                || app_class.eq_ignore_ascii_case("productivity-suite-pip")
            {
                continue;
            }

            if !terms.is_empty() {
                let hay = format!("{} {}", title.to_lowercase(), app_class.to_lowercase());
                if !terms.iter().all(|t| hay.contains(t)) {
                    continue;
                }
            }

            let workspace = atom_desktop
                .and_then(|a| {
                    conn.get_property(false, xid, a, AtomEnum::CARDINAL, 0, 1)
                        .ok()?
                        .reply()
                        .ok()
                        .and_then(|r| r.value32().and_then(|mut it| it.next()))
                })
                .map(|d| if d == 0xFFFF_FFFF { 0 } else { d + 1 })
                .unwrap_or(1);

            let icon_key = app_class.to_lowercase();
            let icon_data_url = if icon_key.is_empty() {
                None
            } else if let Ok(mut cache) = icon_cache.lock() {
                cache
                    .entry(icon_key.clone())
                    .or_insert_with(|| mod_launcher::resolve_icon_data_url(&icon_key))
                    .clone()
            } else {
                mod_launcher::resolve_icon_data_url(&icon_key)
            };

            results.push(OpenWindowItem {
                xid,
                title,
                app_class,
                workspace,
                icon_data_url,
            });
        }

        results
    })
    .await
    .unwrap_or_default();
    Ok(results)
}

#[cfg(not(target_os = "linux"))]
#[tauri::command]
async fn list_open_windows(_query: String, _state: State<'_, AppState>) -> Result<Vec<OpenWindowItem>, String> {
    Ok(Vec::new())
}

#[tauri::command]
fn search_browser_tabs(query: String, state: State<'_, AppState>) -> Vec<BrowserTab> {
    state.tab_bridge.search_tabs(&query, 20)
}

#[cfg(target_os = "linux")]
fn query_x11_windows_basic() -> Vec<(u32, String, String)> {
    use x11rb::connection::Connection;
    use x11rb::protocol::xproto::{AtomEnum, ConnectionExt};

    let Ok((conn, screen_num)) = x11rb::connect(None) else {
        return Vec::new();
    };
    let root = conn.setup().roots[screen_num].root;

    let intern = |name: &[u8]| -> Option<u32> {
        conn.intern_atom(false, name)
            .ok()?
            .reply()
            .ok()
            .map(|r| r.atom)
    };

    let Some(atom_client_list) = intern(b"_NET_CLIENT_LIST") else {
        return Vec::new();
    };
    let atom_wm_name = intern(b"_NET_WM_NAME");
    let atom_utf8 = intern(b"UTF8_STRING");

    let Some(reply) = conn
        .get_property(false, root, atom_client_list, AtomEnum::WINDOW, 0, 256)
        .ok()
        .and_then(|c| c.reply().ok())
    else {
        return Vec::new();
    };
    let Some(xids) = reply.value32() else {
        return Vec::new();
    };

    let mut out = Vec::new();
    for xid in xids {
        let title = atom_wm_name
            .and_then(|a| {
                let ty = atom_utf8.unwrap_or(AtomEnum::STRING.into());
                conn.get_property(false, xid, a, ty, 0, 512)
                    .ok()?
                    .reply()
                    .ok()
                    .map(|r| String::from_utf8_lossy(&r.value).trim().to_string())
            })
            .filter(|s| !s.is_empty())
            .or_else(|| {
                conn.get_property(false, xid, AtomEnum::WM_NAME, AtomEnum::STRING, 0, 512)
                    .ok()?
                    .reply()
                    .ok()
                    .map(|r| String::from_utf8_lossy(&r.value).trim().to_string())
            })
            .unwrap_or_default();

        if title.is_empty() || title == "Productivity Suite" {
            continue;
        }

        let app_class = conn
            .get_property(false, xid, AtomEnum::WM_CLASS, AtomEnum::STRING, 0, 256)
            .ok()
            .and_then(|c| c.reply().ok())
            .map(|r| {
                r.value
                    .split(|&b| b == 0)
                    .filter(|s| !s.is_empty())
                    .last()
                    .map(|s| String::from_utf8_lossy(s).to_string())
                    .unwrap_or_default()
            })
            .unwrap_or_default();

        if app_class.eq_ignore_ascii_case("productivity-suite")
            || app_class.eq_ignore_ascii_case("productivity-suite-app")
        {
            continue;
        }
        out.push((xid, title, app_class));
    }
    out
}

#[cfg(target_os = "linux")]
fn switch_to_external_x11_window(xid: u32) {
    // 1. Primary: pure X11 EWMH with _NET_CURRENT_DESKTOP + _NET_ACTIVE_WINDOW (source=2,
    // real ICCCM T_server timestamp) + Raise + SetInputFocus. Works reliably on both
    // GNOME Mutter and Linux Mint Cinnamon (Muffin), where `wmctrl` often gets ignored.
    activate_x11_window_by_id(xid);

    std::thread::sleep(Duration::from_millis(35));
    if is_x11_window_focused(xid) {
        return;
    }

    // 2. Fallback to wmctrl + xdotool if WM still hasn't transferred focus
    let hex_id = format!("0x{xid:08x}");
    let _ = Command::new("wmctrl")
        .args(["-i", "-a", &hex_id])
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status();

    std::thread::sleep(Duration::from_millis(25));
    if !is_x11_window_focused(xid) {
        let _ = Command::new("xdotool")
            .args(["windowactivate", &xid.to_string()])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status();
    }
}

#[cfg(target_os = "linux")]
fn is_pwa_x11_window(app_class: &str) -> bool {
    let c = app_class.to_lowercase();
    c.starts_with("crx_")
        || c.starts_with("chrome-")
        || c.starts_with("coccoc-")
        || c.starts_with("brave-")
        || c.starts_with("msedge-")
        || c.starts_with("ffpwa-")
        || c.starts_with("webapp-")
        || c.contains("__")
}

#[tauri::command]
fn focus_browser_tab(
    browser_id: String,
    browser_name: String,
    tab_id: i64,
    window_id: i64,
    tab_title: Option<String>,
    window_active_title: Option<String>,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<String, String> {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.hide();
    }
    state.tab_bridge.queue_switch(&browser_id, tab_id, window_id);

    // Match the exact non-PWA browser window using either the newly activated `tab_title`
    // OR the window's previous `window_active_title` (so even if the extension takes >100ms
    // to flip the tab title, we STILL jump to the exact right browser window & workspace).
    #[cfg(target_os = "linux")]
    {
        let b_name = browser_name.clone();
        let t_title = tab_title.unwrap_or_default().trim().to_lowercase();
        let prev_title = window_active_title.unwrap_or_default().trim().to_lowercase();
        std::thread::spawn(move || {
            let needle = b_name.to_lowercase().replace(' ', "");
            let b_lower = b_name.to_lowercase();

            let is_browser_match = |title_l: &str, cls_raw: &str| -> bool {
                if is_pwa_x11_window(cls_raw) {
                    return false;
                }
                let cls = cls_raw.to_lowercase().replace('-', "").replace(' ', "");
                cls.contains(&needle)
                    || title_l.contains(&b_lower)
                    || (needle.contains("coccoc") && cls.contains("coc"))
                    || (needle.contains("chrome") && (cls.contains("coc") || cls.contains("chromium")))
                    || (needle.contains("firefox") && (cls.contains("navigator") || cls.contains("mozilla")))
            };

            let mut target_xid = None;
            for wait_ms in [55u64, 110u64] {
                std::thread::sleep(Duration::from_millis(wait_ms));
                let wins: Vec<_> = query_x11_windows_basic()
                    .into_iter()
                    .filter(|(_, _, cls)| !is_pwa_x11_window(cls))
                    .collect();

                // Pass 1: exact browser window matching new tab_title
                if !t_title.is_empty() {
                    if let Some((xid, _, _)) = wins.iter().find(|(_, title, cls)| {
                        let tl = title.to_lowercase();
                        tl.contains(&t_title) && is_browser_match(&tl, cls)
                    }) {
                        target_xid = Some(*xid);
                        break;
                    }
                }

                // Pass 2: exact browser window matching its pre-switch active tab title
                if !prev_title.is_empty() {
                    if let Some((xid, _, _)) = wins.iter().find(|(_, title, cls)| {
                        let tl = title.to_lowercase();
                        tl.contains(&prev_title) && is_browser_match(&tl, cls)
                    }) {
                        target_xid = Some(*xid);
                        break;
                    }
                }

                if wait_ms == 110 {
                    // Pass 3: any non-PWA window whose title contains tab_title or prev_title
                    target_xid = wins
                        .iter()
                        .find(|(_, title, _)| {
                            let tl = title.to_lowercase();
                            (!t_title.is_empty() && tl.contains(&t_title))
                                || (!prev_title.is_empty() && tl.contains(&prev_title))
                        })
                        // Pass 4: fallback to first non-PWA window matching the browser class
                        .or_else(|| {
                            wins.iter().find(|(_, title, cls)| {
                                is_browser_match(&title.to_lowercase(), cls)
                            })
                        })
                        .map(|(xid, _, _)| *xid);
                }
            }

            if let Some(xid) = target_xid {
                switch_to_external_x11_window(xid);
            }
        });
    }

    Ok(format!("Switched to {browser_name} tab."))
}

#[tauri::command]
fn focus_window_by_id(xid: u32, app: AppHandle) -> Result<String, String> {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.hide();
    }
    #[cfg(target_os = "linux")]
    {
        std::thread::spawn(move || {
            // Wait for Mutter to finish unmapping our palette before switching workspace & focusing
            std::thread::sleep(Duration::from_millis(40));
            switch_to_external_x11_window(xid);
        });
    }
    Ok("Switched window.".to_string())
}

#[tauri::command]
fn list_commands(state: State<'_, AppState>) -> Vec<CommandSpec> {
    let has_last = state
        .last_file
        .lock()
        .ok()
        .and_then(|g| g.clone())
        .is_some();

    let mut cmds = vec![
        CommandSpec {
            id: "md2conf.clipboard",
            title: "Convert Clipboard to Confluence".to_string(),
            category: "MD to Confluence",
            icon: "clipboard-check",
            keywords: &[
                "md", "markdown", "confluence", "clipboard", "paste", "rich", "html", "wiki",
            ],
            enabled: true,
        },
        CommandSpec {
            id: "md2conf.dropzone",
            title: "Markdown Drop Zone".to_string(),
            category: "MD to Confluence",
            icon: "file-text",
            keywords: &["drop", "drag", "file", "markdown", "md", "confluence"],
            enabled: true,
        },
        CommandSpec {
            id: "md2conf.pick_file",
            title: "Select Markdown File".to_string(),
            category: "MD to Confluence",
            icon: "folder-open",
            keywords: &["open", "select", "pick", "file", "markdown", "md"],
            enabled: true,
        },
        CommandSpec {
            id: "md2conf.last_file",
            title: "Convert Last Markdown File".to_string(),
            category: "MD to Confluence",
            icon: "history",
            keywords: &["last", "recent", "repeat", "again", "markdown"],
            enabled: has_last,
        },
        CommandSpec {
            id: "clip.history",
            title: "Clipboard History".to_string(),
            category: "Clipboard",
            icon: "clipboard-list",
            keywords: &["clipboard", "history", "paste", "pin", "recent", "copy", "image"],
            enabled: true,
        },
        CommandSpec {
            id: "util.color_picker",
            title: "Screen Color Picker".to_string(),
            category: "Tools",
            icon: "pipette",
            keywords: &["color", "picker", "eyedropper", "hex", "rgb", "screen", "pipette"],
            enabled: true,
        },
        CommandSpec {
            id: "util.window_switcher",
            title: "Window Switcher".to_string(),
            category: "Tools",
            icon: "layers",
            keywords: &["window", "switch", "tab", "focus", "workspace", "alt"],
            enabled: true,
        },
        CommandSpec {
            id: "util.browser_tabs",
            title: "Browser Tabs".to_string(),
            category: "Tools",
            icon: "globe",
            keywords: &["browser", "tabs", "chrome", "coccoc", "firefox", "brave", "edge", "web"],
            enabled: true,
        },
        CommandSpec {
            id: "notes.sticky",
            title: "Sticky Notes Board".to_string(),
            category: "Notes",
            icon: "sticky-note",
            keywords: &["sticky", "notes", "board", "todo", "pin", "ghim", "reminder", "notion"],
            enabled: true,
        },
        CommandSpec {
            id: "notes.sticky_new",
            title: "New Sticky Note".to_string(),
            category: "Notes",
            icon: "plus",
            keywords: &["new", "create", "add", "sticky", "note", "tao", "ghi chu", "todo"],
            enabled: true,
        },
        CommandSpec {
            id: "notes.scratchpad",
            title: "Quick Scratchpad".to_string(),
            category: "Notes",
            icon: "notebook-pen",
            keywords: &["notes", "scratchpad", "markdown", "write", "memo", "draft"],
            enabled: true,
        },
        CommandSpec {
            id: "util.translate",
            title: "English to Vietnamese Dictionary".to_string(),
            category: "Tools",
            icon: "languages",
            keywords: &["translate", "dictionary", "dict", "dich", "tu dien", "english", "vietnamese", "ipa"],
            enabled: true,
        },
        CommandSpec {
            id: "ai.ask",
            title: "Ask AI (BYOK)".to_string(),
            category: "AI",
            icon: "sparkles",
            keywords: &["ai", "ask", "gpt", "gemini", "llm", "chat", "byok", "summarize"],
            enabled: true,
        },
        CommandSpec {
            id: "app.settings",
            title: "Preferences & Settings".to_string(),
            category: "Settings",
            icon: "settings",
            keywords: &["settings", "config", "preferences", "ai", "key", "byok", "extensions", "ime", "wave"],
            enabled: true,
        },
        CommandSpec {
            id: "app.version",
            title: format!("Productivity Suite v{}", env!("CARGO_PKG_VERSION")),
            category: "About",
            icon: "info",
            keywords: &["version", "ver", "about", "info", "build", "semver"],
            enabled: true,
        },
    ];

    if let Ok(usage) = state.usage.lock() {
        cmds.sort_by(|a, b| {
            b.enabled.cmp(&a.enabled).then_with(|| {
                let sa = usage.score(&format!("cmd:{}", a.id));
                let sb = usage.score(&format!("cmd:{}", b.id));
                sb.total_cmp(&sa)
            })
        });
    }

    cmds
}

#[tauri::command]
fn record_command_usage(id: String, state: State<'_, AppState>) {
    if let Ok(mut usage) = state.usage.lock() {
        usage.record(&format!("cmd:{id}"));
    }
}

fn hydrate_app_icon(
    app: &DesktopApp,
    icon_cache: &Arc<Mutex<HashMap<String, Option<String>>>>,
) -> AppSearchItem {
    let icon_data_url = if app.icon_name.is_empty() {
        None
    } else if let Ok(mut cache) = icon_cache.lock() {
        cache
            .entry(app.icon_name.clone())
            .or_insert_with(|| mod_launcher::resolve_icon_data_url(&app.icon_name))
            .clone()
    } else {
        mod_launcher::resolve_icon_data_url(&app.icon_name)
    };

    AppSearchItem {
        id: app.id.clone(),
        name: app.name.clone(),
        exec: app.exec.clone(),
        icon_data_url,
    }
}

#[tauri::command]
async fn search_apps(
    query: String,
    show_all: Option<bool>,
    state: State<'_, AppState>,
) -> Result<Vec<AppSearchItem>, String> {
    let apps_arc = Arc::clone(&state.apps);
    let icon_cache = Arc::clone(&state.icon_cache);
    let usage_arc = Arc::clone(&state.usage);
    let results = tauri::async_runtime::spawn_blocking(move || {
        let q = query.trim().to_lowercase();
        let Ok(apps) = apps_arc.lock() else {
            return Vec::new();
        };
        let usage = usage_arc.lock().ok();

        // When search is empty: show top 4 frequent apps in normal palette, or top 24 in `/a` mode.
        if q.is_empty() {
            if show_all.unwrap_or(false) {
                let mut ranked: Vec<(f64, &DesktopApp)> = apps
                    .iter()
                    .map(|a| {
                        let s = usage
                            .as_ref()
                            .map(|u| u.score(&format!("app:{}", a.id)))
                            .unwrap_or(0.0);
                        (s, a)
                    })
                    .collect();
                ranked.sort_by(|a, b| {
                    b.0.total_cmp(&a.0)
                        .then_with(|| a.1.name.to_lowercase().cmp(&b.1.name.to_lowercase()))
                });
                return ranked
                    .into_iter()
                    .take(24)
                    .map(|(_, a)| hydrate_app_icon(a, &icon_cache))
                    .collect();
            }
            let Some(u) = usage else {
                return Vec::new();
            };
            let top_ids = u.top_with_prefix("app:", 4);
            let mut out = Vec::new();
            for id in top_ids {
                if let Some(app) = apps.iter().find(|a| a.id == id) {
                    out.push(hydrate_app_icon(app, &icon_cache));
                }
            }
            return out;
        }

        let terms: Vec<&str> = q.split_whitespace().collect();
        let mut scored: Vec<(f64, &DesktopApp)> = apps
            .iter()
            .filter_map(|app| {
                let name_l = app.name.to_lowercase();
                let kw_joined = app.keywords.join(" ");
                if !terms
                    .iter()
                    .all(|t| name_l.contains(t) || kw_joined.contains(t))
                {
                    return None;
                }
                let match_score = if name_l == q {
                    200.0
                } else if name_l.starts_with(&q) {
                    120.0
                } else if name_l.split_whitespace().any(|w| w.starts_with(&q)) {
                    70.0
                } else if name_l.contains(&q) {
                    30.0
                } else {
                    10.0
                };
                let frecency = usage
                    .as_ref()
                    .map(|u| u.score(&format!("app:{}", app.id)) * 20.0)
                    .unwrap_or(0.0);
                Some((match_score + frecency, app))
            })
            .collect();

        scored.sort_by(|a, b| {
            b.0.total_cmp(&a.0)
                .then_with(|| a.1.name.to_lowercase().cmp(&b.1.name.to_lowercase()))
        });

        scored
            .into_iter()
            .take(12)
            .map(|(_, a)| hydrate_app_icon(a, &icon_cache))
            .collect()
    })
    .await
    .unwrap_or_default();
    Ok(results)
}

#[tauri::command]
fn launch_desktop_app(
    id: String,
    exec: String,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<String, String> {
    mod_launcher::launch_app(&exec)?;
    if let Ok(mut usage) = state.usage.lock() {
        usage.record(&format!("app:{id}"));
    }
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.hide();
    }
    Ok("Launched application.".to_string())
}

#[tauri::command]
async fn search_local_files(query: String) -> Vec<LocalFileMatch> {
    tauri::async_runtime::spawn_blocking(move || core_context::search_local_files(&query, 8))
        .await
        .unwrap_or_default()
}

#[tauri::command]
async fn get_context_suggestions(
    query: Option<String>,
    state: State<'_, AppState>,
) -> Result<Vec<ContextSuggestion>, String> {
    let cached_snap = if query.as_deref().map(str::trim).unwrap_or("").is_empty() {
        state.latest_clipboard.lock().ok().and_then(|g| g.clone())
    } else {
        None
    };
    Ok(tauri::async_runtime::spawn_blocking(move || {
        if let Some(q) = query {
            let trimmed = q.trim();
            if !trimmed.is_empty() {
                return core_context::detect_clipboard_suggestions(trimmed, None);
            }
        }
        if let Some(snap) = cached_snap {
            return core_context::detect_clipboard_suggestions(&snap.plain, snap.html.as_deref());
        }
        let Ok(snap) = core_clipboard::read_clipboard() else {
            return Vec::new();
        };
        core_context::detect_clipboard_suggestions(&snap.plain, snap.html.as_deref())
    })
    .await
    .unwrap_or_default())
}

#[tauri::command]
fn convert_markdown_text(text: String) -> Result<String, String> {
    if text.trim().is_empty() {
        return convert_clipboard_now();
    }
    let html = mod_md2conf::compile_markdown_to_html(&text);
    core_clipboard::write_rich_html(&html, &text)?;
    Ok("Copied Confluence Rich Text.".to_string())
}

#[tauri::command]
fn format_clipboard_json(text: Option<String>) -> Result<String, String> {
    let raw = match text {
        Some(t) if !t.trim().is_empty() => t,
        _ => core_clipboard::read_clipboard()?.plain,
    };
    let pretty = core_context::format_json_pretty(&raw)?;
    core_clipboard::write_rich_html(&format!("<pre>{pretty}</pre>"), &pretty)?;
    Ok("Formatted JSON copied.".to_string())
}

#[tauri::command]
fn minify_clipboard_json(text: Option<String>) -> Result<String, String> {
    let raw = match text {
        Some(t) if !t.trim().is_empty() => t,
        _ => core_clipboard::read_clipboard()?.plain,
    };
    let mini = core_context::minify_json(&raw)?;
    core_clipboard::write_rich_html(&format!("<pre>{mini}</pre>"), &mini)?;
    Ok("Minified JSON copied.".to_string())
}

#[tauri::command]
fn open_clipboard_url(url: String, app: AppHandle) -> Result<String, String> {
    let trimmed = url.trim();
    let lower = trimmed.to_ascii_lowercase();
    let is_web_or_mail = lower.starts_with("https://")
        || lower.starts_with("http://")
        || lower.starts_with("mailto:");
    let is_local_path = trimmed.starts_with('/') && std::path::Path::new(trimmed).exists();
    if !is_web_or_mail && !is_local_path {
        return Err("Blocked unsupported URL scheme.".to_string());
    }
    Command::new("xdg-open")
        .arg(trimmed)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| format!("Failed to open: {e}"))?;
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.hide();
    }
    Ok("Opened.".to_string())
}

#[tauri::command]
fn reveal_file_in_folder(path: String, app: AppHandle) -> Result<String, String> {
    let target = PathBuf::from(&path);
    open_folder_for_path(&target);
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.hide();
    }
    Ok("Opened containing folder.".to_string())
}

#[tauri::command]
fn open_telegram_chat(query: String, app: AppHandle) -> Result<String, String> {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.hide();
    }
    let trimmed = query.trim().to_string();

    // Direct @username or t.me/username jump via official tg:// URI handler
    if let Some(rest) = trimmed
        .strip_prefix('@')
        .or_else(|| trimmed.strip_prefix("https://t.me/"))
        .or_else(|| trimmed.strip_prefix("t.me/"))
    {
        let user = rest.trim().split('/').next().unwrap_or("");
        if !user.is_empty() {
            let uri = format!("tg://resolve?domain={user}");
            let _ = Command::new("xdg-open")
                .arg(&uri)
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .spawn();
            return Ok(format!("Opened Telegram @{user}."));
        }
    }

    // Focus existing Telegram Desktop window (or launch via tg://) and paste query into Telegram search (Ctrl+F)
    #[cfg(target_os = "linux")]
    {
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(40));
            let wins = query_x11_windows_basic();
            let tg_xid = wins
                .iter()
                .find(|(_, title, cls)| {
                    cls.to_lowercase().contains("telegram")
                        || title.to_lowercase().contains("telegram")
                })
                .map(|(xid, _, _)| *xid);

            if let Some(xid) = tg_xid {
                switch_to_external_x11_window(xid);
            } else {
                let _ = Command::new("xdg-open")
                    .arg("tg://")
                    .stdin(Stdio::null())
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .spawn();
                std::thread::sleep(Duration::from_millis(600));
            }

            if !trimmed.is_empty() {
                // Press Escape first to exit any open chat so Ctrl+F focuses Telegram's
                // Global Chat Search sidebar, then type the query directly via xdotool
                // (never touching or polluting the user's clipboard).
                std::thread::sleep(Duration::from_millis(120));
                let _ = Command::new("xdotool")
                    .args(["key", "--clearmodifiers", "Escape"])
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .status();
                std::thread::sleep(Duration::from_millis(70));
                let _ = Command::new("xdotool")
                    .args(["key", "--clearmodifiers", "ctrl+f"])
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .status();
                std::thread::sleep(Duration::from_millis(80));
                let _ = Command::new("xdotool")
                    .args(["key", "--clearmodifiers", "ctrl+a"])
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .status();
                std::thread::sleep(Duration::from_millis(40));
                let _ = Command::new("xdotool")
                    .args(["type", "--clearmodifiers", "--delay", "12", "--", &trimmed])
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .status();
                // Wait briefly for Telegram to filter chats, then press Return to enter the top match
                std::thread::sleep(Duration::from_millis(220));
                let _ = Command::new("xdotool")
                    .args(["key", "--clearmodifiers", "Return"])
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .status();
            }
        });
    }

    Ok("Switched to Telegram.".to_string())
}

#[tauri::command]
fn convert_clipboard_timestamp(secs: String) -> Result<String, String> {
    let output = Command::new("date")
        .args(["-d", &format!("@{secs}"), "+%Y-%m-%d %H:%M:%S %Z"])
        .output()
        .map_err(|e| format!("Failed to format timestamp: {e}"))?;
    if !output.status.success() {
        return Err("Invalid Unix timestamp.".to_string());
    }
    let formatted = String::from_utf8_lossy(&output.stdout).trim().to_string();
    core_clipboard::write_rich_html(&format!("<p>{formatted}</p>"), &formatted)?;
    Ok(format!("Copied {formatted}"))
}

#[tauri::command]
fn list_clipboard_history(
    query: String,
    filter_type: Option<String>,
    state: State<'_, AppState>,
) -> Vec<HistoryItem> {
    state
        .history
        .lock()
        .map(|s| s.list_filtered(&query, filter_type.as_deref()))
        .unwrap_or_default()
}

#[tauri::command]
fn copy_history_item(
    id: u64,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<String, String> {
    let item = state
        .history
        .lock()
        .ok()
        .and_then(|s| s.get(id))
        .ok_or_else(|| "History item not found.".to_string())?;

    if let Some(img_path) = item.image_path.as_deref() {
        let bytes = fs::read(img_path).map_err(|e| format!("Failed to read image: {e}"))?;
        core_clipboard::write_image_png(&bytes)?;
        if let Some(win) = app.get_webview_window("main") {
            hide_main_window_clean(&app, &win);
        }
        return Ok("Copied image to clipboard.".to_string());
    }

    if let Some(html) = item.html.as_deref() {
        core_clipboard::write_rich_html(html, &item.plain)?;
    } else {
        core_clipboard::write_plain_text(&item.plain)?;
    }
    if let Some(win) = app.get_webview_window("main") {
        hide_main_window_clean(&app, &win);
    }
    Ok("Copied to clipboard.".to_string())
}

pub(crate) fn base64_encode_bytes(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        out.push(if chunk.len() > 1 { TABLE[((n >> 6) & 63) as usize] as char } else { '=' });
        out.push(if chunk.len() > 2 { TABLE[(n & 63) as usize] as char } else { '=' });
    }
    out
}

pub(crate) fn generate_file_thumbnail_data_url(path_str: &str) -> Option<String> {
    let path = PathBuf::from(path_str);
    if !path.is_file() {
        return None;
    }
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();

    match ext.as_str() {
        "png" | "jpg" | "jpeg" | "webp" | "gif" | "svg" => {
            let bytes = fs::read(&path).ok()?;
            if bytes.is_empty() || bytes.len() > 8_000_000 {
                return None;
            }
            let mime = match ext.as_str() {
                "png" => "image/png",
                "jpg" | "jpeg" => "image/jpeg",
                "webp" => "image/webp",
                "gif" => "image/gif",
                "svg" => "image/svg+xml",
                _ => return None,
            };
            Some(format!("data:{mime};base64,{}", base64_encode_bytes(&bytes)))
        }
        "pdf" => {
            let stamp = now_millis();
            let prefix = std::env::temp_dir().join(format!("ps_pdf_thumb_{stamp}"));
            let status = Command::new("timeout")
                .args(["-k", "0.5", "3", "pdftoppm", "-png", "-f", "1", "-l", "1", "-scale-to", "128"])
                .arg(&path)
                .arg(&prefix)
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status()
                .ok()?;
            if !status.success() {
                return None;
            }
            let prefix_str = prefix.to_string_lossy().into_owned();
            let mut png_path = None;
            for suffix in ["-1.png", "-01.png", "-001.png", ".png"] {
                let cand = PathBuf::from(format!("{prefix_str}{suffix}"));
                if cand.is_file() {
                    png_path = Some(cand);
                    break;
                }
            }
            let cand = png_path?;
            let bytes = fs::read(&cand).ok()?;
            let _ = fs::remove_file(&cand);
            Some(format!(
                "data:image/png;base64,{}",
                base64_encode_bytes(&bytes)
            ))
        }
        "mp4" | "mov" | "mkv" | "webm" | "avi" | "m4v" => {
            let stamp = now_millis();
            let out_png = std::env::temp_dir().join(format!("ps_vid_thumb_{stamp}.png"));
            let ok_thumb = Command::new("timeout")
                .args(["-k", "0.5", "3", "ffmpegthumbnailer", "-i"])
                .arg(&path)
                .arg("-o")
                .arg(&out_png)
                .args(["-s", "128", "-q", "8"])
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status()
                .map(|s| s.success() && out_png.is_file())
                .unwrap_or(false);

            if !ok_thumb {
                let _ = Command::new("timeout")
                    .args(["-k", "0.5", "3", "ffmpeg", "-y", "-ss", "00:00:01", "-i"])
                    .arg(&path)
                    .args(["-frames:v", "1", "-vf", "scale=128:-1"])
                    .arg(&out_png)
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .status();
            }

            if !out_png.is_file() {
                return None;
            }
            let bytes = fs::read(&out_png).ok()?;
            let _ = fs::remove_file(&out_png);
            Some(format!(
                "data:image/png;base64,{}",
                base64_encode_bytes(&bytes)
            ))
        }
        _ => None,
    }
}

#[tauri::command]
async fn get_file_thumbnail_data_url(path: String, state: State<'_, AppState>) -> Result<Option<String>, String> {
    let thumb_cache = Arc::clone(&state.thumb_cache);
    let res = tauri::async_runtime::spawn_blocking(move || {
        if let Ok(cache) = thumb_cache.lock() {
            if let Some(cached) = cache.get(&path) {
                return cached.clone();
            }
        }
        let generated = generate_file_thumbnail_data_url(&path);
        if let Ok(mut cache) = thumb_cache.lock() {
            cache.insert(path, generated.clone());
        }
        generated
    })
    .await
    .unwrap_or(None);
    Ok(res)
}

#[tauri::command]
fn get_history_image_data_url(id: u64, state: State<'_, AppState>) -> Option<String> {
    let img_path = state
        .history
        .lock()
        .ok()
        .and_then(|s| s.get(id))
        .and_then(|i| i.image_path)?;
    let bytes = fs::read(&img_path).ok()?;
    if bytes.is_empty() || bytes.len() > 20_000_000 {
        return None;
    }
    Some(format!("data:image/png;base64,{}", base64_encode_bytes(&bytes)))
}

pub(crate) fn base64_decode_bytes(input: &str) -> Result<Vec<u8>, String> {
    let mut out = Vec::with_capacity(input.len() * 3 / 4);
    let mut buf: u32 = 0;
    let mut bits: u32 = 0;
    for b in input.bytes() {
        let val = match b {
            b'A'..=b'Z' => b - b'A',
            b'a'..=b'z' => b - b'a' + 26,
            b'0'..=b'9' => b - b'0' + 52,
            b'+' => 62,
            b'/' => 63,
            b'=' | b'\n' | b'\r' | b' ' | b'\t' => continue,
            _ => return Err("Invalid base64 character.".to_string()),
        };
        buf = (buf << 6) | (val as u32);
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push(((buf >> bits) & 0xFF) as u8);
        }
    }
    Ok(out)
}

fn default_image_save_path(prefix: &str) -> PathBuf {
    let stamp = chrono::Local::now().format("%Y%m%d-%H%M%S");
    let base_dir = std::env::var("HOME")
        .map(|h| {
            let home = PathBuf::from(&h);
            let pics = home.join("Pictures");
            if pics.is_dir() {
                return pics;
            }
            let downloads = home.join("Downloads");
            if downloads.is_dir() {
                return downloads;
            }
            home
        })
        .unwrap_or_else(|_| PathBuf::from("/tmp"));
    base_dir.join(format!("{prefix}-{stamp}.png"))
}

async fn run_async_png_save_dialog(
    app: &AppHandle,
    state: &AppState,
    title: &str,
    default_dest: &PathBuf,
) -> Option<PathBuf> {
    state.dialog_open.store(true, Ordering::SeqCst);
    let mut was_fs = false;
    if let Some(win) = app.get_webview_window("main") {
        was_fs = win.is_fullscreen().unwrap_or(false);
        let _ = win.set_always_on_top(false);
        if was_fs {
            let _ = win.set_fullscreen(false);
        }
        let _ = win.hide();
    }
    let _ = tauri::async_runtime::spawn_blocking(|| {
        std::thread::sleep(Duration::from_millis(60));
    })
    .await;

    let mut dialog = rfd::AsyncFileDialog::new()
        .set_title(title)
        .add_filter("PNG Image", &["png"]);
    if let Some(name) = default_dest.file_name().and_then(|s| s.to_str()) {
        dialog = dialog.set_file_name(name);
    }
    if let Some(parent) = default_dest.parent() {
        dialog = dialog.set_directory(parent);
    }
    let picked = dialog.save_file().await.map(|f| f.path().to_path_buf());

    restore_window_after_dialog(app, state);
    if was_fs {
        if let Some(win) = app.get_webview_window("main") {
            let _ = win.set_fullscreen(true);
        }
    }
    picked
}

#[tauri::command]
async fn save_history_image_to_file(
    id: u64,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<String, String> {
    let png_bytes = {
        let store = state
            .history
            .lock()
            .map_err(|_| "History lock failed.".to_string())?;
        let item = store
            .get(id)
            .ok_or_else(|| "History item not found.".to_string())?;
        let img_path = item
            .image_path
            .as_deref()
            .ok_or_else(|| "Selected history item is not an image.".to_string())?;
        fs::read(img_path).map_err(|e| format!("Failed to read image: {e}"))?
    };

    let default_dest = default_image_save_path("clipboard");
    match run_async_png_save_dialog(&app, &state, "Save Clipboard Image as PNG", &default_dest).await
    {
        Some(mut dest) => {
            if dest.extension().is_none() {
                dest.set_extension("png");
            }
            fs::write(&dest, &png_bytes).map_err(|e| format!("Failed to save image: {e}"))?;
            Ok(format!("Saved image to {}", dest.display()))
        }
        None => Err("Save cancelled.".to_string()),
    }
}

#[tauri::command]
async fn save_edited_image_data_url(
    data_url: String,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<String, String> {
    let b64 = data_url
        .strip_prefix("data:image/png;base64,")
        .unwrap_or(data_url.as_str());
    let png_bytes = base64_decode_bytes(b64)?;

    let default_dest = default_image_save_path("edited-clipboard");
    match run_async_png_save_dialog(&app, &state, "Save Edited Image as PNG", &default_dest).await
    {
        Some(mut dest) => {
            if dest.extension().is_none() {
                dest.set_extension("png");
            }
            fs::write(&dest, &png_bytes).map_err(|e| format!("Failed to save image: {e}"))?;
            Ok(format!("Saved image to {}", dest.display()))
        }
        None => Err("Save cancelled.".to_string()),
    }
}

#[tauri::command]
fn copy_edited_image_data_url(
    data_url: String,
    width: usize,
    height: usize,
    state: State<'_, AppState>,
) -> Result<String, String> {
    let b64 = data_url
        .strip_prefix("data:image/png;base64,")
        .unwrap_or(data_url.as_str());
    let png_bytes = base64_decode_bytes(b64)?;
    core_clipboard::write_image_png(&png_bytes)?;
    if let Ok(mut store) = state.history.lock() {
        store.record_image(&png_bytes, width, height);
    }
    Ok(format!("Copied edited PNG ({width}×{height}) to clipboard."))
}

fn open_folder_for_path(path: &PathBuf) {
    let target = if path.is_dir() {
        path.clone()
    } else {
        path.parent()
            .map(PathBuf::from)
            .unwrap_or_else(|| path.clone())
    };
    let _ = Command::new("xdg-open")
        .arg(&target)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn();
}

fn pick_file_native(title: &str, filter_label: &str, exts: &[&str]) -> Option<PathBuf> {
    #[cfg(target_os = "linux")]
    {
        let patterns = exts
            .iter()
            .flat_map(|e| [format!("*.{e}"), format!("*.{}", e.to_uppercase())])
            .collect::<Vec<_>>()
            .join(" ");
        let filter_arg = format!("{filter_label} | {patterns}");
        if let Ok(out) = Command::new("zenity")
            .args([
                "--file-selection",
                "--title",
                title,
                "--file-filter",
                &filter_arg,
            ])
            .output()
        {
            if out.status.success() {
                let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
                if !s.is_empty() {
                    return Some(PathBuf::from(s));
                }
            }
            return None;
        }
        if let Ok(out) = Command::new("kdialog")
            .args(["--getopenfilename", ".", &patterns, "--title", title])
            .output()
        {
            if out.status.success() {
                let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
                if !s.is_empty() {
                    return Some(PathBuf::from(s));
                }
            }
            return None;
        }
    }

    rfd::FileDialog::new()
        .set_title(title)
        .add_filter(filter_label, exts)
        .pick_file()
}

fn save_file_native(title: &str, default_path: &PathBuf, ext: &str) -> Option<PathBuf> {
    #[cfg(target_os = "linux")]
    {
        let default_str = default_path.to_string_lossy().into_owned();
        if let Ok(out) = Command::new("zenity")
            .args([
                "--file-selection",
                "--save",
                "--confirm-overwrite",
                "--title",
                title,
                "--filename",
                &default_str,
            ])
            .output()
        {
            if out.status.success() {
                let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
                if !s.is_empty() {
                    return Some(PathBuf::from(s));
                }
            }
            return None;
        }
        if let Ok(out) = Command::new("kdialog")
            .args(["--getsavefilename", &default_str, "--title", title])
            .output()
        {
            if out.status.success() {
                let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
                if !s.is_empty() {
                    return Some(PathBuf::from(s));
                }
            }
            return None;
        }
    }

    let mut dialog = rfd::FileDialog::new()
        .set_title(title)
        .add_filter(ext.to_uppercase(), &[ext]);
    if let Some(name) = default_path.file_name().and_then(|s| s.to_str()) {
        dialog = dialog.set_file_name(name);
    }
    if let Some(parent) = default_path.parent() {
        dialog = dialog.set_directory(parent);
    }
    dialog.save_file()
}

fn prepare_window_for_dialog(app: &AppHandle, state: &AppState) -> bool {
    state.dialog_open.store(true, Ordering::SeqCst);
    let mut was_fs = false;
    if let Some(win) = app.get_webview_window("main") {
        was_fs = win.is_fullscreen().unwrap_or(false);
        let _ = win.set_always_on_top(false);
        if was_fs {
            let _ = win.set_fullscreen(false);
            let _ = win.hide();
        }
    }
    was_fs
}

fn restore_window_after_dialog(app: &AppHandle, state: &AppState) {
    state.last_shown_ms.store(now_millis(), Ordering::SeqCst);
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.set_always_on_top(true);
        let _ = win.set_focus();
        #[cfg(target_os = "linux")]
        if let Some(xid) = get_x11_window_id(&win) {
            activate_x11_window_by_id(xid);
        }
    }
    state.dialog_open.store(false, Ordering::SeqCst);
}

#[tauri::command]
fn convert_history_item_to_confluence(
    id: u64,
    state: State<'_, AppState>,
) -> Result<String, String> {
    let item = state
        .history
        .lock()
        .ok()
        .and_then(|s| s.get(id))
        .ok_or_else(|| "History item not found.".to_string())?;

    let payload = mod_md2conf::convert_smart(item.html.as_deref(), &item.plain)?;
    core_clipboard::write_rich_html(&payload.html, &payload.plain)?;
    Ok("Copied as Confluence Rich Text.".to_string())
}

#[tauri::command]
fn toggle_pin_history_item(id: u64, state: State<'_, AppState>) -> Result<bool, String> {
    state
        .history
        .lock()
        .map_err(|_| "History lock failed.".to_string())?
        .toggle_pin(id)
        .ok_or_else(|| "History item not found.".to_string())
}

#[tauri::command]
fn delete_history_item(id: u64, state: State<'_, AppState>) -> Result<bool, String> {
    Ok(state
        .history
        .lock()
        .map_err(|_| "History lock failed.".to_string())?
        .delete(id))
}

#[tauri::command]
fn clear_unpinned_history(state: State<'_, AppState>) -> Result<(), String> {
    state
        .history
        .lock()
        .map_err(|_| "History lock failed.".to_string())?
        .clear_unpinned();
    Ok(())
}

#[tauri::command]
fn convert_clipboard_now() -> Result<String, String> {
    let snap = core_clipboard::read_clipboard()?;
    let payload = mod_md2conf::convert_smart(snap.html.as_deref(), &snap.plain)?;
    core_clipboard::write_rich_html(&payload.html, &payload.plain)?;

    if payload.mode == "browser-html" {
        Ok("Copied normalized Rich Text.".to_string())
    } else {
        Ok("Copied Confluence Rich Text.".to_string())
    }
}

fn convert_file_inner(path: &str, state: &AppState) -> Result<String, String> {
    let file_path = PathBuf::from(path);
    if !file_path.is_file() {
        return Err(format!("Not a valid file: {path}"));
    }
    let content = fs::read_to_string(&file_path)
        .map_err(|e| format!("Failed to read file: {e}"))?;
    if content.trim().is_empty() {
        return Err("The selected file is empty.".to_string());
    }

    let html = mod_md2conf::compile_markdown_to_html(&content);
    core_clipboard::write_rich_html(&html, &content)?;

    if let Ok(mut guard) = state.last_file.lock() {
        *guard = Some(path.to_string());
    }

    let name = file_path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("file");
    Ok(format!("Copied {name} as Rich Text."))
}

#[tauri::command]
fn convert_markdown_file(path: String, state: State<'_, AppState>) -> Result<String, String> {
    convert_file_inner(&path, &state)
}

#[tauri::command]
fn convert_last_file(state: State<'_, AppState>) -> Result<String, String> {
    let last = state
        .last_file
        .lock()
        .ok()
        .and_then(|g| g.clone())
        .ok_or_else(|| "No previous Markdown file.".to_string())?;
    convert_file_inner(&last, &state)
}

#[tauri::command]
fn pick_and_convert_file(state: State<'_, AppState>, app: AppHandle) -> Result<String, String> {
    state.dialog_open.store(true, Ordering::SeqCst);
    let picked = pick_file_native("Select Markdown File", "Markdown files", &["md", "markdown"]);
    let result = match picked {
        Some(path) => convert_file_inner(&path.to_string_lossy(), &state),
        None => Err("Cancelled.".to_string()),
    };
    restore_window_after_dialog(&app, &state);
    result
}

#[tauri::command]
fn copy_plain_text(text: String) -> Result<String, String> {
    core_clipboard::write_rich_html(&format!("<p>{text}</p>"), &text)?;
    Ok(format!("Copied {text}"))
}

#[tauri::command]
async fn has_blur_my_shell() -> bool {
    #[cfg(target_os = "linux")]
    {
        use std::sync::OnceLock;
        use std::time::Instant;

        static CACHE: OnceLock<Mutex<Option<(Instant, bool)>>> = OnceLock::new();
        let lock = CACHE.get_or_init(|| Mutex::new(None));
        if let Ok(guard) = lock.lock() {
            if let Some((ts, val)) = *guard {
                if ts.elapsed() < Duration::from_secs(300) {
                    return val;
                }
            }
        }

        let detected = tauri::async_runtime::spawn_blocking(detect_blur_my_shell_live)
            .await
            .unwrap_or(false);
        if let Ok(mut guard) = lock.lock() {
            *guard = Some((Instant::now(), detected));
        }
        return detected;
    }
    #[cfg(not(target_os = "linux"))]
    {
        false
    }
}

#[cfg(target_os = "linux")]
fn detect_blur_my_shell_live() -> bool {
    let desktop = std::env::var("XDG_CURRENT_DESKTOP").unwrap_or_default();
    if !desktop.to_lowercase().contains("gnome") {
        return false;
    }

    let enabled = Command::new("gsettings")
        .args(["get", "org.gnome.shell", "enabled-extensions"])
        .output()
        .ok()
        .filter(|o| o.status.success())
        .map(|o| String::from_utf8_lossy(&o.stdout).to_lowercase())
        .unwrap_or_default();

    if !enabled.contains("blur-my-shell") {
        return false;
    }

    let dump = Command::new("dconf")
        .args([
            "dump",
            "/org/gnome/shell/extensions/blur-my-shell/applications/",
        ])
        .output()
        .ok()
        .filter(|o| o.status.success())
        .map(|o| String::from_utf8_lossy(&o.stdout).to_lowercase())
        .unwrap_or_default();

    // Blur my Shell defaults applications blur to true unless explicitly set to false.
    if dump.contains("blur=false") {
        return false;
    }

    // If Blur my Shell is in whitelist-only mode (enable-all=false), verify our app is listed.
    if dump.contains("enable-all=false")
        && !dump.contains("productivity-suite")
        && !dump.contains("md2conf")
    {
        return false;
    }

    true
}

#[tauri::command]
fn hide_main_window(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("main") {
        hide_main_window_clean(&app, &win);
    }
    Ok(())
}

/// Safe recursive-descent arithmetic evaluator for Raycast-style inline Quick Calculator.
#[tauri::command]
fn evaluate_calc(query: String) -> Option<CalcResult> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return None;
    }

    let lower = trimmed.to_lowercase();
    if let Some(rest) = lower.strip_suffix("px to rem") {
        if let Ok(px) = rest.trim().parse::<f64>() {
            return Some(CalcResult {
                expression: trimmed.to_string(),
                formatted: format!("{}rem", format_number(px / 16.0)),
                hint: "CSS rem (base 16px)".to_string(),
            });
        }
    }
    if let Some(rest) = lower.strip_suffix("rem to px") {
        if let Ok(rem) = rest.trim().parse::<f64>() {
            return Some(CalcResult {
                expression: trimmed.to_string(),
                formatted: format!("{}px", format_number(rem * 16.0)),
                hint: "CSS px (base 16px)".to_string(),
            });
        }
    }

    if !trimmed
        .chars()
        .any(|c| matches!(c, '+' | '-' | '*' | '/' | '^' | '%'))
    {
        return None;
    }

    let tokens = tokenize_expr(trimmed)?;
    let mut pos = 0;
    let val = parse_add_sub(&tokens, &mut pos)?;
    if pos != tokens.len() || !val.is_finite() {
        return None;
    }

    Some(CalcResult {
        expression: trimmed.to_string(),
        formatted: format_number(val),
        hint: "Calculator".to_string(),
    })
}

#[derive(Debug, Clone, Copy)]
enum Tok {
    Num(f64),
    Plus,
    Minus,
    Star,
    Slash,
    Percent,
    Caret,
    LParen,
    RParen,
}

fn tokenize_expr(s: &str) -> Option<Vec<Tok>> {
    let bytes = s.as_bytes();
    let mut i = 0;
    let mut out = Vec::new();
    while i < bytes.len() {
        match bytes[i] {
            b' ' | b'\t' => i += 1,
            b'+' => {
                out.push(Tok::Plus);
                i += 1;
            }
            b'-' => {
                out.push(Tok::Minus);
                i += 1;
            }
            b'*' => {
                out.push(Tok::Star);
                i += 1;
            }
            b'/' => {
                out.push(Tok::Slash);
                i += 1;
            }
            b'%' => {
                out.push(Tok::Percent);
                i += 1;
            }
            b'^' => {
                out.push(Tok::Caret);
                i += 1;
            }
            b'(' => {
                out.push(Tok::LParen);
                i += 1;
            }
            b')' => {
                out.push(Tok::RParen);
                i += 1;
            }
            b'0'..=b'9' | b'.' => {
                let start = i;
                while i < bytes.len() && (bytes[i].is_ascii_digit() || bytes[i] == b'.') {
                    i += 1;
                }
                let n = s[start..i].parse::<f64>().ok()?;
                out.push(Tok::Num(n));
            }
            _ => return None,
        }
    }
    Some(out)
}

fn parse_add_sub(toks: &[Tok], pos: &mut usize) -> Option<f64> {
    let mut lhs = parse_mul_div(toks, pos)?;
    while *pos < toks.len() {
        match toks[*pos] {
            Tok::Plus => {
                *pos += 1;
                lhs += parse_mul_div(toks, pos)?;
            }
            Tok::Minus => {
                *pos += 1;
                lhs -= parse_mul_div(toks, pos)?;
            }
            _ => break,
        }
    }
    Some(lhs)
}

fn parse_mul_div(toks: &[Tok], pos: &mut usize) -> Option<f64> {
    let mut lhs = parse_pow(toks, pos)?;
    while *pos < toks.len() {
        match toks[*pos] {
            Tok::Star => {
                *pos += 1;
                lhs *= parse_pow(toks, pos)?;
            }
            Tok::Slash => {
                *pos += 1;
                let rhs = parse_pow(toks, pos)?;
                if rhs == 0.0 {
                    return None;
                }
                lhs /= rhs;
            }
            Tok::Percent => {
                *pos += 1;
                let rhs = parse_pow(toks, pos)?;
                if rhs == 0.0 {
                    return None;
                }
                lhs %= rhs;
            }
            _ => break,
        }
    }
    Some(lhs)
}

fn parse_pow(toks: &[Tok], pos: &mut usize) -> Option<f64> {
    let base = parse_unary(toks, pos)?;
    if *pos < toks.len() {
        if let Tok::Caret = toks[*pos] {
            *pos += 1;
            let exp = parse_pow(toks, pos)?;
            return Some(base.powf(exp));
        }
    }
    Some(base)
}

fn parse_unary(toks: &[Tok], pos: &mut usize) -> Option<f64> {
    if *pos < toks.len() {
        match toks[*pos] {
            Tok::Minus => {
                *pos += 1;
                return Some(-parse_unary(toks, pos)?);
            }
            Tok::Plus => {
                *pos += 1;
                return parse_unary(toks, pos);
            }
            _ => {}
        }
    }
    parse_primary(toks, pos)
}

fn parse_primary(toks: &[Tok], pos: &mut usize) -> Option<f64> {
    if *pos >= toks.len() {
        return None;
    }
    match toks[*pos] {
        Tok::Num(n) => {
            *pos += 1;
            Some(n)
        }
        Tok::LParen => {
            *pos += 1;
            let val = parse_add_sub(toks, pos)?;
            if matches!(toks.get(*pos), Some(Tok::RParen)) {
                *pos += 1;
                Some(val)
            } else {
                None
            }
        }
        _ => None,
    }
}

fn format_number(n: f64) -> String {
    if (n - n.round()).abs() < 1e-9 {
        format!("{:.0}", n.round())
    } else {
        let s = format!("{n:.6}");
        s.trim_end_matches('0').trim_end_matches('.').to_string()
    }
}

fn active_cursor_monitor(win: &tauri::WebviewWindow) -> Option<tauri::Monitor> {
    if let (Ok(cursor), Ok(monitors)) = (win.cursor_position(), win.available_monitors()) {
        if let Some(mon) = monitors.into_iter().find(|m| {
            let pos = m.position();
            let size = m.size();
            let x0 = pos.x as f64;
            let y0 = pos.y as f64;
            let x1 = x0 + size.width as f64;
            let y1 = y0 + size.height as f64;
            cursor.x >= x0 && cursor.x < x1 && cursor.y >= y0 && cursor.y < y1
        }) {
            return Some(mon);
        }
    }
    win.current_monitor()
        .ok()
        .flatten()
        .or_else(|| win.primary_monitor().ok().flatten())
}

#[cfg(target_os = "linux")]
fn get_gnome_wayland_cursor_position() -> Option<(f64, f64)> {
    let is_wayland_gnome = std::env::var("XDG_SESSION_TYPE")
        .map(|v| v.eq_ignore_ascii_case("wayland"))
        .unwrap_or(false)
        && std::env::var("XDG_CURRENT_DESKTOP")
            .map(|v| v.to_lowercase().contains("gnome"))
            .unwrap_or(false);
    if !is_wayland_gnome {
        return None;
    }
    let conn = gtk::gio::bus_get_sync(
        gtk::gio::BusType::Session,
        gtk::gio::Cancellable::NONE,
    )
    .ok()?;
    let reply = conn
        .call_sync(
            Some("org.gnome.Shell"),
            "/com/thuongbm/ProductivitySuite/Wiggle",
            "com.thuongbm.ProductivitySuite.Wiggle",
            "GetCursorPosition",
            None,
            Some(gtk::glib::VariantTy::new("(ii)").ok()?),
            gtk::gio::DBusCallFlags::NONE,
            120,
            gtk::gio::Cancellable::NONE,
        )
        .ok()?;
    let x = reply.child_value(0).get::<i32>()? as f64;
    let y = reply.child_value(1).get::<i32>()? as f64;
    Some((x, y))
}

fn position_on_cursor_monitor(win: &tauri::WebviewWindow) {
    #[cfg(target_os = "linux")]
    let cursor = get_gnome_wayland_cursor_position()
        .or_else(|| win.cursor_position().ok().map(|p| (p.x, p.y)));
    #[cfg(not(target_os = "linux"))]
    let cursor = win.cursor_position().ok().map(|p| (p.x, p.y));

    let Some((cursor_x, cursor_y)) = cursor else {
        let _ = win.center();
        return;
    };
    let Ok(monitors) = win.available_monitors() else {
        let _ = win.center();
        return;
    };
    let win_size = win
        .outer_size()
        .unwrap_or(tauri::PhysicalSize::new(740, 470));

    let target = monitors.into_iter().find(|m| {
        let pos = m.position();
        let size = m.size();
        let x0 = pos.x as f64;
        let y0 = pos.y as f64;
        let x1 = x0 + size.width as f64;
        let y1 = y0 + size.height as f64;
        cursor_x >= x0 && cursor_x < x1 && cursor_y >= y0 && cursor_y < y1
    });

    if let Some(mon) = target {
        let mpos = mon.position();
        let msize = mon.size();
        let x = mpos.x + ((msize.width as i32 - win_size.width as i32) / 2).max(0);
        let y = mpos.y + ((msize.height as i32 - win_size.height as i32) / 3).max(0);
        let _ = win.set_position(tauri::PhysicalPosition::new(x, y));
    } else {
        let _ = win.center();
    }
}

/// Extract the X11 window ID from a Tauri WebviewWindow on Linux.
#[cfg(target_os = "linux")]
pub(crate) fn get_x11_window_id(win: &tauri::WebviewWindow) -> Option<u32> {
    use raw_window_handle::{HasWindowHandle, RawWindowHandle};
    let handle = win.window_handle().ok()?;
    match handle.as_raw() {
        RawWindowHandle::Xlib(h) => Some(h.window as u32),
        RawWindowHandle::Xcb(h) => Some(h.window.get()),
        _ => None,
    }
}

/// Force GTK3 + WebKit2GTK to emit a fresh focus-in event into the WebProcess.
/// Clearing GtkWindow's cached focus widget first (`set_focus(None)`) ensures
/// `wv.inner().grab_focus()` is NEVER a no-op after a hide()/show() cycle,
/// without calling `present_with_time(0)` (so Blur my Shell stays intact).
#[cfg(target_os = "linux")]
fn grab_gtk_webview_focus(win: &tauri::WebviewWindow) {
    use gtk::prelude::{GtkWindowExt, WidgetExt};

    if let Ok(gtk_win) = win.gtk_window() {
        gtk_win.set_focus(Option::<&gtk::Widget>::None);
    }
    let _ = win.with_webview(|wv| {
        wv.inner().grab_focus();
    });
}

/// Isolate floating PiP windows from the main launcher so GNOME / Blur My Shell
/// does not apply the launcher's frosted-glass blur to transparent PiP widgets.
#[cfg(target_os = "linux")]
fn configure_pip_linux_window(win: &tauri::WebviewWindow) {
    use gtk::prelude::{GtkWindowExt, WidgetExt};
    use x11rb::connection::Connection;
    use x11rb::protocol::xproto::{AtomEnum, ConnectionExt, PropMode};
    use x11rb::wrapper::ConnectionExt as _;

    if let Ok(gtk_win) = win.gtk_window() {
        gtk_win.set_type_hint(gtk::gdk::WindowTypeHint::Utility);
        gtk_win.set_role("productivity-suite-pip");
        if !gtk_win.is_realized() {
            gtk_win.realize();
        }
    }

    if let Some(xid) = get_x11_window_id(win) {
        if let Ok((conn, _)) = x11rb::connect(None) {
            let _ = conn.change_property8(
                PropMode::REPLACE,
                xid,
                AtomEnum::WM_CLASS,
                AtomEnum::STRING,
                b"productivity-suite-pip\0Productivity-Suite-PiP\0",
            );
            if let (Ok(wt), Ok(util)) = (
                conn.intern_atom(false, b"_NET_WM_WINDOW_TYPE"),
                conn.intern_atom(false, b"_NET_WM_WINDOW_TYPE_UTILITY"),
            ) {
                if let (Ok(wt_r), Ok(util_r)) = (wt.reply(), util.reply()) {
                    let _ = conn.change_property32(
                        PropMode::REPLACE,
                        xid,
                        wt_r.atom,
                        AtomEnum::ATOM,
                        &[util_r.atom],
                    );
                }
            }
            if let Ok(app_id_atom) = conn.intern_atom(false, b"_GTK_APPLICATION_ID") {
                if let Ok(r) = app_id_atom.reply() {
                    let _ = conn.delete_property(xid, r.atom);
                }
            }
            let _ = conn.sync();
        }
    }
}

/// Obtain the true current X11 server timestamp (ICCCM-compliant, identical to
/// `gdk_x11_get_server_time`) via a zero-cost temporary InputOnly window PropertyNotify.
#[cfg(target_os = "linux")]
fn get_x11_server_time(conn: &impl x11rb::connection::Connection, root: u32) -> u32 {
    use x11rb::protocol::xproto::{
        AtomEnum, ConnectionExt, CreateWindowAux, EventMask, PropMode, WindowClass,
    };
    use x11rb::protocol::Event;

    let Ok(tmp_win) = conn.generate_id() else {
        return x11rb::CURRENT_TIME;
    };
    let aux = CreateWindowAux::new().event_mask(EventMask::PROPERTY_CHANGE);
    if conn
        .create_window(0, tmp_win, root, -10, -10, 1, 1, 0, WindowClass::INPUT_ONLY, 0, &aux)
        .is_err()
    {
        return x11rb::CURRENT_TIME;
    }
    let _ = conn.change_property(
        PropMode::APPEND,
        tmp_win,
        AtomEnum::WM_NAME,
        AtomEnum::STRING,
        8,
        0,
        &[],
    );
    let _ = conn.flush();

    let mut ts = x11rb::CURRENT_TIME;
    for _ in 0..8 {
        match conn.wait_for_event() {
            Ok(Event::PropertyNotify(ev)) if ev.window == tmp_win => {
                ts = ev.time;
                break;
            }
            Ok(_) => continue,
            Err(_) => break,
        }
    }
    let _ = conn.destroy_window(tmp_win);
    let _ = conn.flush();
    ts
}

/// Switch to the target window's workspace (`_NET_CURRENT_DESKTOP`), send EWMH
/// `_NET_ACTIVE_WINDOW` (source_indication = 2), raise above all windows, and call X11 `SetInputFocus`.
#[cfg(target_os = "linux")]
fn activate_x11_window_by_id(xid: u32) {
    use x11rb::connection::Connection;
    use x11rb::protocol::xproto::{
        AtomEnum, ClientMessageEvent, ConfigureWindowAux, ConnectionExt, EventMask, InputFocus,
        StackMode,
    };

    let Ok((conn, screen_num)) = x11rb::connect(None) else {
        return;
    };
    let root = conn.setup().roots[screen_num].root;
    let server_ts = get_x11_server_time(&conn, root);

    // 1. Switch workspace to the target window's _NET_WM_DESKTOP if it lives on another workspace
    if let (Ok(wm_desk_c), Ok(cur_desk_c)) = (
        conn.intern_atom(false, b"_NET_WM_DESKTOP"),
        conn.intern_atom(false, b"_NET_CURRENT_DESKTOP"),
    ) {
        if let (Ok(wm_desk), Ok(cur_desk)) = (wm_desk_c.reply(), cur_desk_c.reply()) {
            let current_ws = conn
                .get_property(false, root, cur_desk.atom, AtomEnum::CARDINAL, 0, 1)
                .ok()
                .and_then(|c| c.reply().ok())
                .and_then(|r| r.value32().and_then(|mut it| it.next()));

            if let Ok(prop_c) =
                conn.get_property(false, xid, wm_desk.atom, AtomEnum::CARDINAL, 0, 1)
            {
                if let Ok(prop) = prop_c.reply() {
                    if let Some(target_ws) = prop.value32().and_then(|mut it| it.next()) {
                        if target_ws != 0xFFFF_FFFF && Some(target_ws) != current_ws {
                            let ws_event = ClientMessageEvent::new(
                                32,
                                root,
                                cur_desk.atom,
                                [target_ws, server_ts, 0, 0, 0],
                            );
                            let _ = conn.send_event(
                                false,
                                root,
                                EventMask::SUBSTRUCTURE_REDIRECT | EventMask::SUBSTRUCTURE_NOTIFY,
                                ws_event,
                            );
                            let _ = conn.flush();
                            // Let GNOME Mutter / Cinnamon Muffin finish switching workspaces
                            std::thread::sleep(Duration::from_millis(55));
                        }
                    }
                }
            }
        }
    }

    // Ensure minimized windows are mapped before activating
    let _ = conn.map_window(xid);

    // 2. Activate window via _NET_ACTIVE_WINDOW (source = 2 = pager/launcher) using the
    // TRUE X11 server timestamp (`T_server`), which is guaranteed >= Mutter's last_user_time
    // (including the Alt+Space global shortcut event), so Focus-Stealing Prevention NEVER
    // blocks keyboard focus even when coming from another app's input field.
    if let Ok(atom_cookie) = conn.intern_atom(false, b"_NET_ACTIVE_WINDOW") {
        if let Ok(atom_reply) = atom_cookie.reply() {
            let cur_active = conn
                .get_property(false, root, atom_reply.atom, AtomEnum::WINDOW, 0, 1)
                .ok()
                .and_then(|c| c.reply().ok())
                .and_then(|r| r.value32().and_then(|mut it| it.next()))
                .unwrap_or(0);

            if server_ts != x11rb::CURRENT_TIME {
                if let Ok(ut_atom) = conn
                    .intern_atom(false, b"_NET_WM_USER_TIME")
                    .ok()
                    .and_then(|c| c.reply().ok())
                    .ok_or(())
                {
                    let _ = conn.change_property(
                        x11rb::protocol::xproto::PropMode::REPLACE,
                        xid,
                        ut_atom.atom,
                        AtomEnum::CARDINAL,
                        32,
                        1,
                        &server_ts.to_ne_bytes(),
                    );
                }
            }

            let event = ClientMessageEvent::new(
                32,
                xid,
                atom_reply.atom,
                [2u32, server_ts, cur_active, 0, 0],
            );
            let _ = conn.send_event(
                false,
                root,
                EventMask::SUBSTRUCTURE_REDIRECT | EventMask::SUBSTRUCTURE_NOTIFY,
                event,
            );

            let _ = conn.configure_window(xid, &ConfigureWindowAux::new().stack_mode(StackMode::ABOVE));
            let _ = conn.set_input_focus(InputFocus::POINTER_ROOT, xid, server_ts);
            let _ = conn.flush();
            return;
        }
    }

    let _ = conn.configure_window(xid, &ConfigureWindowAux::new().stack_mode(StackMode::ABOVE));
    let _ = conn.set_input_focus(InputFocus::POINTER_ROOT, xid, x11rb::CURRENT_TIME);
    let _ = conn.flush();
}

/// Returns true if focus was lost to a screenshot overlay (e.g. Flameshot, GNOME/Cinnamon
/// Print Screen grab, Spectacle, Shutter, Ksnip) rather than a normal user click outside.
#[cfg(target_os = "linux")]
fn is_screenshot_focus_grab(my_xid: u32) -> bool {
    use x11rb::connection::Connection;
    use x11rb::protocol::xproto::{AtomEnum, ConnectionExt};

    let Ok((conn, screen_num)) = x11rb::connect(None) else {
        return false;
    };
    let root = conn.setup().roots[screen_num].root;

    let active_xid = conn
        .intern_atom(false, b"_NET_ACTIVE_WINDOW")
        .ok()
        .and_then(|c| c.reply().ok())
        .and_then(|a| {
            conn.get_property(false, root, a.atom, AtomEnum::WINDOW, 0, 1)
                .ok()?
                .reply()
                .ok()
                .and_then(|r| r.value32().and_then(|mut it| it.next()))
        })
        .unwrap_or(0);

    // After 45ms settle delay:
    // - Clicking Desktop sets _NET_ACTIVE_WINDOW = 0 (or desktop window) -> should HIDE (return false).
    // - Clicking another app sets _NET_ACTIVE_WINDOW = that app -> should HIDE unless it's a screenshot tool.
    // - GNOME/Cinnamon Print Screen overlay grabs X11 keyboard while _NET_ACTIVE_WINDOW remains `my_xid` -> KEEP OPEN.
    if active_xid == my_xid {
        return true;
    }
    if active_xid == 0 {
        return false;
    }

    let cls = conn
        .get_property(false, active_xid, AtomEnum::WM_CLASS, AtomEnum::STRING, 0, 256)
        .ok()
        .and_then(|c| c.reply().ok())
        .map(|r| String::from_utf8_lossy(&r.value).to_lowercase())
        .unwrap_or_default();

    for tool in [
        "flameshot",
        "screenshot",
        "screenshooter",
        "spectacle",
        "shutter",
        "ksnip",
        "peek",
        "kazam",
    ] {
        if cls.contains(tool) {
            return true;
        }
    }

    false
}

/// Check whether `xid` (or one of its child X11 windows) currently holds X11 keyboard focus.
#[cfg(target_os = "linux")]
fn is_x11_window_focused(target_xid: u32) -> bool {
    use x11rb::protocol::xproto::ConnectionExt;

    let Ok((conn, _)) = x11rb::connect(None) else {
        return false;
    };
    let Ok(focus_reply) = conn.get_input_focus().ok().and_then(|c| c.reply().ok()).ok_or(()) else {
        return false;
    };
    let mut cur = focus_reply.focus;
    for _ in 0..8 {
        if cur == target_xid {
            return true;
        }
        if cur == 0 || cur == 1 {
            break;
        }
        match conn.query_tree(cur).ok().and_then(|c| c.reply().ok()) {
            Some(tree) if tree.parent != cur => cur = tree.parent,
            _ => break,
        }
    }
    false
}

fn hide_main_window_clean(app: &AppHandle, win: &tauri::WebviewWindow) {
    let state = app.state::<AppState>();
    state.show_epoch.fetch_add(1, Ordering::SeqCst);
    state.keep_open.store(false, Ordering::SeqCst);
    if win.is_fullscreen().unwrap_or(false) {
        restore_main_window_from_fullscreen(win);
    }
    let _ = app.emit("window-hidden", ());
    let _ = win.hide();
}

fn schedule_linux_focus_grab(app: &AppHandle, win: &tauri::WebviewWindow, _event_name: &'static str, _payload: &'static str) {
    #[cfg(target_os = "linux")]
    if let Some(xid) = get_x11_window_id(win) {
        let app_clone = app.clone();
        let my_epoch = app.state::<AppState>().show_epoch.load(Ordering::SeqCst);
        std::thread::spawn(move || {
            // Verify focus up to 2 short steps; NEVER touch GTK/Tauri `is_visible()` off the main thread.
            // Check `show_epoch` instead so any hide/reopen instantly cancels stale focus threads.
            for (idx, delay_ms) in [25u64, 75u64].into_iter().enumerate() {
                std::thread::sleep(Duration::from_millis(delay_ms));
                if app_clone.state::<AppState>().show_epoch.load(Ordering::SeqCst) != my_epoch {
                    break;
                }
                if is_x11_window_focused(xid) {
                    break;
                }
                activate_x11_window_by_id(xid);
                if idx >= 1 && !is_x11_window_focused(xid) {
                    let _ = Command::new("timeout")
                        .args(["-k", "0.05", "0.5", "xdotool", "windowactivate", &xid.to_string()])
                        .stdin(Stdio::null())
                        .stdout(Stdio::null())
                        .stderr(Stdio::null())
                        .status();
                }
                let app_main = app_clone.clone();
                let _ = app_clone.run_on_main_thread(move || {
                    if app_main.state::<AppState>().show_epoch.load(Ordering::SeqCst) != my_epoch {
                        return;
                    }
                    if let Some(w) = app_main.get_webview_window("main") {
                        if w.is_visible().unwrap_or(false) && !is_x11_window_focused(xid) {
                            let _ = w.set_focus();
                            grab_gtk_webview_focus(&w);
                            let _ = app_main.emit("window-focused", ());
                        }
                    }
                });
            }
        });
    }
}

fn toggle_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let state = app.state::<AppState>();
        let now = now_millis();
        let last = state.last_shown_ms.load(Ordering::SeqCst);
        if now.saturating_sub(last) < 180 {
            return;
        }
        state.last_shown_ms.store(now, Ordering::SeqCst);

        if win.is_visible().unwrap_or(false) {
            hide_main_window_clean(app, &win);
        } else {
            if let Ok(mut g) = state.pending_selection.lock() {
                *g = None;
            }
            let my_epoch = state.show_epoch.fetch_add(1, Ordering::SeqCst) + 1;
            let _ = win.set_skip_taskbar(true);
            let _ = win.set_visible_on_all_workspaces(true);
            if win.is_minimized().unwrap_or(false) {
                let _ = win.unminimize();
            }
            position_on_cursor_monitor(&win);
            let _ = win.show();
            let _ = win.set_always_on_top(true);
            let _ = win.set_focus();
            #[cfg(target_os = "linux")]
            grab_gtk_webview_focus(&win);
            let _ = app.emit("palette-opened", ());

            // Read PRIMARY selection off the GTK main thread so window opening has 0ms stall
            let app_sel = app.clone();
            std::thread::spawn(move || {
                let sel = read_primary_selection_fast();
                if app_sel.state::<AppState>().show_epoch.load(Ordering::SeqCst) != my_epoch {
                    return;
                }
                if let Some(text) = sel {
                    if let Ok(mut g) = app_sel.state::<AppState>().pending_selection.lock() {
                        *g = Some(text);
                    }
                    let _ = app_sel.emit("primary-selection-ready", ());
                }
            });

            schedule_linux_focus_grab(app, &win, "window-focused", "");
        }
    }
}

fn ensure_dbus_env(cmd: &mut Command) {
    if std::env::var_os("DBUS_SESSION_BUS_ADDRESS").is_none() {
        if let Ok(xdg) = std::env::var("XDG_RUNTIME_DIR") {
            let bus = format!("{xdg}/bus");
            if PathBuf::from(&bus).exists() {
                cmd.env("DBUS_SESSION_BUS_ADDRESS", format!("unix:path={bus}"));
            }
        }
    }
}

fn send_critical_system_notification(title: &str, body: &str) -> Result<(), String> {
    // 1. Primary: clean standard `notify-send -u critical` WITHOUT `desktop-entry` hint!
    //    On GNOME Shell 46, passing `desktop-entry:productivity-suite` causes GNOME to silently
    //    suppress the floating popup banner whenever Productivity Suite is active/focused.
    let mut cmd = Command::new("notify-send");
    ensure_dbus_env(&mut cmd);
    let first = cmd
        .args([
            "-u",
            "critical",
            "-a",
            "Productivity Suite",
            "-i",
            "productivity-suite",
            title,
            body,
        ])
        .stdin(Stdio::null())
        .output();

    let mut last_err = String::new();
    let mut delivered = match first {
        Ok(o) if o.status.success() => true,
        Ok(o) => {
            last_err = String::from_utf8_lossy(&o.stderr).trim().to_string();
            false
        }
        Err(e) => {
            last_err = e.to_string();
            false
        }
    };

    // 2. Fallback: minimal `notify-send -u critical` without extra hints
    if !delivered {
        let mut cmd2 = Command::new("notify-send");
        ensure_dbus_env(&mut cmd2);
        if let Ok(o) = cmd2
            .args(["-u", "critical", title, body])
            .stdin(Stdio::null())
            .output()
        {
            if o.status.success() {
                delivered = true;
            } else {
                last_err = String::from_utf8_lossy(&o.stderr).trim().to_string();
            }
        }
    }

    // 3. Fallback: direct D-Bus `org.freedesktop.Notifications.Notify` (urgency=2 critical)
    if !delivered {
        let mut cmd3 = Command::new("gdbus");
        ensure_dbus_env(&mut cmd3);
        match cmd3
            .args([
                "call",
                "--session",
                "--dest",
                "org.freedesktop.Notifications",
                "--object-path",
                "/org/freedesktop/Notifications",
                "--method",
                "org.freedesktop.Notifications.Notify",
                "Productivity Suite",
                "0",
                "productivity-suite",
                title,
                body,
                "[]",
                "{'urgency': <byte 2>}",
                "0",
            ])
            .stdin(Stdio::null())
            .output()
        {
            Ok(o) if o.status.success() => delivered = true,
            Ok(o) => last_err = String::from_utf8_lossy(&o.stderr).trim().to_string(),
            Err(e) => last_err = e.to_string(),
        }
    }

    // Play native system alert chime in background (best-effort)
    std::thread::spawn(|| {
        let ok = Command::new("canberra-gtk-play")
            .args(["-i", "alarm-clock-elapsed", "-d", "Sticky Notes Reminder"])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .is_ok_and(|s| s.success());
        if !ok {
            let _ = Command::new("paplay")
                .arg("/usr/share/sounds/freedesktop/stereo/complete.oga")
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .spawn();
        }
    });

    if delivered {
        Ok(())
    } else {
        Err(if last_err.is_empty() {
            "Failed to send OS notification (check notification daemon / D-Bus session).".to_string()
        } else {
            format!("Notification failed: {last_err}")
        })
    }
}

fn start_reminder_scheduler(app_handle: AppHandle, sticky: Arc<Mutex<StickyStore>>) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(10));

        // 1. Check per-note scheduled reminders first (exact minute/second accuracy)
        let due_notes = sticky
            .lock()
            .map(|mut s| s.take_due_note_reminders())
            .unwrap_or_default();
        if !due_notes.is_empty() {
            for note in &due_notes {
                let first_line = note
                    .content
                    .lines()
                    .find(|l| !l.trim().is_empty())
                    .map(|l| {
                        l.trim()
                            .trim_start_matches("- [ ]")
                            .trim_start_matches("- [x]")
                            .trim_start_matches("- ")
                            .trim_start_matches("# ")
                            .trim()
                    })
                    .filter(|s| !s.is_empty())
                    .unwrap_or("Sticky Note Reminder");
                let body: String = note.content.trim().chars().take(240).collect();
                let _ = send_critical_system_notification(
                    &format!("Reminder: {first_line}"),
                    &body,
                );
            }
            let _ = app_handle.emit("sticky-updated", ());
        }

        // 2. Check global end-of-day reminder
        let cfg = match sticky.lock() {
            Ok(s) => s.get_reminder(),
            Err(_) => continue,
        };
        if !cfg.enabled {
            continue;
        }
        // Read local date & time (`YYYY-MM-DD HH MM`) cleanly without external crate
        let Ok(out) = Command::new("date").arg("+%Y-%m-%d %H %M").output() else {
            continue;
        };
        if !out.status.success() {
            continue;
        }
        let s = String::from_utf8_lossy(&out.stdout);
        let parts: Vec<&str> = s.split_whitespace().collect();
        if parts.len() != 3 {
            continue;
        }
        let today = parts[0].to_string();
        let cur_h: u8 = parts[1].parse().unwrap_or(0);
        let cur_m: u8 = parts[2].parse().unwrap_or(0);

        if cfg.last_sent_date == today {
            continue;
        }
        let now_mins = (cur_h as u16) * 60 + (cur_m as u16);
        let target_mins = (cfg.hour as u16) * 60 + (cfg.minute as u16);
        if now_mins < target_mins {
            continue;
        }

        let (note_count, open_todos) = if let Ok(mut store) = sticky.lock() {
            store.mark_reminder_sent(today);
            store.pending_summary()
        } else {
            (0, 0)
        };

        let body = if open_todos > 0 {
            format!("You have {open_todos} pending task(s) across {note_count} sticky note(s). Time to wrap up your day!")
        } else {
            format!("Time for your end-of-day review ({note_count} sticky note(s)).")
        };

        let _ = send_critical_system_notification("End-of-Day Sticky Notes Reminder", &body);

        let h = app_handle.clone();
        let _ = app_handle.run_on_main_thread(move || {
            show_window_on_view(&h, "sticky");
        });
    });
}

fn start_notion_auto_sync(app_handle: AppHandle, sticky: Arc<Mutex<StickyStore>>) {
    std::thread::spawn(move || {
        // Initial pull shortly after app boot so notes edited on phone/home are ready immediately
        std::thread::sleep(Duration::from_secs(4));
        loop {
            let enabled = sticky
                .lock()
                .map(|s| {
                    let c = s.get_notion_config();
                    c.enabled && !c.api_key.trim().is_empty() && !c.database_id.trim().is_empty()
                })
                .unwrap_or(false);

            if enabled {
                if let Ok(res) = notion_sync::sync_all(&sticky) {
                    if res.pushed > 0 || res.pulled > 0 || res.removed > 0 {
                        let _ = app_handle.emit("sticky-updated", ());
                    }
                }
            }

            std::thread::sleep(Duration::from_secs(20));
        }
    });
}

#[cfg(target_os = "linux")]
fn normalize_source_app_name(raw_class: &str) -> Option<String> {
    let clean = raw_class.trim();
    if clean.is_empty() {
        return None;
    }
    let lower = clean.to_ascii_lowercase();
    if lower.contains("productivity-suite") {
        return None;
    }
    let mapped = match lower.as_str() {
        "code" | "code-oss" | "vscodium" => "Visual Studio Code",
        "firefox" | "firefox-esr" | "navigator" => "Firefox",
        "google-chrome" => "Google Chrome",
        "chromium" | "chromium-browser" => "Chromium",
        "coccoc-browser" | "coccoc" => "Cốc Cốc",
        "brave-browser" => "Brave",
        "microsoft-edge" => "Microsoft Edge",
        "gnome-terminal-server" | "gnome-terminal" => "Terminal",
        "alacritty" => "Alacritty",
        "kitty" => "Kitty",
        "wezterm-gui" | "org.wezfurlong.wezterm" => "WezTerm",
        "slack" => "Slack",
        "telegramdesktop" | "telegram-desktop" => "Telegram",
        "discord" => "Discord",
        "org.gnome.nautilus" | "nautilus" | "nemo" | "thunar" | "dolphin" => "Files",
        "obsidian" => "Obsidian",
        "notion-app" | "notion" => "Notion",
        "jetbrains-idea" | "jetbrains-rustrover" | "jetbrains-webstorm" | "jetbrains-pycharm" => "JetBrains IDE",
        _ => {
            let mut chars = clean.chars();
            return match chars.next() {
                Some(first) => Some(format!("{}{}", first.to_uppercase(), chars.as_str())),
                None => None,
            };
        }
    };
    Some(mapped.to_string())
}

#[cfg(target_os = "linux")]
fn get_active_window_app_name() -> Option<String> {
    use x11rb::connection::Connection;
    use x11rb::protocol::xproto::{AtomEnum, ConnectionExt};

    let (conn, screen_num) = x11rb::connect(None).ok()?;
    let root = conn.setup().roots[screen_num].root;
    let atom = conn
        .intern_atom(false, b"_NET_ACTIVE_WINDOW")
        .ok()?
        .reply()
        .ok()?
        .atom;
    let active_xid = conn
        .get_property(false, root, atom, AtomEnum::WINDOW, 0, 1)
        .ok()?
        .reply()
        .ok()?
        .value32()?
        .next()?;
    if active_xid == 0 {
        return None;
    }

    let prop = conn
        .get_property(false, active_xid, AtomEnum::WM_CLASS, AtomEnum::STRING, 0, 256)
        .ok()?
        .reply()
        .ok()?;
    let raw = String::from_utf8_lossy(&prop.value);
    let mut parts = raw.split('\0').filter(|s| !s.trim().is_empty());
    let instance = parts.next().unwrap_or("");
    let class = parts.next().unwrap_or(instance);
    normalize_source_app_name(class)
}

#[cfg(not(target_os = "linux"))]
fn get_active_window_app_name() -> Option<String> {
    None
}

fn is_sensitive_source_app(source: Option<&str>) -> bool {
    let Some(s) = source else {
        return false;
    };
    let lower = s.to_ascii_lowercase();
    [
        "bitwarden",
        "keepass",
        "1password",
        "enpass",
        "dashlane",
        "lastpass",
        "protonpass",
        "proton pass",
        "seahorse",
        "gnome-keyring",
        "buttercup",
    ]
    .iter()
    .any(|kw| lower.contains(kw))
}

fn start_clipboard_watcher(
    app_handle: AppHandle,
    history: Arc<Mutex<HistoryStore>>,
    latest_clipboard: Arc<Mutex<Option<core_clipboard::ClipboardSnapshot>>>,
    screen_locked: Arc<AtomicBool>,
    unlock_grace_until_ms: Arc<AtomicU64>,
) {
    std::thread::spawn(move || {
        let mut ignored_sensitive_text: Option<String> = None;
        let mut ignored_sensitive_img: Option<(usize, usize, usize)> = None;
        let mut last_raw_img_sig: Option<(usize, usize, u64)> = None;
        let mut last_plain: Option<String> = None;
        let mut last_html: Option<String> = None;
        loop {
            std::thread::sleep(Duration::from_millis(800));
            if screen_locked.load(Ordering::Relaxed)
                || now_millis() < unlock_grace_until_ms.load(Ordering::Relaxed)
            {
                continue;
            }
            let mut changed = false;

            if let Ok(Some(img)) = core_clipboard::read_clipboard_image_if_new(&mut last_raw_img_sig) {
                last_plain = None;
                last_html = None;
                let sig = (img.png_bytes.len(), img.width, img.height);
                let source = get_active_window_app_name();
                if is_sensitive_source_app(source.as_deref()) {
                    ignored_sensitive_img = Some(sig);
                    ignored_sensitive_text = None;
                    if let Ok(mut lc) = latest_clipboard.lock() {
                        *lc = None;
                    }
                } else if ignored_sensitive_img == Some(sig) {
                    // Still holding sensitive image from password manager
                } else {
                    ignored_sensitive_img = None;
                    if let Ok(mut lc) = latest_clipboard.lock() {
                        *lc = None;
                    }
                    if let Ok(mut store) = history.lock() {
                        changed = store.record_image_with_source(&img.png_bytes, img.width, img.height, source);
                    }
                }
            } else if last_raw_img_sig.is_none() {
                if let Ok(plain) = core_clipboard::read_clipboard_plain_only() {
                    if !plain.trim().is_empty() {
                        let html = if last_plain.as_deref() == Some(plain.as_str()) {
                            last_html.clone()
                        } else {
                            let h = core_clipboard::read_clipboard_html_only();
                            last_plain = Some(plain.clone());
                            last_html = h.clone();
                            h
                        };
                        let snap = core_clipboard::ClipboardSnapshot { html, plain };
                        let source = get_active_window_app_name();
                        if is_sensitive_source_app(source.as_deref()) {
                            ignored_sensitive_text = Some(snap.plain);
                            ignored_sensitive_img = None;
                            if let Ok(mut lc) = latest_clipboard.lock() {
                                *lc = None;
                            }
                        } else if ignored_sensitive_text.as_deref() == Some(snap.plain.as_str()) {
                            // Still holding sensitive text from password manager after Alt-Tab
                        } else {
                            ignored_sensitive_text = None;
                            if let Ok(mut lc) = latest_clipboard.lock() {
                                *lc = Some(snap.clone());
                            }
                            if let Ok(mut store) = history.lock() {
                                changed = store.record_with_source(snap.plain, snap.html, source);
                            }
                        }
                    } else {
                        last_plain = None;
                        last_html = None;
                        if let Ok(mut lc) = latest_clipboard.lock() {
                            *lc = None;
                        }
                    }
                }
            }

            if changed {
                let _ = app_handle.emit("history-updated", ());
            }
        }
    });
}

#[cfg(target_os = "linux")]
fn instance_lock_path() -> PathBuf {
    if let Ok(dir) = std::env::var("XDG_RUNTIME_DIR") {
        return PathBuf::from(dir).join("productivity-suite.lock");
    }
    PathBuf::from("/tmp/productivity-suite.lock")
}

#[cfg(target_os = "linux")]
fn toggle_socket_path() -> PathBuf {
    if let Ok(dir) = std::env::var("XDG_RUNTIME_DIR") {
        return PathBuf::from(dir).join("productivity-suite.sock");
    }
    PathBuf::from("/tmp/productivity-suite.sock")
}

/// Acquire an exclusive OS-level file lock (`try_lock`) so only ONE instance of
/// Productivity Suite (and ONE tray icon) can ever run at a time.
/// - Returns `true` if this process became the primary instance.
/// - Returns `false` if another instance is already running (after signalling `action`).
#[cfg(target_os = "linux")]
pub fn acquire_single_instance_or_signal(action: &str) -> bool {
    use std::fs::OpenOptions;
    use std::io::Write;
    use std::os::unix::net::UnixStream;
    use std::sync::OnceLock;

    static INSTANCE_LOCK: OnceLock<fs::File> = OnceLock::new();

    let lock_path = instance_lock_path();
    let file = OpenOptions::new()
        .create(true)
        .read(true)
        .write(true)
        .open(&lock_path);

    if let Ok(f) = file {
        if f.try_lock().is_ok() {
            let _ = INSTANCE_LOCK.set(f);
            return true;
        }
    }

    // Another instance already owns the lock: forward action ("toggle", "show", "history", etc.)
    // via Unix socket. Retry briefly in case the primary instance is still finishing startup.
    let sock = toggle_socket_path();
    let msg = action.as_bytes();
    for _ in 0..8 {
        if let Ok(mut stream) = UnixStream::connect(&sock) {
            let _ = stream.write_all(msg);
            return false;
        }
        std::thread::sleep(Duration::from_millis(40));
    }
    false
}

/// Show and focus the main palette window without hiding it if already visible.
fn show_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let state = app.state::<AppState>();
        state.last_shown_ms.store(now_millis(), Ordering::SeqCst);
        state.show_epoch.fetch_add(1, Ordering::SeqCst);
        let _ = win.set_skip_taskbar(true);
        let _ = win.set_visible_on_all_workspaces(true);
        if win.is_minimized().unwrap_or(false) {
            let _ = win.unminimize();
        }
        position_on_cursor_monitor(&win);
        let _ = win.show();
        let _ = win.set_always_on_top(true);
        let _ = win.set_focus();
        #[cfg(target_os = "linux")]
        grab_gtk_webview_focus(&win);
        let _ = app.emit("palette-opened", ());
        schedule_linux_focus_grab(app, &win, "window-focused", "");
    }
}

#[cfg(target_os = "linux")]
fn start_toggle_socket_listener(app_handle: AppHandle) {
    use std::io::Read;
    use std::os::unix::net::UnixListener;

    let sock = toggle_socket_path();
    let _ = fs::remove_file(&sock);
    let Ok(listener) = UnixListener::bind(&sock) else {
        return;
    };

    std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let mut s = stream;
            let _ = s.set_read_timeout(Some(Duration::from_millis(100)));
            let mut buf = [0u8; 16];
            let n = s.read(&mut buf).unwrap_or(0);
            let cmd = String::from_utf8_lossy(&buf[..n]).trim().to_string();
            let sel_pre = if cmd == "ask-selection" {
                read_primary_selection_fast()
            } else {
                None
            };
            let handle = app_handle.clone();
            let _ = app_handle.run_on_main_thread(move || {
                match cmd.as_str() {
                    "show" => show_main_window(&handle),
                    "history" => toggle_window_on_view(&handle, "history"),
                    "sticky" => toggle_window_on_view(&handle, "sticky"),
                    "sticky-new" => toggle_window_on_view(&handle, "sticky-new"),
                    "ask-selection" => {
                        if let Ok(mut g) = handle.state::<AppState>().pending_selection.lock() {
                            *g = sel_pre;
                        }
                        show_window_on_view(&handle, "ask-selection");
                    }
                    "scratchpad" => toggle_window_on_view(&handle, "scratchpad"),
                    "translate" => toggle_window_on_view(&handle, "translate"),
                    "shelf" => shelf::open_shelf_center(&handle),
                    _ => toggle_main_window(&handle),
                }
            });
        }
    });
}

fn toggle_window_on_view(app: &AppHandle, view: &'static str) {
    if let Some(win) = app.get_webview_window("main") {
        let state = app.state::<AppState>();
        let now = now_millis();
        let last = state.last_shown_ms.load(Ordering::SeqCst);
        if now.saturating_sub(last) < 180 {
            return;
        }
        if win.is_visible().unwrap_or(false) {
            state.last_shown_ms.store(now, Ordering::SeqCst);
            hide_main_window_clean(app, &win);
        } else {
            show_window_on_view(app, view);
        }
    }
}

fn show_window_on_view(app: &AppHandle, view: &'static str) {
    if let Some(win) = app.get_webview_window("main") {
        let state = app.state::<AppState>();
        state.last_shown_ms.store(now_millis(), Ordering::SeqCst);
        state.show_epoch.fetch_add(1, Ordering::SeqCst);
        let _ = win.set_skip_taskbar(true);
        let _ = win.set_visible_on_all_workspaces(true);
        if win.is_minimized().unwrap_or(false) {
            let _ = win.unminimize();
        }
        position_on_cursor_monitor(&win);
        let _ = win.show();
        let _ = win.set_always_on_top(true);
        let _ = win.set_focus();
        #[cfg(target_os = "linux")]
        grab_gtk_webview_focus(&win);
        let _ = app.emit("open-view", view);

        schedule_linux_focus_grab(app, &win, "open-view", view);
    }
}

fn setup_tray(app: &tauri::App) -> tauri::Result<()> {
    let sticky_item =
        MenuItem::with_id(app, "sticky", "Sticky Notes", true, None::<&str>)?;
    let history_item =
        MenuItem::with_id(app, "history", "Clipboard History", true, None::<&str>)?;
    let dropzone_item =
        MenuItem::with_id(app, "dropzone", "Markdown Dropzone", true, None::<&str>)?;
    let shelf_item =
        MenuItem::with_id(app, "shelf", "Drop Shelf", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &sticky_item,
            &history_item,
            &dropzone_item,
            &shelf_item,
            &sep,
            &quit_item,
        ],
    )?;

    let mut tray_builder = TrayIconBuilder::new()
        .menu(&menu)
        .tooltip("Productivity Suite");

    if let Ok(tray_icon) = tauri::image::Image::from_bytes(include_bytes!("../icons/tray.png")) {
        tray_builder = tray_builder.icon(tray_icon);
    } else if let Some(icon) = app.default_window_icon().cloned() {
        tray_builder = tray_builder.icon(icon);
    }

    tray_builder
        .on_menu_event(|app, event| match event.id.as_ref() {
            "sticky" => show_window_on_view(app, "sticky"),
            "history" => show_window_on_view(app, "history"),
            "dropzone" => show_window_on_view(app, "drop"),
            "shelf" => shelf::open_shelf_center(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .build(app)?;

    Ok(())
}

#[tauri::command]
async fn ps_pick_files(
    multiple: bool,
    title: Option<String>,
    extensions: Option<Vec<String>>,
    window: tauri::WebviewWindow,
    guard: State<'_, PickingGuard>,
) -> Result<Vec<String>, String> {
    guard.0.store(true, Ordering::SeqCst);
    let mut dialog = rfd::AsyncFileDialog::new();
    if let Some(t) = title.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        dialog = dialog.set_title(t);
    }
    if let Some(exts) = extensions.as_ref().filter(|v| !v.is_empty()) {
        let refs: Vec<&str> = exts
            .iter()
            .map(|s| s.trim().trim_start_matches('.'))
            .filter(|s| !s.is_empty())
            .collect();
        if !refs.is_empty() {
            dialog = dialog.add_filter("Files", &refs);
        }
    }
    let paths = if multiple {
        dialog
            .pick_files()
            .await
            .unwrap_or_default()
            .into_iter()
            .map(|f| f.path().to_string_lossy().to_string())
            .collect()
    } else {
        dialog
            .pick_file()
            .await
            .map(|f| vec![f.path().to_string_lossy().to_string()])
            .unwrap_or_default()
    };
    guard.0.store(false, Ordering::SeqCst);
    let _ = window.set_focus();
    Ok(paths)
}

#[tauri::command]
async fn ps_pick_folder(
    title: Option<String>,
    window: tauri::WebviewWindow,
    guard: State<'_, PickingGuard>,
) -> Result<Option<String>, String> {
    guard.0.store(true, Ordering::SeqCst);
    let mut dialog = rfd::AsyncFileDialog::new();
    if let Some(t) = title.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        dialog = dialog.set_title(t);
    }
    let folder = dialog
        .pick_folder()
        .await
        .map(|f| f.path().to_string_lossy().to_string());
    guard.0.store(false, Ordering::SeqCst);
    let _ = window.set_focus();
    Ok(folder)
}

#[derive(Debug, Clone, Serialize, serde::Deserialize)]
struct FloatingBounds {
    x: i32,
    y: i32,
    width: f64,
    height: f64,
}

fn floating_bounds_path() -> PathBuf {
    if let Ok(home) = std::env::var("HOME") {
        return PathBuf::from(home).join(".config/productivity-suite/floating-bounds.json");
    }
    PathBuf::from("/tmp/productivity-suite-floating-bounds.json")
}

fn load_floating_bounds() -> HashMap<String, FloatingBounds> {
    let path = floating_bounds_path();
    let Ok(raw) = fs::read_to_string(&path) else {
        return HashMap::new();
    };
    serde_json::from_str(&raw).unwrap_or_default()
}

fn save_floating_bounds_entry(label: &str, bounds: FloatingBounds) {
    let path = floating_bounds_path();
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let mut map = load_floating_bounds();
    map.insert(label.to_string(), bounds);
    if let Ok(json) = serde_json::to_string_pretty(&map) {
        let _ = fs::write(&path, json);
    }
}

fn sanitize_window_label(raw: &str) -> String {
    let clean: String = raw
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '-'
            }
        })
        .collect();
    let trimmed = clean.trim_matches('-');
    if trimmed.is_empty() {
        "ext".to_string()
    } else {
        trimmed.to_string()
    }
}

fn build_floating_extension_window(app: &AppHandle, ext: &extensions::UserExtension) -> Result<String, String> {
    let label = format!("ext-float-{}", sanitize_window_label(&ext.id));

    if let Some(existing) = app.get_webview_window(&label) {
        let _ = existing.unminimize();
        let _ = existing.show();
        let _ = existing.set_focus();
        return Ok("Focused floating window".to_string());
    }

    let float_count = app
        .webview_windows()
        .keys()
        .filter(|k| k.starts_with("ext-float-"))
        .count();
    if float_count >= 3 {
        return Err("Maximum 3 floating windows open. Close one first.".to_string());
    }

    let saved = load_floating_bounds().remove(&label);
    let width = saved
        .as_ref()
        .map(|b| b.width)
        .or(ext.floating.width)
        .unwrap_or(420.0)
        .clamp(260.0, 1200.0);
    let height = saved
        .as_ref()
        .map(|b| b.height)
        .or(ext.floating.height)
        .unwrap_or(520.0)
        .clamp(240.0, 900.0);

    let encoded = percent_encode_query(&ext.id);
    let bg_raw = ext.floating.background.as_deref().map(str::trim).unwrap_or("");
    let is_transparent = ext.floating.transparent
        || bg_raw.eq_ignore_ascii_case("transparent")
        || bg_raw.eq_ignore_ascii_case("none");
    let show_border = ext.floating.border.unwrap_or(!is_transparent);
    let trans_flag = if is_transparent { "1" } else { "0" };
    let border_flag = if show_border { "1" } else { "0" };
    let mut query_str = format!("float.html?id={encoded}&transparent={trans_flag}&border={border_flag}");
    if !bg_raw.is_empty() && !is_transparent {
        query_str.push_str("&bg=");
        query_str.push_str(&percent_encode_query(bg_raw));
    }
    let url = tauri::WebviewUrl::App(query_str.into());

    let mut builder = tauri::WebviewWindowBuilder::new(app, &label, url)
        .title(&ext.title)
        .visible(false)
        .decorations(false)
        .transparent(true)
        .always_on_top(ext.floating.always_on_top)
        .skip_taskbar(true)
        .resizable(true)
        .inner_size(width, height)
        .min_inner_size(260.0, 240.0)
        .visible_on_all_workspaces(true);

    if let Some(b) = saved {
        builder = builder.position(b.x as f64, b.y as f64);
    } else {
        builder = builder.center();
    }

    let pip_win = builder
        .build()
        .map_err(|e| format!("Failed to create floating window: {e}"))?;

    #[cfg(target_os = "linux")]
    configure_pip_linux_window(&pip_win);

    let _ = pip_win.show();

    Ok(format!("Opened floating PiP for {}", ext.title))
}

#[tauri::command]
async fn open_floating_extension(ext_id: String, app: AppHandle) -> Result<String, String> {
    let list = tauri::async_runtime::spawn_blocking(extensions::list_extensions)
        .await
        .map_err(|e| format!("Failed to list extensions: {e}"))?;

    let ext = list
        .into_iter()
        .find(|e| e.id == ext_id || e.manifest_id == ext_id)
        .ok_or_else(|| format!("Extension '{ext_id}' not found."))?;

    if ext.mode != "webview" {
        return Err("Only Level 2 Webview extensions support floating PiP mode.".to_string());
    }
    if !ext.floating.enabled {
        return Err("Floating mode is disabled by this extension's manifest.".to_string());
    }

    // On Linux, spawn each floating extension in an isolated child process with its own
    // prgname/WM_CLASS ("productivity-suite-pip") so compositor effects like Blur my Shell
    // never bleed onto floating widgets. Reap child on a background thread to avoid zombies.
    #[cfg(target_os = "linux")]
    {
        let exe = std::env::current_exe()
            .map_err(|e| format!("Failed to locate executable: {e}"))?;
        let mut child = std::process::Command::new(exe)
            .args(["--float-window", &ext.id])
            .env("RESOURCE_NAME", "productivity-suite-pip")
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|e| format!("Failed to spawn floating window process: {e}"))?;

        std::thread::spawn(move || {
            let _ = child.wait();
        });

        if let Some(main_win) = app.get_webview_window("main") {
            hide_main_window_clean(&app, &main_win);
        }

        return Ok(format!("Opened floating PiP for {}", ext.title));
    }

    #[cfg(not(target_os = "linux"))]
    {
        let res = build_floating_extension_window(&app, &ext)?;
        if let Some(main_win) = app.get_webview_window("main") {
            hide_main_window_clean(&app, &main_win);
        }
        Ok(res)
    }
}

#[tauri::command]
async fn check_app_update() -> Result<AppUpdateInfo, String> {
    tauri::async_runtime::spawn_blocking(|| {
        updater::check_app_update_inner(updater::OFFICIAL_UPDATE_REPO)
    })
    .await
    .map_err(|e| format!("Update check task failed: {e}"))?
}

#[tauri::command]
async fn install_app_update(app: AppHandle) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        updater::install_app_update_inner(&app, updater::OFFICIAL_UPDATE_REPO)
    })
    .await
    .map_err(|e| format!("Update install task failed: {e}"))?
}

#[tauri::command]
async fn check_extension_updates() -> Result<Vec<ExtensionUpdateItem>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        updater::check_extension_updates_inner(updater::OFFICIAL_UPDATE_REPO)
    })
    .await
    .map_err(|e| format!("Extension update check failed: {e}"))?
}

#[tauri::command]
async fn install_extension_update(id: String, app: AppHandle) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        updater::install_extension_update_inner(&app, updater::OFFICIAL_UPDATE_REPO, &id)
    })
    .await
    .map_err(|e| format!("Extension install task failed: {e}"))?
}

const EMBEDDED_CHANGELOG: &str = include_str!("../../../CHANGELOG.md");

fn extract_changelog_section(md: &str, ver: &str) -> String {
    let target_v = format!("## v{}", ver.trim().trim_start_matches('v'));
    let target_plain = format!("## {}", ver.trim().trim_start_matches('v'));
    let mut collecting = false;
    let mut out: Vec<&str> = Vec::new();
    for line in md.lines() {
        let trimmed = line.trim();
        if !collecting {
            if trimmed == target_v || trimmed == target_plain {
                collecting = true;
            }
        } else if trimmed.starts_with("## ") {
            break;
        } else {
            out.push(line);
        }
    }
    out.join("\n").trim().to_string()
}

#[tauri::command]
fn get_app_whats_new() -> Result<serde_json::Value, String> {
    let version = env!("CARGO_PKG_VERSION");
    let notes = extract_changelog_section(EMBEDDED_CHANGELOG, version);
    Ok(serde_json::json!({
        "version": version,
        "notes": notes,
        "full_changelog": EMBEDDED_CHANGELOG.trim(),
    }))
}

#[tauri::command]
fn notify_update_available(version: String, ext_count: u32, summary: Option<String>) -> Result<(), String> {
    let base = if !version.trim().is_empty() && ext_count > 0 {
        format!("Productivity Suite v{version} & {ext_count} extension update(s) ready in Settings.")
    } else if !version.trim().is_empty() {
        format!("Productivity Suite v{version} is ready. Open Settings -> Updates to install.")
    } else if ext_count > 0 {
        format!("{ext_count} extension update(s) ready in Settings -> Updates.")
    } else {
        return Ok(());
    };
    let body = match summary.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(s) => format!("{base}\n• {s}"),
        None => base,
    };
    let _ = Command::new("notify-send")
        .args([
            "-u",
            "normal",
            "-a",
            "Productivity Suite",
            "-i",
            "productivity-suite",
            "Update Available",
            &body,
        ])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn();
    Ok(())
}

#[tauri::command]
fn core_evaluate_heartbeat(
    force: Option<bool>,
    state: State<'_, AppState>,
) -> Result<Option<core_engine::NudgeCandidate>, String> {
    let mut eng = state
        .core_engine
        .lock()
        .map_err(|_| "CoreEngine lock failed.".to_string())?;
    eng.evaluate_heartbeat(core_engine::now_fixed(), force.unwrap_or(false))
}

#[tauri::command]
fn core_save_nudge_log(
    nudge_id: String,
    generated_message: String,
    available_actions: Vec<core_engine::NudgeAction>,
    rule_code: Option<String>,
    entity_type: Option<String>,
    entity_id: Option<String>,
    score: Option<f64>,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let mut eng = state
        .core_engine
        .lock()
        .map_err(|_| "CoreEngine lock failed.".to_string())?;
    eng.save_nudge_log(
        &nudge_id,
        &generated_message,
        &available_actions,
        rule_code.as_deref(),
        entity_type.as_deref(),
        entity_id.as_deref(),
        score,
        core_engine::now_fixed(),
    )
}

#[tauri::command]
fn core_get_nudge_logs(
    status: Option<String>,
    limit: Option<usize>,
    offset: Option<usize>,
    state: State<'_, AppState>,
) -> Result<Vec<core_engine::NudgeLogWithEntity>, String> {
    let eng = state
        .core_engine
        .lock()
        .map_err(|_| "CoreEngine lock failed.".to_string())?;
    eng.get_nudge_logs(status.as_deref(), limit.unwrap_or(50), offset.unwrap_or(0))
}

#[tauri::command]
fn core_mark_nudge_read(nudge_id: String, state: State<'_, AppState>) -> Result<bool, String> {
    let eng = state
        .core_engine
        .lock()
        .map_err(|_| "CoreEngine lock failed.".to_string())?;
    eng.mark_nudge_read(&nudge_id, core_engine::now_fixed())
}

#[tauri::command]
fn core_ingest_parsed_chat(
    payload: core_engine::IngestParsedChatPayload,
    state: State<'_, AppState>,
) -> Result<core_engine::IngestResult, String> {
    let eng = state
        .core_engine
        .lock()
        .map_err(|_| "CoreEngine lock failed.".to_string())?;
    eng.ingest_parsed_chat(payload, core_engine::now_fixed())
}

#[tauri::command]
fn core_execute_nudge_action(
    payload: core_engine::ExecuteNudgeActionPayload,
    state: State<'_, AppState>,
) -> Result<core_engine::ExecuteActionResult, String> {
    let eng = state
        .core_engine
        .lock()
        .map_err(|_| "CoreEngine lock failed.".to_string())?;
    eng.execute_nudge_action(payload, core_engine::now_fixed())
}

#[tauri::command]
fn core_list_projects(
    status: Option<String>,
    state: State<'_, AppState>,
) -> Result<Vec<core_engine::Project>, String> {
    let eng = state
        .core_engine
        .lock()
        .map_err(|_| "CoreEngine lock failed.".to_string())?;
    eng.list_projects(status.as_deref())
}

#[tauri::command]
fn core_list_tasks(
    project_id: Option<String>,
    entry_mode: Option<String>,
    state: State<'_, AppState>,
) -> Result<Vec<core_engine::Task>, String> {
    let eng = state
        .core_engine
        .lock()
        .map_err(|_| "CoreEngine lock failed.".to_string())?;
    eng.list_tasks(project_id.as_deref(), entry_mode.as_deref())
}

#[tauri::command]
fn core_list_backlog(
    project_id: Option<String>,
    state: State<'_, AppState>,
) -> Result<Vec<core_engine::Task>, String> {
    let eng = state
        .core_engine
        .lock()
        .map_err(|_| "CoreEngine lock failed.".to_string())?;
    eng.list_backlog(project_id.as_deref())
}

#[tauri::command]
fn core_list_missed_reqs(
    project_id: Option<String>,
    status: Option<String>,
    state: State<'_, AppState>,
) -> Result<Vec<core_engine::MissedReq>, String> {
    let eng = state
        .core_engine
        .lock()
        .map_err(|_| "CoreEngine lock failed.".to_string())?;
    eng.list_missed_reqs(project_id.as_deref(), status.as_deref())
}

#[tauri::command]
fn core_get_kpi_summary(
    from_iso: Option<String>,
    to_iso: Option<String>,
    state: State<'_, AppState>,
) -> Result<core_engine::KpiSummary, String> {
    let eng = state
        .core_engine
        .lock()
        .map_err(|_| "CoreEngine lock failed.".to_string())?;
    eng.get_kpi_summary(from_iso.as_deref(), to_iso.as_deref())
}

#[tauri::command]
fn core_get_db_path(state: State<'_, AppState>) -> Result<String, String> {
    let eng = state
        .core_engine
        .lock()
        .map_err(|_| "CoreEngine lock failed.".to_string())?;
    Ok(eng.db_path().to_string_lossy().into_owned())
}

fn start_core_heartbeat(app_handle: AppHandle, engine: Arc<Mutex<core_engine::CoreEngine>>) {
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(15));
        loop {
            let cand_opt = engine
                .lock()
                .ok()
                .and_then(|mut eng| eng.evaluate_heartbeat(core_engine::now_fixed(), false).ok())
                .flatten();

            if let Some(cand) = cand_opt {
                let _ = app_handle.emit("core:nudge_triggered", &cand);
            }

            std::thread::sleep(Duration::from_secs(30 * 60));
        }
    });
}

#[cfg(target_os = "linux")]
pub fn run_floating_window(ext_id: String) {
    gtk::glib::set_prgname(Some("productivity-suite-pip"));
    gtk::glib::set_application_name("Productivity Suite PiP");
    run_with_mode(Some(ext_id));
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    run_with_mode(None);
}

fn run_with_mode(floating_ext_id: Option<String>) {
    let is_floating = floating_ext_id.is_some();
    let history_store = Arc::new(Mutex::new(HistoryStore::load_or_new(
        core_history::default_store_path(),
    )));
    let watcher_history = Arc::clone(&history_store);
    let sticky_store = Arc::new(Mutex::new(StickyStore::load_or_new(
        sticky_notes::default_sticky_path(),
    )));
    let config_store = Arc::new(Mutex::new(ConfigStore::load_or_new(
        app_config::default_config_path(),
    )));
    let reminder_sticky = Arc::clone(&sticky_store);
    let notion_sticky = Arc::clone(&sticky_store);
    let tab_bridge = TabBridge::new();
    let bridge_for_server = tab_bridge.clone();
    let core_engine_store = Arc::new(Mutex::new(
        core_engine::CoreEngine::open(core_engine::default_db_path())
            .expect("failed to initialize core.db"),
    ));
    let heartbeat_engine = Arc::clone(&core_engine_store);
    let latest_clipboard_store = Arc::new(Mutex::new(None));
    let watcher_latest_clipboard = Arc::clone(&latest_clipboard_store);

    let mut builder = tauri::Builder::default()
        .manage(AppState {
            last_file: Mutex::new(None),
            pending_selection: Mutex::new(None),
            dialog_open: AtomicBool::new(false),
            keep_open: AtomicBool::new(false),
            last_shown_ms: AtomicU64::new(0),
            show_epoch: AtomicU64::new(0),
            apps: Arc::new(Mutex::new(if is_floating {
                Vec::new()
            } else {
                mod_launcher::scan_applications()
            })),
            icon_cache: Arc::new(Mutex::new(HashMap::new())),
            thumb_cache: Arc::new(Mutex::new(HashMap::new())),
            dict_cache: Arc::new(Mutex::new(HashMap::new())),
            history: history_store,
            sticky: sticky_store,
            config: Arc::clone(&config_store),
            usage: Arc::new(Mutex::new(UsageStore::load_or_new(core_context::default_usage_path()))),
            tab_bridge,
            core_engine: core_engine_store,
            latest_clipboard: latest_clipboard_store,
        })
        .manage(PickingGuard(AtomicBool::new(false)))
        .manage({
            let st = shelf::ShelfState::new();
            let initial_wiggle = config_store
                .lock()
                .map(|c| c.get().wiggle_shelf_enabled)
                .unwrap_or(true);
            st.wiggle_enabled.store(initial_wiggle, Ordering::Relaxed);
            st
        });

    if !is_floating {
        builder = builder.plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        toggle_main_window(app);
                    }
                })
                .build(),
        );
    }

    let floating_for_setup = floating_ext_id.clone();
    let mut context = tauri::generate_context!();
    if is_floating {
        context.config_mut().app.windows.clear();
        context.config_mut().identifier = "com.thuongbm.productivity.pip".to_string();
    }

    builder
        .setup(move |app| {
            if let Some(ext_id) = floating_for_setup.clone() {
                let list = extensions::list_extensions();
                let ext = list
                    .into_iter()
                    .find(|e| e.id == ext_id || e.manifest_id == ext_id)
                    .ok_or_else(|| format!("Extension '{ext_id}' not found."))?;
                if ext.mode != "webview" || !ext.floating.enabled {
                    return Err(format!("Extension '{ext_id}' does not support floating PiP mode.").into());
                }
                build_floating_extension_window(app.handle(), &ext)
                    .map_err(|e| -> Box<dyn std::error::Error> { e.into() })?;
                return Ok(());
            }

            setup_tray(app)?;
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.set_skip_taskbar(true);
                let _ = win.set_visible_on_all_workspaces(true);
                position_on_cursor_monitor(&win);
            }
            #[cfg(target_os = "linux")]
            start_toggle_socket_listener(app.handle().clone());
            bridge_for_server.start_server();
            let shelf_state = app.state::<shelf::ShelfState>();
            let screen_locked = shelf_state.screen_locked.clone();
            let unlock_grace_until_ms = shelf_state.unlock_grace_until_ms.clone();
            start_clipboard_watcher(
                app.handle().clone(),
                watcher_history,
                watcher_latest_clipboard,
                screen_locked.clone(),
                unlock_grace_until_ms.clone(),
            );
            start_reminder_scheduler(app.handle().clone(), reminder_sticky);
            start_notion_auto_sync(app.handle().clone(), notion_sticky);
            start_core_heartbeat(app.handle().clone(), heartbeat_engine);
            shelf::cleanup_old_temp_files();
            #[cfg(target_os = "linux")]
            {
                let wiggle_flag = shelf_state.wiggle_enabled.clone();
                wiggle_detector::start_screen_lock_monitor(
                    app.handle().clone(),
                    screen_locked.clone(),
                    unlock_grace_until_ms.clone(),
                );
                let is_wayland_gnome = std::env::var("XDG_SESSION_TYPE")
                    .map(|v| v.eq_ignore_ascii_case("wayland"))
                    .unwrap_or(false)
                    && std::env::var("XDG_CURRENT_DESKTOP")
                        .map(|v| v.to_lowercase().contains("gnome"))
                        .unwrap_or(false);
                if is_wayland_gnome {
                    wiggle_detector::start_wayland_gnome_wiggle_listener(
                        app.handle().clone(),
                        wiggle_flag,
                        screen_locked,
                        unlock_grace_until_ms,
                    );
                } else {
                    wiggle_detector::start_wiggle_detector(
                        app.handle().clone(),
                        wiggle_flag,
                        screen_locked,
                        unlock_grace_until_ms,
                    );
                }
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            let label = window.label().to_string();
            if label == "shelf" {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    if let Some(wv) = window.app_handle().get_webview_window("shelf") {
                        shelf::hide_shelf_window_safe(&wv);
                    } else {
                        let _ = window.hide();
                    }
                }
                return;
            }
            if label != "main" {
                if let WindowEvent::CloseRequested { .. } = event {
                    if label.starts_with("ext-float-") {
                        let scale = window.scale_factor().unwrap_or(1.0).max(0.5);
                        if let (Ok(pos), Ok(size)) = (window.outer_position(), window.inner_size()) {
                            let bounds = FloatingBounds {
                                x: (pos.x as f64 / scale).round() as i32,
                                y: (pos.y as f64 / scale).round() as i32,
                                width: (size.width as f64 / scale).clamp(260.0, 1200.0),
                                height: (size.height as f64 / scale).clamp(240.0, 900.0),
                            };
                            save_floating_bounds_entry(&label, bounds);
                        }
                    }
                }
                return;
            }
            match event {
            WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                if let Some(w) = window.app_handle().get_webview_window("main") {
                    hide_main_window_clean(window.app_handle(), &w);
                }
            }
            WindowEvent::Focused(true) => {
                let _ = window.app_handle().emit("window-focused", ());
            }
            WindowEvent::Focused(false) => {
                let state = window.state::<AppState>();
                let picking_guard = window.state::<PickingGuard>().0.load(Ordering::SeqCst);
                let dialog_open = state.dialog_open.load(Ordering::SeqCst);
                let keep_open = state.keep_open.load(Ordering::SeqCst);
                let elapsed = now_millis().saturating_sub(state.last_shown_ms.load(Ordering::SeqCst));
                if !picking_guard && !dialog_open && !keep_open && elapsed > 350 {
                    let my_epoch = state.show_epoch.load(Ordering::SeqCst);
                    let app_handle = window.app_handle().clone();
                    #[cfg(target_os = "linux")]
                    {
                        let my_xid = app_handle
                            .get_webview_window("main")
                            .and_then(|w| get_x11_window_id(&w))
                            .unwrap_or(0);
                        std::thread::spawn(move || {
                            // Wait 45ms so Mutter/Muffin finishes updating _NET_ACTIVE_WINDOW
                            std::thread::sleep(Duration::from_millis(45));
                            if app_handle.state::<AppState>().show_epoch.load(Ordering::SeqCst) != my_epoch {
                                return;
                            }
                            if my_xid != 0 && is_screenshot_focus_grab(my_xid) {
                                return;
                            }
                            let h = app_handle.clone();
                            let _ = app_handle.run_on_main_thread(move || {
                                let st = h.state::<AppState>();
                                if st.show_epoch.load(Ordering::SeqCst) != my_epoch
                                    || h.state::<PickingGuard>().0.load(Ordering::SeqCst)
                                    || st.dialog_open.load(Ordering::SeqCst)
                                    || st.keep_open.load(Ordering::SeqCst)
                                {
                                    return;
                                }
                                if let Some(w) = h.get_webview_window("main") {
                                    if !w.is_focused().unwrap_or(false) {
                                        hide_main_window_clean(&h, &w);
                                    }
                                }
                            });
                        });
                    }
                    #[cfg(not(target_os = "linux"))]
                    {
                        let _ = window.hide();
                    }
                }
            }
            _ => {}
        }
        })
        .invoke_handler(tauri::generate_handler![
            list_commands,
            get_app_info,
            take_pending_selection,
            get_app_config,
            save_app_config,
            ask_ai_byok,
            test_ai_byok,
            list_user_extensions,
            get_extensions_dir,
            open_extensions_folder,
            run_user_extension,
            record_command_usage,
            list_sticky_notes,
            upsert_sticky_note,
            delete_sticky_note,
            toggle_pin_sticky_note,
            get_notion_config,
            save_and_test_notion_config,
            sync_notion_notes,
            get_reminder_config,
            save_reminder_config,
            test_reminder_notification,
            load_scratchpad,
            save_scratchpad,
            set_keep_open,
            set_image_editor_fullscreen,
            export_scratchpad_txt,
            translate_en_vi,
            pick_screen_color,
            list_open_windows,
            focus_window_by_id,
            search_browser_tabs,
            focus_browser_tab,
            search_local_files,
            get_context_suggestions,
            convert_markdown_text,
            format_clipboard_json,
            minify_clipboard_json,
            open_clipboard_url,
            reveal_file_in_folder,
            open_telegram_chat,
            convert_clipboard_timestamp,
            search_apps,
            launch_desktop_app,
            list_clipboard_history,
            copy_history_item,
            get_history_image_data_url,
            copy_edited_image_data_url,
            save_history_image_to_file,
            save_edited_image_data_url,
            get_file_thumbnail_data_url,
            convert_history_item_to_confluence,
            toggle_pin_history_item,
            delete_history_item,
            clear_unpinned_history,
            convert_clipboard_now,
            convert_markdown_file,
            convert_last_file,
            pick_and_convert_file,
            copy_plain_text,
            evaluate_calc,
            has_blur_my_shell,
            hide_main_window,
            ps_pick_files,
            ps_pick_folder,
            open_floating_extension,
            check_app_update,
            install_app_update,
            check_extension_updates,
            install_extension_update,
            get_app_whats_new,
            notify_update_available,
            core_evaluate_heartbeat,
            core_save_nudge_log,
            core_get_nudge_logs,
            core_mark_nudge_read,
            core_ingest_parsed_chat,
            core_execute_nudge_action,
            core_list_projects,
            core_list_tasks,
            core_list_backlog,
            core_list_missed_reqs,
            core_get_kpi_summary,
            core_get_db_path,
            shelf::shelf_open,
            shelf::shelf_hide,
            shelf::shelf_list_items,
            shelf::shelf_add_paths,
            shelf::shelf_add_text_or_url,
            shelf::shelf_add_image_data_url,
            shelf::shelf_add_from_clipboard,
            shelf::shelf_remove_item,
            shelf::shelf_clear,
            shelf::shelf_get_item_preview_data_url,
            shelf::shelf_copy_item,
            shelf::shelf_open_item,
            shelf::shelf_get_wiggle_enabled,
            shelf::shelf_set_wiggle_enabled,
            shelf::shelf_start_drag_out,
            shelf::shelf_popup_menu,
        ])
        .run(context)
        .expect("error while running Productivity Suite");
}
