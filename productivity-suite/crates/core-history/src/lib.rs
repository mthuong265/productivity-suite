//! Local persistent clipboard history store for the Productivity Suite.

use serde::{Deserialize, Serialize};
use std::collections::hash_map::DefaultHasher;
use std::env;
use std::fs;
use std::hash::{Hash, Hasher};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

const MAX_UNPINNED_ITEMS: usize = 200;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct HistoryItem {
    pub id: u64,
    pub hash: u64,
    pub plain: String,
    pub html: Option<String>,
    #[serde(default)]
    pub image_path: Option<String>,
    #[serde(default)]
    pub image_width: Option<usize>,
    #[serde(default)]
    pub image_height: Option<usize>,
    pub pinned: bool,
    pub timestamp_secs: u64,
    pub char_count: usize,
}

#[derive(Debug)]
pub struct HistoryStore {
    path: PathBuf,
    items: Vec<HistoryItem>,
    next_id: u64,
}

fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn hash_bytes(bytes: &[u8]) -> u64 {
    let mut h = DefaultHasher::new();
    bytes.hash(&mut h);
    h.finish()
}

pub fn default_images_dir() -> PathBuf {
    if let Ok(home) = env::var("HOME") {
        return PathBuf::from(home).join(".local/share/productivity-suite/images");
    }
    PathBuf::from("/tmp/productivity_suite_images")
}

pub fn default_store_path() -> PathBuf {
    if let Ok(home) = env::var("HOME") {
        return PathBuf::from(home)
            .join(".local/share/productivity-suite/clipboard_history.json");
    }
    PathBuf::from("/tmp/productivity_suite_clipboard_history.json")
}

impl HistoryStore {
    pub fn load_or_new(path: PathBuf) -> Self {
        let items: Vec<HistoryItem> = fs::read_to_string(&path)
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_default();

        let next_id = items.iter().map(|i| i.id).max().unwrap_or(0) + 1;
        Self {
            path,
            items,
            next_id,
        }
    }

    fn persist(&self) {
        if let Some(parent) = self.path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        if let Ok(json) = serde_json::to_string(&self.items) {
            let tmp = self.path.with_extension("json.tmp");
            if fs::write(&tmp, json).is_ok() {
                let _ = fs::rename(&tmp, &self.path);
            }
        }
    }

    /// Record a new clipboard item, deduplicating by content hash and preserving pinned status.
    /// Returns true if the store changed.
    pub fn record(&mut self, plain: String, html: Option<String>) -> bool {
        if plain.trim().is_empty() {
            return false;
        }
        let h = hash_bytes(plain.as_bytes());
        if let Some(first) = self.items.first() {
            if first.hash == h && first.html == html && first.image_path.is_none() {
                return false;
            }
        }

        let mut was_pinned = false;
        if let Some(idx) = self.items.iter().position(|i| i.hash == h && i.image_path.is_none()) {
            was_pinned = self.items[idx].pinned;
            self.items.remove(idx);
        }

        let item = HistoryItem {
            id: self.next_id,
            hash: h,
            char_count: plain.chars().count(),
            plain,
            html,
            image_path: None,
            image_width: None,
            image_height: None,
            pinned: was_pinned,
            timestamp_secs: now_secs(),
        };
        self.next_id += 1;
        self.items.insert(0, item);

        self.enforce_limit();
        self.persist();
        true
    }

    /// Record a clipboard image by saving PNG bytes to disk and storing its metadata.
    pub fn record_image(&mut self, png_bytes: &[u8], width: usize, height: usize) -> bool {
        if png_bytes.is_empty() {
            return false;
        }
        let h = hash_bytes(png_bytes);
        if let Some(first) = self.items.first() {
            if first.hash == h && first.image_path.is_some() {
                return false;
            }
        }

        let img_dir = default_images_dir();
        let _ = fs::create_dir_all(&img_dir);
        let img_path = img_dir.join(format!("clip_{h:x}.png"));
        if !img_path.exists() && fs::write(&img_path, png_bytes).is_err() {
            return false;
        }

        let mut was_pinned = false;
        if let Some(idx) = self.items.iter().position(|i| i.hash == h && i.image_path.is_some()) {
            was_pinned = self.items[idx].pinned;
            self.items.remove(idx);
        }

        let size_kb = (png_bytes.len() as f64 / 1024.0).round() as usize;
        let item = HistoryItem {
            id: self.next_id,
            hash: h,
            plain: format!("Image {width}×{height} ({size_kb} KB)"),
            html: None,
            image_path: Some(img_path.to_string_lossy().into_owned()),
            image_width: Some(width),
            image_height: Some(height),
            pinned: was_pinned,
            timestamp_secs: now_secs(),
            char_count: png_bytes.len(),
        };
        self.next_id += 1;
        self.items.insert(0, item);

        self.enforce_limit();
        self.persist();
        true
    }

    fn enforce_limit(&mut self) {
        let mut unpinned_count = 0usize;
        self.items.retain(|item| {
            if item.pinned {
                true
            } else {
                unpinned_count += 1;
                unpinned_count <= MAX_UNPINNED_ITEMS
            }
        });
    }

    /// Return items sorted with pinned first, then most recent, filtered by optional query.
    pub fn list(&self, query: &str) -> Vec<HistoryItem> {
        let q = query.trim().to_lowercase();
        let mut out: Vec<HistoryItem> = self
            .items
            .iter()
            .filter(|item| q.is_empty() || item.plain.to_lowercase().contains(&q))
            .cloned()
            .collect();

        out.sort_by(|a, b| {
            b.pinned
                .cmp(&a.pinned)
                .then_with(|| b.timestamp_secs.cmp(&a.timestamp_secs))
                .then_with(|| b.id.cmp(&a.id))
        });
        out
    }

    pub fn get(&self, id: u64) -> Option<HistoryItem> {
        self.items.iter().find(|i| i.id == id).cloned()
    }

    pub fn toggle_pin(&mut self, id: u64) -> Option<bool> {
        let item = self.items.iter_mut().find(|i| i.id == id)?;
        item.pinned = !item.pinned;
        let pinned = item.pinned;
        self.persist();
        Some(pinned)
    }

    pub fn delete(&mut self, id: u64) -> bool {
        let before = self.items.len();
        self.items.retain(|i| i.id != id);
        if self.items.len() != before {
            self.persist();
            return true;
        }
        false
    }

    pub fn clear_unpinned(&mut self) {
        self.items.retain(|i| i.pinned);
        self.persist();
    }

    pub fn path(&self) -> &Path {
        &self.path
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn deduplicates_pins_and_searches() {
        let tmp = env::temp_dir().join("md2conf_history_unit_test.json");
        let _ = fs::remove_file(&tmp);

        let mut store = HistoryStore::load_or_new(tmp.clone());
        assert!(store.record("first item".to_string(), None));
        assert!(!store.record("first item".to_string(), None));
        assert!(store.record("second markdown **bold**".to_string(), None));

        let all = store.list("");
        assert_eq!(all.len(), 2);
        assert_eq!(all[0].plain, "second markdown **bold**");

        let first_id = all[1].id;
        assert_eq!(store.toggle_pin(first_id), Some(true));
        let sorted = store.list("");
        assert_eq!(sorted[0].plain, "first item");
        assert!(sorted[0].pinned);

        let filtered = store.list("bold");
        assert_eq!(filtered.len(), 1);
        assert_eq!(filtered[0].plain, "second markdown **bold**");

        store.clear_unpinned();
        assert_eq!(store.list("").len(), 1);
        assert_eq!(store.list("")[0].plain, "first item");

        let _ = fs::remove_file(&tmp);
    }
}
