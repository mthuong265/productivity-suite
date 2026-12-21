//! Local persistent clipboard history store for the Productivity Suite.

use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine as _;
use serde::{Deserialize, Serialize};
use std::collections::hash_map::DefaultHasher;
use std::env;
use std::fs;
use std::hash::{Hash, Hasher};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

const MAX_UNPINNED_ITEMS: usize = 200;
const ENC_PREFIX: &str = "PSENC1:";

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
    #[serde(default)]
    pub source_app: Option<String>,
    #[serde(default)]
    pub content_type: Option<String>,
}

#[derive(Debug)]
pub struct HistoryStore {
    path: PathBuf,
    key: [u8; 32],
    items: Vec<HistoryItem>,
    next_id: u64,
}

fn set_dir_mode_0700(path: &Path) {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o700));
    }
    #[cfg(not(unix))]
    let _ = path;
}

fn set_file_mode_0600(path: &Path) {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o600));
    }
    #[cfg(not(unix))]
    let _ = path;
}

fn key_path_for(store_path: &Path) -> PathBuf {
    store_path.with_extension("key")
}

fn load_or_create_key(store_path: &Path) -> Result<[u8; 32], String> {
    let kpath = key_path_for(store_path);
    if let Ok(bytes) = fs::read(&kpath) {
        if bytes.len() == 32 {
            let mut key = [0u8; 32];
            key.copy_from_slice(&bytes);
            set_file_mode_0600(&kpath);
            return Ok(key);
        }
    }
    let mut key = [0u8; 32];
    getrandom::getrandom(&mut key).map_err(|e| format!("Failed to generate history key: {e}"))?;
    if let Some(parent) = kpath.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create key dir: {e}"))?;
        set_dir_mode_0700(parent);
    }
    let tmp = kpath.with_extension("key.tmp");
    fs::write(&tmp, &key).map_err(|e| format!("Failed to write key tmp: {e}"))?;
    set_file_mode_0600(&tmp);
    fs::rename(&tmp, &kpath).map_err(|e| format!("Failed to persist history key: {e}"))?;
    Ok(key)
}

fn encrypt_payload(key: &[u8; 32], plaintext: &[u8]) -> Result<String, String> {
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|e| format!("Cipher init failed: {e}"))?;
    let mut nonce_bytes = [0u8; 12];
    getrandom::getrandom(&mut nonce_bytes).map_err(|e| format!("RNG failed: {e}"))?;
    let nonce = Nonce::from_slice(&nonce_bytes);
    let ct = cipher
        .encrypt(nonce, plaintext)
        .map_err(|e| format!("Encrypt failed: {e}"))?;
    let mut combined = Vec::with_capacity(12 + ct.len());
    combined.extend_from_slice(&nonce_bytes);
    combined.extend_from_slice(&ct);
    Ok(format!("{ENC_PREFIX}{}", B64.encode(combined)))
}

fn decrypt_payload(key: &[u8; 32], encoded: &str) -> Result<Vec<u8>, String> {
    let b64 = encoded
        .strip_prefix(ENC_PREFIX)
        .ok_or_else(|| "Missing encryption prefix".to_string())?
        .trim();
    let raw = B64
        .decode(b64)
        .map_err(|e| format!("Base64 decode failed: {e}"))?;
    if raw.len() < 13 {
        return Err("Encrypted payload too short".to_string());
    }
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|e| format!("Cipher init failed: {e}"))?;
    let nonce = Nonce::from_slice(&raw[..12]);
    cipher
        .decrypt(nonce, &raw[12..])
        .map_err(|e| format!("Decrypt failed: {e}"))
}

fn is_valid_color_literal(s: &str) -> bool {
    if let Some(hex) = s.strip_prefix('#') {
        return matches!(hex.len(), 3 | 6 | 8) && hex.chars().all(|c| c.is_ascii_hexdigit());
    }
    let lower = s.to_ascii_lowercase();
    if lower.len() <= 40 && lower.ends_with(')') {
        for prefix in ["rgb(", "rgba(", "hsl(", "hsla("] {
            if let Some(inner) = lower.strip_prefix(prefix) {
                let inner = &inner[..inner.len() - 1];
                return !inner.is_empty()
                    && inner
                        .chars()
                        .all(|c| c.is_ascii_digit() || matches!(c, ',' | '.' | '%' | ' ' | '/'));
            }
        }
    }
    false
}

/// Classify a clipboard history entry into `"image"`, `"color"`, `"link"`, `"email"`, or `"text"`.
pub fn detect_content_type(plain: &str, has_image: bool) -> &'static str {
    if has_image {
        return "image";
    }
    let s = plain.trim();
    if !s.is_empty() && !s.contains('\n') {
        if is_valid_color_literal(s) {
            return "color";
        }
        if !s.contains(' ')
            && (s.starts_with("https://") || s.starts_with("http://") || s.starts_with("www."))
        {
            return "link";
        }
        if !s.contains(' ') && s.contains('@') && s.split('@').count() == 2 {
            let mut parts = s.split('@');
            let local = parts.next().unwrap_or("");
            let domain = parts.next().unwrap_or("");
            if !local.is_empty()
                && domain.contains('.')
                && !domain.starts_with('.')
                && !domain.ends_with('.')
            {
                return "email";
            }
        }
    }
    "text"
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
        if let Some(parent) = path.parent() {
            let _ = fs::create_dir_all(parent);
            set_dir_mode_0700(parent);
        }
        let key = match load_or_create_key(&path) {
            Ok(k) => k,
            Err(e) => {
                eprintln!("[core-history] {e}");
                [0u8; 32]
            }
        };

        let mut needs_migration = false;
        let items: Vec<HistoryItem> = match fs::read_to_string(&path) {
            Ok(raw) => {
                if raw.starts_with(ENC_PREFIX) {
                    match decrypt_payload(&key, &raw)
                        .ok()
                        .and_then(|pt| serde_json::from_slice::<Vec<HistoryItem>>(&pt).ok())
                    {
                        Some(parsed) => parsed,
                        None => {
                            let bak = path.with_extension("corrupt.bak");
                            if !bak.exists() {
                                let _ = fs::copy(&path, &bak);
                            }
                            Vec::new()
                        }
                    }
                } else if raw.trim().is_empty() {
                    Vec::new()
                } else {
                    match serde_json::from_str::<Vec<HistoryItem>>(&raw) {
                        Ok(parsed) => {
                            needs_migration = true;
                            parsed
                        }
                        Err(_) => {
                            let bak = path.with_extension("corrupt.bak");
                            if !bak.exists() {
                                let _ = fs::copy(&path, &bak);
                            }
                            Vec::new()
                        }
                    }
                }
            }
            Err(_) => Vec::new(),
        };

        let next_id = items.iter().map(|i| i.id).max().unwrap_or(0) + 1;
        let store = Self {
            path,
            key,
            items,
            next_id,
        };
        if needs_migration {
            store.persist();
        }
        store
    }

    fn persist(&self) {
        if let Some(parent) = self.path.parent() {
            let _ = fs::create_dir_all(parent);
            set_dir_mode_0700(parent);
        }
        if let Ok(json) = serde_json::to_vec(&self.items) {
            if let Ok(enc) = encrypt_payload(&self.key, &json) {
                let tmp = self.path.with_extension("json.tmp");
                if fs::write(&tmp, enc).is_ok() {
                    set_file_mode_0600(&tmp);
                    let _ = fs::rename(&tmp, &self.path);
                }
            }
        }
    }

    fn cleanup_removed_images(&self, candidates: Vec<String>) {
        for img_path in candidates {
            let still_referenced = self
                .items
                .iter()
                .any(|i| i.image_path.as_deref() == Some(img_path.as_str()));
            if !still_referenced {
                let _ = fs::remove_file(&img_path);
            }
        }
    }

    /// Record a new clipboard item, deduplicating by content hash and preserving pinned status.
    /// Returns true if the store changed.
    pub fn record(&mut self, plain: String, html: Option<String>) -> bool {
        self.record_with_source(plain, html, None)
    }

    /// Record a new clipboard item along with optional source application name.
    pub fn record_with_source(
        &mut self,
        plain: String,
        html: Option<String>,
        source_app: Option<String>,
    ) -> bool {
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

        let detected_type = detect_content_type(&plain, false).to_string();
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
            source_app,
            content_type: Some(detected_type),
        };
        self.next_id += 1;
        self.items.insert(0, item);

        self.enforce_limit();
        self.persist();
        true
    }

    /// Record a clipboard image by saving PNG bytes to disk and storing its metadata.
    pub fn record_image(&mut self, png_bytes: &[u8], width: usize, height: usize) -> bool {
        self.record_image_with_source(png_bytes, width, height, None)
    }

    /// Record a clipboard image along with optional source application name.
    pub fn record_image_with_source(
        &mut self,
        png_bytes: &[u8],
        width: usize,
        height: usize,
        source_app: Option<String>,
    ) -> bool {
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
        set_dir_mode_0700(&img_dir);
        let img_path = img_dir.join(format!("clip_{h:x}.png"));
        if !img_path.exists() {
            if fs::write(&img_path, png_bytes).is_err() {
                return false;
            }
            set_file_mode_0600(&img_path);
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
            source_app,
            content_type: Some("image".to_string()),
        };
        self.next_id += 1;
        self.items.insert(0, item);

        self.enforce_limit();
        self.persist();
        true
    }

    fn enforce_limit(&mut self) {
        let mut unpinned_count = 0usize;
        let mut removed_imgs = Vec::new();
        self.items.retain(|item| {
            if item.pinned {
                true
            } else {
                unpinned_count += 1;
                let keep = unpinned_count <= MAX_UNPINNED_ITEMS;
                if !keep {
                    if let Some(p) = &item.image_path {
                        removed_imgs.push(p.clone());
                    }
                }
                keep
            }
        });
        self.cleanup_removed_images(removed_imgs);
    }

    /// Return items sorted with pinned first, then most recent, filtered by optional query.
    pub fn list(&self, query: &str) -> Vec<HistoryItem> {
        self.list_filtered(query, None)
    }

    /// Return items filtered by optional query and content type (`all`, `text`, `image`, `link`, `email`, `color`, `pinned`).
    pub fn list_filtered(&self, query: &str, kind: Option<&str>) -> Vec<HistoryItem> {
        let q = query.trim().to_lowercase();
        let filter_kind = kind.unwrap_or("all").trim().to_ascii_lowercase();
        let mut out: Vec<HistoryItem> = self
            .items
            .iter()
            .filter_map(|item| {
                if !q.is_empty() && !item.plain.to_lowercase().contains(&q) {
                    return None;
                }
                let effective_type = item
                    .content_type
                    .as_deref()
                    .unwrap_or_else(|| detect_content_type(&item.plain, item.image_path.is_some()));

                let matches_kind = match filter_kind.as_str() {
                    "" | "all" => true,
                    "pinned" => item.pinned,
                    "link" => effective_type == "link" || effective_type == "email",
                    other => effective_type == other,
                };
                if !matches_kind {
                    return None;
                }

                let mut cloned = item.clone();
                if cloned.content_type.is_none() {
                    cloned.content_type = Some(effective_type.to_string());
                }
                Some(cloned)
            })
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
        let mut removed_imgs = Vec::new();
        self.items.retain(|i| {
            if i.id == id {
                if let Some(p) = &i.image_path {
                    removed_imgs.push(p.clone());
                }
                false
            } else {
                true
            }
        });
        if self.items.len() != before {
            self.cleanup_removed_images(removed_imgs);
            self.persist();
            return true;
        }
        false
    }

    pub fn clear_unpinned(&mut self) {
        let mut removed_imgs = Vec::new();
        self.items.retain(|i| {
            if i.pinned {
                true
            } else {
                if let Some(p) = &i.image_path {
                    removed_imgs.push(p.clone());
                }
                false
            }
        });
        self.cleanup_removed_images(removed_imgs);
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

    #[test]
    fn detects_content_types_and_filters_accurately() {
        assert_eq!(detect_content_type("#FF6363", false), "color");
        assert_eq!(detect_content_type("#fff", false), "color");
        assert_eq!(detect_content_type("rgb(255, 0, 0)", false), "color");
        assert_eq!(detect_content_type("https://raycast.com", false), "link");
        assert_eq!(detect_content_type("hello@raycast.com", false), "email");
        assert_eq!(detect_content_type("plain text note", false), "text");
        assert_eq!(detect_content_type("Image 100x100", true), "image");

        let tmp = env::temp_dir().join("md2conf_history_filter_unit_test.json");
        let _ = fs::remove_file(&tmp);

        let mut store = HistoryStore::load_or_new(tmp.clone());
        assert!(store.record_with_source(
            "#FF6363".to_string(),
            None,
            Some("Visual Studio Code".to_string())
        ));
        assert!(store.record_with_source(
            "https://raycast.com".to_string(),
            None,
            Some("Firefox".to_string())
        ));
        assert!(store.record_with_source(
            "hello@raycast.com".to_string(),
            None,
            Some("Firefox".to_string())
        ));
        assert!(store.record("Plain note".to_string(), None));

        let colors = store.list_filtered("", Some("color"));
        assert_eq!(colors.len(), 1);
        assert_eq!(colors[0].plain, "#FF6363");
        assert_eq!(colors[0].source_app.as_deref(), Some("Visual Studio Code"));

        let links = store.list_filtered("", Some("link"));
        assert_eq!(links.len(), 2);

        let filtered_links = store.list_filtered("hello@", Some("link"));
        assert_eq!(filtered_links.len(), 1);
        assert_eq!(filtered_links[0].content_type.as_deref(), Some("email"));

        let texts = store.list_filtered("", Some("text"));
        assert_eq!(texts.len(), 1);
        assert_eq!(texts[0].plain, "Plain note");

        let color_id = colors[0].id;
        assert_eq!(store.toggle_pin(color_id), Some(true));
        let pinned = store.list_filtered("", Some("pinned"));
        assert_eq!(pinned.len(), 1);
        assert_eq!(pinned[0].id, color_id);

        let _ = fs::remove_file(&tmp);
    }

    #[test]
    fn loads_legacy_json_without_new_fields() {
        let tmp = env::temp_dir().join("md2conf_history_legacy_unit_test.json");
        let legacy_json = r#"[{"id":1,"hash":123,"plain":"https://example.com","html":null,"pinned":false,"timestamp_secs":1700000000,"char_count":19}]"#;
        fs::write(&tmp, legacy_json).unwrap();

        let store = HistoryStore::load_or_new(tmp.clone());
        let items = store.list_filtered("", Some("link"));
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].content_type.as_deref(), Some("link"));
        assert_eq!(items[0].source_app, None);

        // Verify legacy plaintext file was migrated to encrypted PSENC1 format
        let raw_on_disk = fs::read_to_string(&tmp).unwrap();
        assert!(raw_on_disk.starts_with(ENC_PREFIX));
        assert!(!raw_on_disk.contains("https://example.com"));

        let _ = fs::remove_file(&tmp);
        let _ = fs::remove_file(key_path_for(&tmp));
    }

    #[test]
    fn encrypts_history_at_rest_and_scrubs_deleted_images() {
        let tmp = env::temp_dir().join("md2conf_history_sec_unit_test.json");
        let _ = fs::remove_file(&tmp);
        let _ = fs::remove_file(key_path_for(&tmp));

        let mut store = HistoryStore::load_or_new(tmp.clone());
        assert!(store.record("super_secret_otp_998877".to_string(), None));

        // On-disk file must be encrypted and not leak plaintext
        let raw = fs::read_to_string(&tmp).unwrap();
        assert!(raw.starts_with(ENC_PREFIX));
        assert!(!raw.contains("super_secret_otp_998877"));

        // Reloading with the same key restores plaintext
        let reloaded = HistoryStore::load_or_new(tmp.clone());
        assert_eq!(reloaded.list("").len(), 1);
        assert_eq!(reloaded.list("")[0].plain, "super_secret_otp_998877");

        // Deleting an image item removes its PNG file from disk
        let img_tmp = env::temp_dir().join("md2conf_history_sec_img_test.png");
        fs::write(&img_tmp, b"fake_png_bytes").unwrap();
        assert!(img_tmp.exists());

        store.items.push(HistoryItem {
            id: 999,
            hash: 999,
            plain: "Image 10x10".to_string(),
            html: None,
            image_path: Some(img_tmp.to_string_lossy().into_owned()),
            image_width: Some(10),
            image_height: Some(10),
            pinned: false,
            timestamp_secs: now_secs(),
            char_count: 14,
            source_app: None,
            content_type: Some("image".to_string()),
        });
        assert!(store.delete(999));
        assert!(!img_tmp.exists());

        let _ = fs::remove_file(&tmp);
        let _ = fs::remove_file(key_path_for(&tmp));
    }
}
