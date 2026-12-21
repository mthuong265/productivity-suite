//! Centralized application configuration (`config.json`, 0600 permissions).

use serde::{Deserialize, Serialize};
use std::env;
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppConfig {
    #[serde(default = "default_true")]
    pub pixel_wave_enabled: bool,
    #[serde(default = "default_true")]
    pub wiggle_shelf_enabled: bool,
    #[serde(default = "default_ime")]
    pub default_ime: String, // "en" | "telex" | "vni"
    #[serde(default = "default_ai_provider")]
    pub ai_provider: String, // "openai" | "gemini" | "openrouter" | "ollama" | "custom"
    #[serde(default = "default_ai_base_url")]
    pub ai_base_url: String,
    #[serde(default)]
    pub ai_api_key: String,
    #[serde(default = "default_ai_model")]
    pub ai_model: String,
    #[serde(default = "default_ai_system_prompt")]
    pub ai_system_prompt: String,
    #[serde(default = "default_update_repo")]
    pub update_repo: String, // e.g. "OWNER/REPO" on GitHub
}

fn default_true() -> bool {
    true
}
fn default_ime() -> String {
    "en".to_string()
}
fn default_ai_provider() -> String {
    "gemini".to_string()
}
fn default_ai_base_url() -> String {
    "https://generativelanguage.googleapis.com/v1beta/openai".to_string()
}
fn default_ai_model() -> String {
    "gemini-2.5-flash".to_string()
}
fn default_ai_system_prompt() -> String {
    "You are a concise, accurate productivity assistant. Reply directly and clearly in the user's language.".to_string()
}
fn default_update_repo() -> String {
    "mthuong265/productivity-suite".to_string()
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            pixel_wave_enabled: true,
            wiggle_shelf_enabled: true,
            default_ime: default_ime(),
            ai_provider: default_ai_provider(),
            ai_base_url: default_ai_base_url(),
            ai_api_key: String::new(),
            ai_model: default_ai_model(),
            ai_system_prompt: default_ai_system_prompt(),
            update_repo: default_update_repo(),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct AppConfigPublic {
    pub pixel_wave_enabled: bool,
    pub wiggle_shelf_enabled: bool,
    pub default_ime: String,
    pub ai_provider: String,
    pub ai_base_url: String,
    pub has_ai_key: bool,
    pub ai_key_preview: String,
    pub ai_model: String,
    pub ai_system_prompt: String,
    pub update_repo: String,
}

pub fn mask_secret(s: &str) -> String {
    let t = s.trim();
    if t.is_empty() {
        return String::new();
    }
    if t.len() <= 8 {
        return "••••••••".to_string();
    }
    format!("{}••••{}", &t[..4], &t[t.len() - 4..])
}

pub fn default_config_path() -> PathBuf {
    if let Ok(home) = env::var("HOME") {
        return PathBuf::from(home).join(".local/share/productivity-suite/config.json");
    }
    PathBuf::from("/tmp/productivity_suite_config.json")
}

pub struct ConfigStore {
    path: PathBuf,
    config: AppConfig,
}

impl ConfigStore {
    pub fn load_or_new(path: PathBuf) -> Self {
        let config: AppConfig = fs::read_to_string(&path)
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_default();
        Self { path, config }
    }

    pub fn get(&self) -> AppConfig {
        self.config.clone()
    }

    pub fn get_public(&self) -> AppConfigPublic {
        let c = &self.config;
        AppConfigPublic {
            pixel_wave_enabled: c.pixel_wave_enabled,
            wiggle_shelf_enabled: c.wiggle_shelf_enabled,
            default_ime: c.default_ime.clone(),
            ai_provider: c.ai_provider.clone(),
            ai_base_url: c.ai_base_url.clone(),
            has_ai_key: !c.ai_api_key.trim().is_empty(),
            ai_key_preview: mask_secret(&c.ai_api_key),
            ai_model: c.ai_model.clone(),
            ai_system_prompt: c.ai_system_prompt.clone(),
            update_repo: c.update_repo.clone(),
        }
    }

    pub fn update(&mut self, next: AppConfig) -> AppConfigPublic {
        self.config = next;
        self.persist();
        self.get_public()
    }

    fn persist(&self) {
        if let Some(parent) = self.path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        if let Ok(json) = serde_json::to_string_pretty(&self.config) {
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
}
