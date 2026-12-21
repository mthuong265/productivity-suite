//! User Extension Engine v3:
//! - Level 1 (Declarative): `no-view`, `clipboard`, `detail`, `list`, `table` (with inline-editing)
//! - Level 2 (Sandboxed Webview Mini-Apps): standalone `.html` or folder (`manifest.json` + `ui.html` + optional `backend.*`)
//! Scans `~/.config/productivity-suite/extensions/`.

use serde::{Deserialize, Serialize};
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtensionFloatingConfig {
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default)]
    pub width: Option<f64>,
    #[serde(default)]
    pub height: Option<f64>,
    #[serde(default = "default_true")]
    pub always_on_top: bool,
    #[serde(default)]
    pub transparent: bool,
    #[serde(default)]
    pub border: Option<bool>,
    #[serde(default)]
    pub background: Option<String>,
}

impl Default for ExtensionFloatingConfig {
    fn default() -> Self {
        Self {
            enabled: true,
            width: None,
            height: None,
            always_on_top: true,
            transparent: false,
            border: None,
            background: None,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct UserExtension {
    pub id: String,
    pub manifest_id: String,
    pub version: String,
    pub title: String,
    pub keyword: String,
    pub mode: String, // "no-view" | "clipboard" | "detail" | "list" | "table" | "webview"
    pub icon: String,
    pub icon_data_url: Option<String>,
    pub description: String,
    pub ai_hint: String,
    pub path: String,
    pub backend_path: Option<String>,
    pub floating: ExtensionFloatingConfig,
}

fn encode_base64(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity((bytes.len() + 2) / 3 * 4);
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as usize;
        let b1 = if chunk.len() > 1 { chunk[1] as usize } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as usize } else { 0 };
        out.push(TABLE[(b0 >> 2) & 0x3f] as char);
        out.push(TABLE[((b0 & 0x03) << 4) | ((b1 >> 4) & 0x0f)] as char);
        out.push(if chunk.len() > 1 {
            TABLE[((b1 & 0x0f) << 2) | ((b2 >> 6) & 0x03)] as char
        } else {
            '='
        });
        out.push(if chunk.len() > 2 {
            TABLE[b2 & 0x3f] as char
        } else {
            '='
        });
    }
    out
}

fn resolve_extension_icon_data_url(icon_spec: &str, base_dir: Option<&Path>) -> Option<String> {
    let trimmed = icon_spec.trim();
    if trimmed.starts_with("data:image/") {
        if trimmed.len() <= 350_000 {
            return Some(trimmed.to_string());
        }
        return None;
    }

    let dir = base_dir?;
    let lower = trimmed.to_lowercase();
    let is_image_spec = lower.ends_with(".svg")
        || lower.ends_with(".png")
        || lower.ends_with(".jpg")
        || lower.ends_with(".jpeg")
        || lower.ends_with(".webp")
        || lower.ends_with(".ico")
        || trimmed.contains('/');

    let candidates: Vec<&str> = if is_image_spec {
        vec![trimmed]
    } else if trimmed.is_empty() {
        vec!["icon.svg", "icon.png", "icon.webp"]
    } else {
        return None;
    };

    for rel in candidates {
        if rel.is_empty() || rel.contains("..") || Path::new(rel).is_absolute() {
            continue;
        }
        let path = dir.join(rel);
        if !path.is_file() {
            continue;
        }
        let Ok(bytes) = fs::read(&path) else {
            continue;
        };
        if bytes.is_empty() || bytes.len() > 256 * 1024 {
            continue;
        }
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_lowercase();
        let mime = match ext.as_str() {
            "svg" => "image/svg+xml",
            "png" => "image/png",
            "jpg" | "jpeg" => "image/jpeg",
            "webp" => "image/webp",
            "ico" => "image/x-icon",
            _ => continue,
        };
        return Some(format!("data:{mime};base64,{}", encode_base64(&bytes)));
    }
    None
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtensionListItem {
    pub title: String,
    #[serde(default)]
    pub subtitle: String,
    #[serde(default)]
    pub tag: String,
    #[serde(default)]
    pub copy: Option<String>,
    #[serde(default)]
    pub url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtensionTableAction {
    pub label: String,
    #[serde(default)]
    pub query: Option<String>,
    #[serde(default)]
    pub copy: Option<String>,
    #[serde(default)]
    pub accent: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtensionTableEditConfig {
    #[serde(default)]
    pub fields: Vec<String>,
    #[serde(default)]
    pub context: serde_json::Value,
    #[serde(default)]
    pub update_prefix: Option<String>,
    #[serde(default)]
    pub add_prefix: Option<String>,
    #[serde(default)]
    pub delete_prefix: Option<String>,
    #[serde(default)]
    pub options: std::collections::HashMap<String, Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtensionTableData {
    #[serde(default)]
    pub columns: Vec<String>,
    #[serde(default)]
    pub rows: Vec<Vec<String>>,
    #[serde(default)]
    pub summary: String,
    #[serde(default)]
    pub tsv: String,
    #[serde(default)]
    pub actions: Vec<ExtensionTableAction>,
    #[serde(default)]
    pub editable: Option<ExtensionTableEditConfig>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ExtensionRunResult {
    pub kind: String, // "toast" | "clipboard" | "detail" | "list" | "table" | "webview"
    pub ext_id: String,
    pub title: String,
    pub text: String,
    pub items: Vec<ExtensionListItem>,
    pub table: Option<ExtensionTableData>,
    pub html: Option<String>,
}

pub fn extensions_dir() -> PathBuf {
    if let Ok(home) = env::var("HOME") {
        return PathBuf::from(home).join(".config/productivity-suite/extensions");
    }
    PathBuf::from("/tmp/productivity-suite-extensions")
}

/// Seed 2 lightweight sample extensions on first use so users can test & customize immediately.
pub fn ensure_extensions_dir_seeded() -> PathBuf {
    let dir = extensions_dir();
    if !dir.exists() {
        let _ = fs::create_dir_all(&dir);

        let uuid_script = r#"#!/usr/bin/env bash
# @ps.title Generate UUID v4
# @ps.keyword uuid
# @ps.mode clipboard
# @ps.icon key
# @ps.description Generate a random UUID v4 and copy it to the clipboard

if [ -r /proc/sys/kernel/random/uuid ]; then
  cat /proc/sys/kernel/random/uuid
else
  python3 -c 'import uuid; print(uuid.uuid4())'
fi
"#;
        let uuid_path = dir.join("01-uuid.sh");
        if fs::write(&uuid_path, uuid_script).is_ok() {
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                let _ = fs::set_permissions(&uuid_path, fs::Permissions::from_mode(0o755));
            }
        }

        let ports_script = r#"#!/usr/bin/env bash
# @ps.title Listening Local Ports
# @ps.keyword ports
# @ps.mode list
# @ps.icon network
# @ps.description Inspect local listening TCP ports (returns Raycast-style JSON list)

python3 - << 'PY'
import json, subprocess, re

items = []
try:
    out = subprocess.check_output(["ss", "-tlnp"], text=True, stderr=subprocess.DEVNULL)
    for line in out.splitlines()[1:]:
        parts = line.split()
        if len(parts) < 4:
            continue
        addr = parts[3]
        port = addr.rsplit(":", 1)[-1]
        proc = " ".join(parts[5:]) if len(parts) > 5 else ""
        m = re.search(r'"([^"]+)"', proc)
        name = m.group(1) if m else "listening"
        items.append({
            "title": f":{port} — {name}",
            "subtitle": addr,
            "tag": f"Port {port}",
            "copy": f"http://127.0.0.1:{port}",
            "url": f"http://127.0.0.1:{port}",
        })
except Exception as e:
    items.append({"title": "Unable to inspect ports", "subtitle": str(e), "tag": "Error"})

print(json.dumps({"items": items[:40]}))
PY
"#;
        let ports_path = dir.join("02-ports.sh");
        if fs::write(&ports_path, ports_script).is_ok() {
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                let _ = fs::set_permissions(&ports_path, fs::Permissions::from_mode(0o755));
            }
        }
    }
    dir
}

pub fn parse_extension_metadata(path: &Path) -> Option<UserExtension> {
    let fname = path.file_name()?.to_string_lossy().to_string();
    if fname.starts_with('.') || fname.ends_with(".md") || fname.ends_with(".txt") || fname.ends_with(".json") {
        return None;
    }

    let is_html_file = fname.ends_with(".html") || fname.ends_with(".htm");
    let content = fs::read_to_string(path).unwrap_or_default();
    let mut title = String::new();
    let mut keyword = String::new();
    let mut mode = if is_html_file { "webview" } else { "detail" }.to_string();
    let mut icon = if is_html_file { "app-window" } else { "terminal" }.to_string();
    let mut description = String::new();
    let mut version = "0.0.0".to_string();
    let mut ai_hints: Vec<String> = Vec::new();

    for line in content.lines().take(45) {
        let trimmed = line
            .trim()
            .trim_start_matches("<!--")
            .trim_end_matches("-->")
            .trim()
            .trim_start_matches('#')
            .trim_start_matches("//")
            .trim();
        if let Some(v) = trimmed.strip_prefix("@ps.title").or_else(|| trimmed.strip_prefix("@raycast.title")) {
            title = v.trim().to_string();
        } else if let Some(v) = trimmed.strip_prefix("@ps.keyword") {
            keyword = v.trim().to_lowercase();
        } else if let Some(v) = trimmed.strip_prefix("@ps.mode").or_else(|| trimmed.strip_prefix("@raycast.mode")) {
            let m = v.trim().to_lowercase();
            mode = match m.as_str() {
                "silent" | "compact" | "no-view" => "no-view".to_string(),
                "clipboard" => "clipboard".to_string(),
                "list" => "list".to_string(),
                "table" => "table".to_string(),
                "webview" | "html" => "webview".to_string(),
                _ => "detail".to_string(),
            };
        } else if let Some(v) = trimmed.strip_prefix("@ps.icon") {
            let ic = v.trim().to_string();
            if !ic.is_empty() {
                icon = ic;
            }
        } else if let Some(v) = trimmed.strip_prefix("@ps.description").or_else(|| trimmed.strip_prefix("@raycast.description")) {
            description = v.trim().to_string();
        } else if let Some(v) = trimmed.strip_prefix("@ps.version") {
            let ver = v.trim();
            if !ver.is_empty() {
                version = ver.to_string();
            }
        } else if let Some(v) = trimmed.strip_prefix("@ps.ai_hint") {
            let h = v.trim();
            if !h.is_empty() {
                ai_hints.push(h.to_string());
            }
        }
    }

    if title.is_empty() {
        title = path
            .file_stem()
            .map(|s| s.to_string_lossy().replace(['-', '_'], " "))
            .unwrap_or(fname.clone());
    }

    let manifest_id = path
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| fname.clone());

    let icon_data_url = resolve_extension_icon_data_url(&icon, path.parent());

    Some(UserExtension {
        id: format!("ext:{fname}"),
        manifest_id,
        version,
        title,
        keyword,
        mode,
        icon,
        icon_data_url,
        description,
        ai_hint: ai_hints.join(" "),
        path: path.to_string_lossy().to_string(),
        backend_path: None,
        floating: ExtensionFloatingConfig::default(),
    })
}

#[derive(Debug, Deserialize)]
struct FolderExtensionManifest {
    #[serde(default)]
    id: String,
    #[serde(default)]
    version: String,
    #[serde(default)]
    title: String,
    #[serde(default)]
    keyword: String,
    #[serde(default)]
    mode: String,
    #[serde(default)]
    icon: String,
    #[serde(default)]
    description: String,
    #[serde(default)]
    ai_hint: serde_json::Value,
    #[serde(default)]
    entry: String,
    #[serde(default)]
    backend: String,
    #[serde(default)]
    floating: ExtensionFloatingConfig,
}

pub fn resolve_confined_file(dir: &Path, rel: &str) -> Option<PathBuf> {
    let trimmed = rel.trim();
    if trimmed.is_empty() {
        return None;
    }
    let rel_path = Path::new(trimmed);
    if rel_path.is_absolute()
        || rel_path
            .components()
            .any(|c| matches!(c, std::path::Component::ParentDir | std::path::Component::RootDir | std::path::Component::Prefix(_)))
    {
        return None;
    }
    let cand = dir.join(rel_path);
    let canon_dir = dir.canonicalize().ok()?;
    let canon_cand = cand.canonicalize().ok()?;
    if !canon_cand.starts_with(&canon_dir) || !canon_cand.is_file() {
        return None;
    }
    Some(canon_cand)
}

fn escape_closing_script_tag(js: &str) -> String {
    let bytes = js.as_bytes();
    let pat = b"</script";
    let mut out = String::with_capacity(js.len());
    let mut i = 0;
    let mut last = 0;
    while i + pat.len() <= bytes.len() {
        if bytes[i..i + pat.len()].eq_ignore_ascii_case(pat) {
            out.push_str(&js[last..i]);
            out.push_str("<\\/");
            out.push_str(&js[i + 2..i + pat.len()]);
            i += pat.len();
            last = i;
        } else {
            i += 1;
        }
    }
    out.push_str(&js[last..]);
    out
}

fn extract_script_src(tag_attrs: &str) -> Option<&str> {
    let bytes = tag_attrs.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        while i < bytes.len() && bytes[i].is_ascii_whitespace() {
            i += 1;
        }
        if i >= bytes.len() {
            break;
        }
        let name_start = i;
        while i < bytes.len()
            && !bytes[i].is_ascii_whitespace()
            && bytes[i] != b'='
            && bytes[i] != b'>'
        {
            i += 1;
        }
        let name = &tag_attrs[name_start..i];
        while i < bytes.len() && bytes[i].is_ascii_whitespace() {
            i += 1;
        }
        if i < bytes.len() && bytes[i] == b'=' {
            i += 1;
            while i < bytes.len() && bytes[i].is_ascii_whitespace() {
                i += 1;
            }
            if i >= bytes.len() {
                break;
            }
            let val = if bytes[i] == b'"' || bytes[i] == b'\'' {
                let q = bytes[i];
                i += 1;
                let v_start = i;
                while i < bytes.len() && bytes[i] != q {
                    i += 1;
                }
                let v = &tag_attrs[v_start..i];
                if i < bytes.len() {
                    i += 1;
                }
                v
            } else {
                let v_start = i;
                while i < bytes.len() && !bytes[i].is_ascii_whitespace() && bytes[i] != b'>' {
                    i += 1;
                }
                &tag_attrs[v_start..i]
            };
            if name.eq_ignore_ascii_case("src") {
                return Some(val.trim());
            }
        }
    }
    None
}

fn find_ascii_ci(haystack: &[u8], start: usize, needle: &[u8]) -> Option<usize> {
    if needle.is_empty() || start + needle.len() > haystack.len() {
        return None;
    }
    (start..=haystack.len() - needle.len())
        .find(|&pos| haystack[pos..pos + needle.len()].eq_ignore_ascii_case(needle))
}

fn inline_local_webview_scripts(html: &str, base_dir: &Path) -> String {
    let bytes = html.as_bytes();
    let mut out = String::with_capacity(html.len());
    let mut cursor = 0;

    while let Some(tag_start) = find_ascii_ci(bytes, cursor, b"<script") {
        let after_kw = tag_start + b"<script".len();
        if after_kw < bytes.len()
            && !bytes[after_kw].is_ascii_whitespace()
            && bytes[after_kw] != b'>'
        {
            out.push_str(&html[cursor..after_kw]);
            cursor = after_kw;
            continue;
        }

        // Find '>' of opening <script ...> respecting quotes
        let mut p = after_kw;
        let mut quote: Option<u8> = None;
        let mut tag_end = None;
        while p < bytes.len() {
            let b = bytes[p];
            if let Some(q) = quote {
                if b == q {
                    quote = None;
                }
            } else if b == b'"' || b == b'\'' {
                quote = Some(b);
            } else if b == b'>' {
                tag_end = Some(p);
                break;
            }
            p += 1;
        }
        let Some(open_gt) = tag_end else {
            break;
        };

        let Some(close_start) = find_ascii_ci(bytes, open_gt + 1, b"</script>") else {
            out.push_str(&html[cursor..open_gt + 1]);
            cursor = open_gt + 1;
            continue;
        };

        let attrs = &html[after_kw..open_gt];
        let body = &html[open_gt + 1..close_start];
        let close_end = close_start + b"</script>".len();

        let inlined = if body.trim().is_empty() {
            extract_script_src(attrs).and_then(|src| {
                let lower = src.to_ascii_lowercase();
                if src.is_empty()
                    || lower.starts_with("http://")
                    || lower.starts_with("https://")
                    || lower.starts_with("//")
                    || lower.starts_with("data:")
                    || lower.starts_with("blob:")
                    || src.starts_with('/')
                {
                    return None;
                }
                let confined = resolve_confined_file(base_dir, src)?;
                let js = fs::read_to_string(&confined).ok()?;
                let safe_js = escape_closing_script_tag(&js);
                Some(format!("<script>/* inlined: {src} */\n{safe_js}\n</script>"))
            })
        } else {
            None
        };

        if let Some(replacement) = inlined {
            out.push_str(&html[cursor..tag_start]);
            out.push_str(&replacement);
            cursor = close_end;
        } else {
            out.push_str(&html[cursor..open_gt + 1]);
            cursor = open_gt + 1;
        }
    }

    out.push_str(&html[cursor..]);
    out
}

fn parse_folder_extension(dir: &Path) -> Option<UserExtension> {
    let dir_name = dir.file_name()?.to_string_lossy().to_string();
    if dir_name.starts_with('.') || dir_name == "__pycache__" || dir_name == "node_modules" {
        return None;
    }

    let manifest_path = dir.join("manifest.json");
    let manifest: Option<FolderExtensionManifest> = fs::read_to_string(&manifest_path)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok());

    let entry_rel = manifest
        .as_ref()
        .map(|m| m.entry.trim())
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .unwrap_or_else(|| {
            if dir.join("ui.html").is_file() {
                "ui.html".to_string()
            } else {
                "index.html".to_string()
            }
        });

    let entry_path = resolve_confined_file(dir, &entry_rel)?;

    let backend_path = manifest
        .as_ref()
        .map(|m| m.backend.trim())
        .filter(|s| !s.is_empty())
        .and_then(|b| resolve_confined_file(dir, b))
        .or_else(|| {
            ["backend.py", "backend.js", "backend.sh"]
                .iter()
                .find_map(|b| resolve_confined_file(dir, b))
        })
        .map(|p| p.to_string_lossy().to_string());

    let (manifest_id, version, title, keyword, mode, icon, description, ai_hint, floating) = if let Some(m) = manifest {
        let hint = match m.ai_hint {
            serde_json::Value::String(s) => s.trim().to_string(),
            serde_json::Value::Array(arr) => arr
                .into_iter()
                .filter_map(|v| v.as_str().map(|s| s.trim().to_string()))
                .filter(|s| !s.is_empty())
                .collect::<Vec<_>>()
                .join(" "),
            _ => String::new(),
        };
        let resolved_mode = match m.mode.trim().to_lowercase().as_str() {
            "" | "webview" | "html" => "webview".to_string(),
            "table" => "table".to_string(),
            "list" => "list".to_string(),
            "clipboard" => "clipboard".to_string(),
            "no-view" | "silent" => "no-view".to_string(),
            _ => "detail".to_string(),
        };
        (
            if m.id.trim().is_empty() {
                dir_name.clone()
            } else {
                m.id.trim().to_string()
            },
            if m.version.trim().is_empty() {
                "0.0.0".to_string()
            } else {
                m.version.trim().to_string()
            },
            if m.title.trim().is_empty() {
                dir_name.replace(['-', '_'], " ")
            } else {
                m.title.trim().to_string()
            },
            m.keyword.trim().to_lowercase(),
            resolved_mode,
            if m.icon.trim().is_empty() {
                "app-window".to_string()
            } else {
                m.icon.trim().to_string()
            },
            m.description.trim().to_string(),
            hint,
            m.floating,
        )
    } else {
        (
            dir_name.clone(),
            "0.0.0".to_string(),
            dir_name.replace(['-', '_'], " "),
            dir_name.to_lowercase(),
            "webview".to_string(),
            "app-window".to_string(),
            String::new(),
            String::new(),
            ExtensionFloatingConfig::default(),
        )
    };

    let icon_data_url = resolve_extension_icon_data_url(
        if icon == "app-window" { "" } else { &icon },
        Some(dir),
    );
    let fallback_icon = if icon.trim().is_empty() || icon.contains('/') || icon.contains('.') {
        "app-window".to_string()
    } else {
        icon
    };

    Some(UserExtension {
        id: format!("ext:{dir_name}"),
        manifest_id,
        version,
        title,
        keyword,
        mode,
        icon: fallback_icon,
        icon_data_url,
        description,
        ai_hint,
        path: entry_path.to_string_lossy().to_string(),
        backend_path,
        floating,
    })
}

pub fn list_extensions() -> Vec<UserExtension> {
    let dir = ensure_extensions_dir_seeded();
    let Ok(entries) = fs::read_dir(&dir) else {
        return Vec::new();
    };
    let mut out = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_file() {
            if let Some(ext) = parse_extension_metadata(&path) {
                out.push(ext);
            }
        } else if path.is_dir() {
            if let Some(ext) = parse_folder_extension(&path) {
                out.push(ext);
            }
        }
    }
    out.sort_by(|a, b| a.id.cmp(&b.id));
    out
}

pub fn run_extension(
    ext_id: &str,
    query: &str,
    clipboard_text: &str,
) -> Result<ExtensionRunResult, String> {
    let ext = list_extensions()
        .into_iter()
        .find(|e| e.id == ext_id)
        .ok_or_else(|| format!("Extension not found: {ext_id}"))?;

    let trimmed_query = query.trim();
    let entry_path = Path::new(&ext.path);
    let entry_ext_lower = entry_path
        .extension()
        .map(|s| s.to_string_lossy().to_lowercase())
        .unwrap_or_default();

    // Level 2: Static HTML / Folder Mini-App entry (when opening UI with empty query)
    if (entry_ext_lower == "html" || entry_ext_lower == "htm") && trimmed_query.is_empty() {
        let raw_html = fs::read_to_string(entry_path)
            .map_err(|e| format!("Failed to read webview HTML for {}: {e}", ext.title))?;
        let base_dir = entry_path.parent().unwrap_or_else(|| Path::new("."));
        let html = inline_local_webview_scripts(&raw_html, base_dir);
        return Ok(ExtensionRunResult {
            kind: "webview".to_string(),
            ext_id: ext.id,
            title: ext.title,
            text: ext.description,
            items: Vec::new(),
            table: None,
            html: Some(html),
        });
    }

    // If an HTML webview extension is invoked with a query (from `window.ps.run(...)` or AI Agent),
    // dispatch to its optional `backend_path` script.
    let exec_path = if entry_ext_lower == "html" || entry_ext_lower == "htm" {
        match &ext.backend_path {
            Some(bp) => PathBuf::from(bp),
            None => {
                let raw_html = fs::read_to_string(entry_path)
                    .map_err(|e| format!("Failed to read webview HTML for {}: {e}", ext.title))?;
                let base_dir = entry_path.parent().unwrap_or_else(|| Path::new("."));
                let html = inline_local_webview_scripts(&raw_html, base_dir);
                return Ok(ExtensionRunResult {
                    kind: "webview".to_string(),
                    ext_id: ext.id,
                    title: ext.title,
                    text: ext.description,
                    items: Vec::new(),
                    table: None,
                    html: Some(html),
                });
            }
        }
    } else {
        entry_path.to_path_buf()
    };

    let ext_lower = exec_path
        .extension()
        .map(|s| s.to_string_lossy().to_lowercase())
        .unwrap_or_default();

    let mut cmd = match ext_lower.as_str() {
        "sh" | "bash" => {
            let mut c = Command::new("bash");
            c.arg(&exec_path);
            c
        }
        "py" => {
            let mut c = Command::new("python3");
            c.arg(&exec_path);
            c
        }
        "js" | "mjs" => {
            let mut c = Command::new("node");
            c.arg(&exec_path);
            c
        }
        _ => Command::new(&exec_path),
    };

    if !trimmed_query.is_empty() {
        cmd.arg(trimmed_query);
    }
    cmd.env("PS_QUERY", trimmed_query)
        .env("PS_CLIPBOARD", clipboard_text)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Failed to execute extension {}: {e}", ext.title))?;

    let stdout_pipe = child.stdout.take();
    let stderr_pipe = child.stderr.take();
    let out_handle = std::thread::spawn(move || -> Vec<u8> {
        let mut buf = Vec::new();
        if let Some(mut r) = stdout_pipe {
            let _ = std::io::Read::read_to_end(&mut r, &mut buf);
        }
        buf
    });
    let err_handle = std::thread::spawn(move || -> Vec<u8> {
        let mut buf = Vec::new();
        if let Some(mut r) = stderr_pipe {
            let _ = std::io::Read::read_to_end(&mut r, &mut buf);
        }
        buf
    });

    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(30);
    let status = loop {
        match child.try_wait() {
            Ok(Some(st)) => break st,
            Ok(None) => {
                if std::time::Instant::now() >= deadline {
                    let _ = child.kill();
                    let _ = child.wait();
                    return Err(format!("Extension '{}' timed out after 30s.", ext.title));
                }
                std::thread::sleep(std::time::Duration::from_millis(25));
            }
            Err(e) => return Err(format!("Failed waiting for extension {}: {e}", ext.title)),
        }
    };

    let stdout_bytes = out_handle.join().unwrap_or_default();
    let stderr_bytes = err_handle.join().unwrap_or_default();
    let stdout = String::from_utf8_lossy(&stdout_bytes).trim().to_string();
    let stderr = String::from_utf8_lossy(&stderr_bytes).trim().to_string();

    if !status.success() {
        return Err(if !stderr.is_empty() {
            stderr
        } else if !stdout.is_empty() {
            stdout
        } else {
            format!("Extension exited with status {}", status)
        });
    }

    // Level 2: Dynamic Webview HTML returned by a script (`@ps.mode webview` when rendering UI)
    let looks_like_html = {
        let low = stdout.trim_start().to_lowercase();
        low.starts_with("<!doctype html") || low.starts_with("<html") || low.starts_with("<div") || low.starts_with("<style")
    };
    if ext.mode == "webview" && (trimmed_query.is_empty() || looks_like_html) && !stdout.starts_with('{') {
        return Ok(ExtensionRunResult {
            kind: "webview".to_string(),
            ext_id: ext.id,
            title: ext.title,
            text: ext.description,
            items: Vec::new(),
            table: None,
            html: Some(stdout),
        });
    }

    // Table JSON response (supports `@ps.mode table` or dynamic JSON with `columns` + `rows`)
    if ext.mode == "table" || (stdout.starts_with('{') && stdout.contains("\"columns\"") && stdout.contains("\"rows\"")) {
        #[derive(Deserialize)]
        struct RawTable {
            #[serde(default)]
            title: Option<String>,
            #[serde(default)]
            text: Option<String>,
            #[serde(default)]
            columns: Vec<String>,
            #[serde(default)]
            rows: Vec<Vec<String>>,
            #[serde(default)]
            summary: String,
            #[serde(default)]
            tsv: String,
            #[serde(default)]
            actions: Vec<ExtensionTableAction>,
            #[serde(default)]
            editable: Option<ExtensionTableEditConfig>,
        }
        if let Ok(parsed) = serde_json::from_str::<RawTable>(&stdout) {
            if !parsed.columns.is_empty() {
                let text = parsed.text.unwrap_or_else(|| parsed.summary.clone());
                return Ok(ExtensionRunResult {
                    kind: "table".to_string(),
                    ext_id: ext.id,
                    title: parsed.title.unwrap_or(ext.title),
                    text,
                    items: Vec::new(),
                    table: Some(ExtensionTableData {
                        columns: parsed.columns,
                        rows: parsed.rows,
                        summary: parsed.summary,
                        tsv: parsed.tsv,
                        actions: parsed.actions,
                        editable: parsed.editable,
                    }),
                    html: None,
                });
            }
        }
    }

    if ext.mode == "list" || (stdout.starts_with('{') && stdout.contains("\"items\"")) {
        #[derive(Deserialize)]
        struct RawList {
            #[serde(default)]
            items: Vec<ExtensionListItem>,
        }
        if let Ok(parsed) = serde_json::from_str::<RawList>(&stdout) {
            return Ok(ExtensionRunResult {
                kind: "list".to_string(),
                ext_id: ext.id,
                title: ext.title,
                text: String::new(),
                items: parsed.items,
                table: None,
                html: None,
            });
        }
    }

    if ext.mode == "clipboard" {
        if !stdout.is_empty() {
            core_clipboard::write_rich_html(&stdout, &stdout)
                .or_else(|_| {
                    let mut p = Command::new("xclip")
                        .args(["-selection", "clipboard"])
                        .stdin(Stdio::piped())
                        .spawn()
                        .map_err(|e| e.to_string())?;
                    if let Some(mut stdin) = p.stdin.take() {
                        use std::io::Write;
                        let _ = stdin.write_all(stdout.as_bytes());
                    }
                    let _ = p.wait();
                    Ok::<(), String>(())
                })?;
        }
        return Ok(ExtensionRunResult {
            kind: "clipboard".to_string(),
            ext_id: ext.id,
            title: ext.title,
            text: if stdout.is_empty() {
                "Done.".to_string()
            } else {
                format!("Copied: {}", stdout.chars().take(64).collect::<String>())
            },
            items: Vec::new(),
            table: None,
            html: None,
        });
    }

    if ext.mode == "no-view" {
        let done_text = if stdout.is_empty() {
            format!("{} completed.", ext.title)
        } else {
            stdout.lines().next().unwrap_or("Done.").to_string()
        };
        return Ok(ExtensionRunResult {
            kind: "toast".to_string(),
            ext_id: ext.id,
            title: ext.title,
            text: done_text,
            items: Vec::new(),
            table: None,
            html: None,
        });
    }

    Ok(ExtensionRunResult {
        kind: "detail".to_string(),
        ext_id: ext.id,
        title: ext.title,
        text: if stdout.is_empty() {
            "(No output)".to_string()
        } else {
            stdout
        },
        items: Vec::new(),
        table: None,
        html: None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_raycast_and_ps_headers() {
        let dir = env::temp_dir().join("ps_ext_test");
        let _ = fs::create_dir_all(&dir);
        let f = dir.join("hello.sh");
        fs::write(
            &f,
            "#!/usr/bin/env bash\n# @raycast.title Hello Demo\n# @ps.keyword hi\n# @ps.mode clipboard\necho hi\n",
        )
        .unwrap();
        let meta = parse_extension_metadata(&f).unwrap();
        assert_eq!(meta.title, "Hello Demo");
        assert_eq!(meta.keyword, "hi");
        assert_eq!(meta.mode, "clipboard");
        let _ = fs::remove_file(&f);
    }

    #[test]
    fn parses_folder_webview_manifest_and_single_html() {
        let root = env::temp_dir().join("ps_ext_v3_test");
        let app_dir = root.join("demo-kanban");
        let _ = fs::create_dir_all(&app_dir);
        fs::write(
            app_dir.join("manifest.json"),
            r#"{"id":"kanban-demo","version":"1.2.0","title":"Kanban Demo","keyword":"kanban","mode":"webview","entry":"ui.html","backend":"backend.py","ai_hint":["list","add"]}"#,
        )
        .unwrap();
        fs::write(app_dir.join("ui.html"), "<html><body>Hi</body></html>").unwrap();
        fs::write(app_dir.join("backend.py"), "print('ok')").unwrap();

        let meta = parse_folder_extension(&app_dir).unwrap();
        assert_eq!(meta.id, "ext:demo-kanban");
        assert_eq!(meta.manifest_id, "kanban-demo");
        assert_eq!(meta.version, "1.2.0");
        assert_eq!(meta.mode, "webview");
        assert_eq!(meta.ai_hint, "list add");
        assert!(meta.backend_path.is_some());

        let html_file = root.join("mini.html");
        fs::write(&html_file, "<!-- @ps.title Mini Calc -->\n<!-- @ps.keyword mcalc -->\n<div>Hi</div>").unwrap();
        let html_meta = parse_extension_metadata(&html_file).unwrap();
        assert_eq!(html_meta.title, "Mini Calc");
        assert_eq!(html_meta.mode, "webview");

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn parses_floating_manifest_defaults_and_overrides() {
        let root = env::temp_dir().join("ps_ext_floating_test");
        let _ = fs::remove_dir_all(&root);
        let def_dir = root.join("default-ext");
        let custom_dir = root.join("custom-ext");
        fs::create_dir_all(&def_dir).unwrap();
        fs::create_dir_all(&custom_dir).unwrap();

        fs::write(def_dir.join("manifest.json"), r#"{"title":"Default"}"#).unwrap();
        fs::write(def_dir.join("ui.html"), "<div>ok</div>").unwrap();
        let def_meta = parse_folder_extension(&def_dir).unwrap();
        assert!(def_meta.floating.enabled);
        assert!(def_meta.floating.always_on_top);
        assert!(!def_meta.floating.transparent);
        assert!(def_meta.floating.width.is_none());
        assert!(def_meta.floating.height.is_none());

        fs::write(
            custom_dir.join("manifest.json"),
            r#"{"title":"Custom","floating":{"enabled":true,"width":360,"height":480,"always_on_top":false,"transparent":true,"border":false,"background":"transparent"}}"#,
        )
        .unwrap();
        fs::write(custom_dir.join("ui.html"), "<div>ok</div>").unwrap();
        let custom_meta = parse_folder_extension(&custom_dir).unwrap();
        assert!(custom_meta.floating.enabled);
        assert_eq!(custom_meta.floating.width, Some(360.0));
        assert_eq!(custom_meta.floating.height, Some(480.0));
        assert!(!custom_meta.floating.always_on_top);
        assert!(custom_meta.floating.transparent);
        assert_eq!(custom_meta.floating.border, Some(false));
        assert_eq!(custom_meta.floating.background.as_deref(), Some("transparent"));

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn resolves_custom_extension_icons_and_blocks_traversal() {
        let root = env::temp_dir().join("ps_ext_icon_test");
        let _ = fs::remove_dir_all(&root);
        let app_dir = root.join("icon-ext");
        fs::create_dir_all(&app_dir).unwrap();
        fs::write(app_dir.join("ui.html"), "<div>ok</div>").unwrap();
        fs::write(app_dir.join("icon.svg"), "<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>").unwrap();

        // Auto-detected icon.svg when manifest omits icon
        fs::write(app_dir.join("manifest.json"), r#"{"title":"Auto Icon"}"#).unwrap();
        let auto_meta = parse_folder_extension(&app_dir).unwrap();
        assert!(auto_meta
            .icon_data_url
            .as_deref()
            .unwrap_or("")
            .starts_with("data:image/svg+xml;base64,"));

        // Explicit data:image URL
        fs::write(
            app_dir.join("manifest.json"),
            r#"{"title":"Data Icon","icon":"data:image/png;base64,iVBORw0KGgo="}"#,
        )
        .unwrap();
        let data_meta = parse_folder_extension(&app_dir).unwrap();
        assert_eq!(
            data_meta.icon_data_url.as_deref(),
            Some("data:image/png;base64,iVBORw0KGgo=")
        );

        // Path traversal rejected
        fs::write(
            app_dir.join("manifest.json"),
            r#"{"title":"Bad Icon","icon":"../secret.png"}"#,
        )
        .unwrap();
        let bad_meta = parse_folder_extension(&app_dir).unwrap();
        assert!(bad_meta.icon_data_url.is_none());

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn inlines_confined_local_scripts_and_blocks_traversal_or_remote() {
        let root = env::temp_dir().join("ps_ext_inline_js_test");
        let _ = fs::remove_dir_all(&root);
        let app_dir = root.join("mochi");
        let vendor_dir = app_dir.join("vendor");
        fs::create_dir_all(&vendor_dir).unwrap();
        fs::write(root.join("escape.js"), "window.ESCAPED=1;").unwrap();
        fs::write(
            vendor_dir.join("three.min.js"),
            "window.THREE={Scene:function(){}};var s='</script>';",
        )
        .unwrap();

        let html = concat!(
            "<html><head>",
            "<script src=\"./vendor/three.min.js\"></script>",
            "<script src=\"../escape.js\"></script>",
            "<script src=\"https://cdn.example.com/a.js\"></script>",
            "</head></html>"
        );
        let out = inline_local_webview_scripts(html, &app_dir);
        assert!(out.contains("window.THREE={Scene:function(){}};"));
        assert!(out.contains("var s='<\\/script>';"));
        assert!(!out.contains("window.ESCAPED"));
        assert!(out.contains("<script src=\"../escape.js\"></script>"));
        assert!(out.contains("<script src=\"https://cdn.example.com/a.js\"></script>"));

        let _ = fs::remove_dir_all(&root);
    }
}
