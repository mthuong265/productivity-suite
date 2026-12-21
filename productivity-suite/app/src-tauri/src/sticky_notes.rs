//! Local persistent Sticky Notes store & End-of-Day Reminder configuration.

use serde::{Deserialize, Serialize};
use std::env;
use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

static NOTE_ID_SEQ: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StickyNote {
    pub id: String,
    pub content: String,
    #[serde(default = "default_color")]
    pub color: String,
    #[serde(default)]
    pub pinned: bool,
    pub created_at: u64,
    pub updated_at: u64,
    #[serde(default)]
    pub remind_at: Option<u64>,
    #[serde(default)]
    pub reminder_fired: bool,
    #[serde(default)]
    pub notion_page_id: Option<String>,
    #[serde(default)]
    pub notion_synced_at: u64,
    #[serde(default)]
    pub notion_remote_edited_at: u64,
    #[serde(default)]
    pub notion_dirty: bool,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct NotionConfig {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default)]
    pub api_key: String,
    #[serde(default)]
    pub database_id: String,
    #[serde(default)]
    pub database_title: String,
    #[serde(default)]
    pub last_sync_at: u64,
}

fn default_color() -> String {
    "amber".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReminderConfig {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default = "default_hour")]
    pub hour: u8,
    #[serde(default = "default_minute")]
    pub minute: u8,
    #[serde(default)]
    pub last_sent_date: String,
}

fn default_hour() -> u8 {
    17
}

fn default_minute() -> u8 {
    30
}

impl Default for ReminderConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            hour: 17,
            minute: 30,
            last_sent_date: String::new(),
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct StickyStoreData {
    #[serde(default)]
    notes: Vec<StickyNote>,
    #[serde(default)]
    reminder: ReminderConfig,
    #[serde(default)]
    notion: NotionConfig,
}

pub struct StickyStore {
    path: PathBuf,
    data: StickyStoreData,
}

fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn now_millis() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0)
}

pub fn default_sticky_path() -> PathBuf {
    if let Ok(home) = env::var("HOME") {
        return PathBuf::from(home).join(".local/share/productivity-suite/sticky_notes.json");
    }
    PathBuf::from("/tmp/productivity_suite_sticky_notes.json")
}

impl StickyStore {
    pub fn load_or_new(path: PathBuf) -> Self {
        let data: StickyStoreData = fs::read_to_string(&path)
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_default();
        Self { path, data }
    }

    fn persist(&self) {
        if let Some(parent) = self.path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        if let Ok(json) = serde_json::to_string_pretty(&self.data) {
            let tmp = self.path.with_extension("json.tmp");
            if fs::write(&tmp, json).is_ok() {
                #[cfg(unix)]
                {
                    use std::os::unix::fs::PermissionsExt;
                    let _ = fs::set_permissions(&tmp, fs::Permissions::from_mode(0o600));
                }
                let _ = fs::rename(&tmp, &self.path);
            }
        }
    }

    pub fn list(&self, query: &str) -> Vec<StickyNote> {
        let q = query.trim().to_lowercase();
        let terms: Vec<&str> = q.split_whitespace().collect();
        let mut out: Vec<StickyNote> = self
            .data
            .notes
            .iter()
            .filter(|n| {
                if terms.is_empty() {
                    return true;
                }
                let hay = n.content.to_lowercase();
                terms.iter().all(|t| hay.contains(t))
            })
            .cloned()
            .collect();

        out.sort_by(|a, b| {
            b.pinned
                .cmp(&a.pinned)
                .then_with(|| b.updated_at.cmp(&a.updated_at))
        });
        out
    }

    pub fn upsert(
        &mut self,
        id: Option<String>,
        content: String,
        color: String,
        pinned: bool,
        remind_at: Option<Option<u64>>,
    ) -> StickyNote {
        let now = now_secs();
        let valid_color = match color.as_str() {
            "amber" | "mint" | "violet" | "rose" | "sky" | "slate" => color,
            _ => "amber".to_string(),
        };

        if let Some(existing_id) = id {
            if let Some(note) = self.data.notes.iter_mut().find(|n| n.id == existing_id) {
                note.content = content;
                note.color = valid_color;
                note.pinned = pinned;
                if let Some(new_rem) = remind_at {
                    if note.remind_at != new_rem {
                        note.remind_at = new_rem;
                        note.reminder_fired = false;
                    }
                }
                note.updated_at = now;
                note.notion_dirty = true;
                let cloned = note.clone();
                self.persist();
                return cloned;
            }
        }

        let initial_remind = remind_at.flatten();
        let seq = NOTE_ID_SEQ.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let note = StickyNote {
            id: format!("sn_{}_{}", now_millis(), seq),
            content,
            color: valid_color,
            pinned,
            created_at: now,
            updated_at: now,
            remind_at: initial_remind,
            reminder_fired: false,
            notion_page_id: None,
            notion_synced_at: 0,
            notion_remote_edited_at: 0,
            notion_dirty: true,
        };
        self.data.notes.insert(0, note.clone());
        self.persist();
        note
    }

    /// Return all notes whose `remind_at <= now_secs` and haven't fired yet, marking them fired.
    pub fn take_due_note_reminders(&mut self) -> Vec<StickyNote> {
        let now = now_secs();
        let mut due = Vec::new();
        for note in &mut self.data.notes {
            if let Some(ts) = note.remind_at {
                if ts > 0 && ts <= now && !note.reminder_fired {
                    note.reminder_fired = true;
                    due.push(note.clone());
                }
            }
        }
        if !due.is_empty() {
            self.persist();
        }
        due
    }

    pub fn all_notes(&self) -> Vec<StickyNote> {
        self.data.notes.clone()
    }

    pub fn get_by_id(&self, id: &str) -> Option<StickyNote> {
        self.data.notes.iter().find(|n| n.id == id).cloned()
    }

    pub fn delete(&mut self, id: &str) -> Option<StickyNote> {
        if let Some(pos) = self.data.notes.iter().position(|n| n.id == id) {
            let removed = self.data.notes.remove(pos);
            self.persist();
            return Some(removed);
        }
        None
    }

    pub fn set_notion_link(
        &mut self,
        local_id: &str,
        page_id: String,
        synced_at: u64,
        remote_edited_at: u64,
        pushed_updated_at: u64,
    ) {
        if let Some(note) = self.data.notes.iter_mut().find(|n| n.id == local_id) {
            note.notion_page_id = Some(page_id);
            note.notion_synced_at = synced_at;
            if remote_edited_at > 0 {
                note.notion_remote_edited_at = remote_edited_at;
            }
            // Only clear dirty flag if user didn't edit again while the push was in flight
            if note.updated_at <= pushed_updated_at {
                note.notion_dirty = false;
            }
            self.persist();
        }
    }

    pub fn upsert_from_notion(
        &mut self,
        page_id: String,
        content: String,
        color: Option<String>,
        pinned: Option<bool>,
        remote_updated_at: u64,
    ) -> StickyNote {
        let now = now_secs();
        let ts = if remote_updated_at > 0 { remote_updated_at } else { now };
        if let Some(note) = self
            .data
            .notes
            .iter_mut()
            .find(|n| n.notion_page_id.as_deref() == Some(page_id.as_str()))
        {
            if note.notion_dirty {
                return note.clone();
            }
            note.content = content;
            if let Some(c) = color {
                if matches!(c.as_str(), "amber" | "mint" | "violet" | "rose" | "sky" | "slate") {
                    note.color = c;
                }
            }
            if let Some(p) = pinned {
                note.pinned = p;
            }
            note.updated_at = now;
            note.notion_synced_at = now;
            note.notion_remote_edited_at = remote_updated_at;
            note.notion_dirty = false;
            let cloned = note.clone();
            self.persist();
            return cloned;
        }

        let valid_color = color
            .filter(|c| matches!(c.as_str(), "amber" | "mint" | "violet" | "rose" | "sky" | "slate"))
            .unwrap_or_else(|| "amber".to_string());
        let seq = NOTE_ID_SEQ.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let note = StickyNote {
            id: format!("sn_{}_{}", now_millis(), seq),
            content,
            color: valid_color,
            pinned: pinned.unwrap_or(false),
            created_at: ts,
            updated_at: now,
            remind_at: None,
            reminder_fired: false,
            notion_page_id: Some(page_id),
            notion_synced_at: now,
            notion_remote_edited_at: remote_updated_at,
            notion_dirty: false,
        };
        self.data.notes.insert(0, note.clone());
        self.persist();
        note
    }

    pub fn remove_by_notion_page_id(&mut self, page_id: &str) -> bool {
        let before = self.data.notes.len();
        self.data
            .notes
            .retain(|n| n.notion_page_id.as_deref() != Some(page_id));
        if self.data.notes.len() != before {
            self.persist();
            return true;
        }
        false
    }

    pub fn get_notion_config(&self) -> NotionConfig {
        self.data.notion.clone()
    }

    pub fn save_notion_config(&mut self, cfg: NotionConfig) -> NotionConfig {
        self.data.notion = cfg.clone();
        self.persist();
        cfg
    }

    pub fn mark_notion_synced(&mut self, ts: u64) {
        self.data.notion.last_sync_at = ts;
        self.persist();
    }

    pub fn toggle_pin(&mut self, id: &str) -> Option<bool> {
        let mut state = None;
        if let Some(note) = self.data.notes.iter_mut().find(|n| n.id == id) {
            note.pinned = !note.pinned;
            note.updated_at = now_secs();
            note.notion_dirty = true;
            state = Some(note.pinned);
        }
        if state.is_some() {
            self.persist();
        }
        state
    }

    pub fn get_reminder(&self) -> ReminderConfig {
        self.data.reminder.clone()
    }

    pub fn save_reminder(&mut self, enabled: bool, hour: u8, minute: u8) -> ReminderConfig {
        self.data.reminder.enabled = enabled;
        self.data.reminder.hour = hour.min(23);
        self.data.reminder.minute = minute.min(59);
        // Reset last_sent_date if user changes reminder time so new schedule can fire today
        self.data.reminder.last_sent_date.clear();
        let cfg = self.data.reminder.clone();
        self.persist();
        cfg
    }

    pub fn mark_reminder_sent(&mut self, date_str: String) {
        self.data.reminder.last_sent_date = date_str;
        self.persist();
    }

    pub fn pending_summary(&self) -> (usize, usize) {
        let note_count = self.data.notes.len();
        let open_todos: usize = self
            .data
            .notes
            .iter()
            .flat_map(|n| n.content.lines())
            .filter(|l| {
                let t = l.trim_start();
                t.starts_with("- [ ]") || t.starts_with("* [ ]") || t.starts_with("[] ")
            })
            .count();
        (note_count, open_todos)
    }
}
