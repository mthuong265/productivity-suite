//! Frecency usage tracker and deterministic clipboard context suggestion engine.

use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct UsageEntry {
    pub count: u64,
    pub last_used_secs: u64,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct ContextSuggestion {
    pub action_id: String,
    pub title: String,
    pub icon: &'static str,
    pub tag: String,
    pub payload: String,
}

#[derive(Debug)]
pub struct UsageStore {
    path: PathBuf,
    entries: HashMap<String, UsageEntry>,
}

fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

pub fn default_usage_path() -> PathBuf {
    if let Ok(home) = env::var("HOME") {
        return PathBuf::from(home)
            .join(".local/share/productivity-suite/usage_frecency.json");
    }
    PathBuf::from("/tmp/productivity_suite_usage_frecency.json")
}

impl UsageStore {
    pub fn load_or_new(path: PathBuf) -> Self {
        let entries: HashMap<String, UsageEntry> = fs::read_to_string(&path)
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_default();
        Self { path, entries }
    }

    fn persist(&self) {
        if let Some(parent) = self.path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        if let Ok(json) = serde_json::to_string_pretty(&self.entries) {
            let tmp = self.path.with_extension("json.tmp");
            if fs::write(&tmp, json).is_ok() {
                let _ = fs::rename(&tmp, &self.path);
            }
        }
    }

    pub fn record(&mut self, key: &str) {
        let entry = self.entries.entry(key.to_string()).or_default();
        entry.count += 1;
        entry.last_used_secs = now_secs();
        self.persist();
    }

    /// Compute Frecency score (frequency weighted by recency decay).
    pub fn score(&self, key: &str) -> f64 {
        let Some(entry) = self.entries.get(key) else {
            return 0.0;
        };
        let age = now_secs().saturating_sub(entry.last_used_secs);
        let weight = if age < 3_600 {
            4.0
        } else if age < 86_400 {
            2.5
        } else if age < 7 * 86_400 {
            1.5
        } else {
            1.0
        };
        (entry.count as f64) * weight
    }

    /// Return top N keys matching a prefix (e.g. `"app:"`) ordered by descending frecency.
    pub fn top_with_prefix(&self, prefix: &str, limit: usize) -> Vec<String> {
        let mut pairs: Vec<(String, f64)> = self
            .entries
            .keys()
            .filter(|k| k.starts_with(prefix))
            .map(|k| (k.clone(), self.score(k)))
            .collect();
        pairs.sort_by(|a, b| b.1.total_cmp(&a.1));
        pairs
            .into_iter()
            .take(limit)
            .map(|(k, _)| k.trim_start_matches(prefix).to_string())
            .collect()
    }
}

fn expand_tilde(path_str: &str) -> PathBuf {
    if let Some(rest) = path_str.strip_prefix("~/") {
        if let Ok(home) = env::var("HOME") {
            return PathBuf::from(home).join(rest);
        }
    }
    PathBuf::from(path_str)
}

fn parse_hex_color(s: &str) -> Option<(u8, u8, u8)> {
    let hex = s.strip_prefix('#')?;
    if hex.len() == 6 && hex.chars().all(|c| c.is_ascii_hexdigit()) {
        let r = u8::from_str_radix(&hex[0..2], 16).ok()?;
        let g = u8::from_str_radix(&hex[2..4], 16).ok()?;
        let b = u8::from_str_radix(&hex[4..6], 16).ok()?;
        return Some((r, g, b));
    }
    None
}

pub fn decode_base64_utf8(input: &str) -> Option<String> {
    let s = input.trim();
    if s.len() < 12 || s.len() % 4 != 0 || s.contains(char::is_whitespace) {
        return None;
    }
    let mut out = Vec::with_capacity(s.len() * 3 / 4);
    let bytes = s.as_bytes();
    let val = |b: u8| -> Option<u8> {
        match b {
            b'A'..=b'Z' => Some(b - b'A'),
            b'a'..=b'z' => Some(b - b'a' + 26),
            b'0'..=b'9' => Some(b - b'0' + 52),
            b'+' => Some(62),
            b'/' => Some(63),
            _ => None,
        }
    };
    for chunk in bytes.chunks_exact(4) {
        let a = val(chunk[0])?;
        let b = val(chunk[1])?;
        out.push((a << 2) | (b >> 4));
        if chunk[2] != b'=' {
            let c = val(chunk[2])?;
            out.push((b << 4) | (c >> 2));
            if chunk[3] != b'=' {
                let d = val(chunk[3])?;
                out.push((c << 6) | d);
            }
        }
    }
    let text = String::from_utf8(out).ok()?;
    if text.chars().all(|c| !c.is_control() || matches!(c, '\n' | '\r' | '\t')) {
        Some(text)
    } else {
        None
    }
}

/// Inspect clipboard or pasted text and predict the most relevant instant actions.
pub fn detect_clipboard_suggestions(
    plain: &str,
    html_opt: Option<&str>,
) -> Vec<ContextSuggestion> {
    let trimmed = plain.trim();
    if trimmed.is_empty() && html_opt.is_none() {
        return Vec::new();
    }

    let mut suggestions = Vec::new();

    // 1. Local file or folder path (supports /... and ~/...)
    if !trimmed.contains('\n') && (trimmed.starts_with('/') || trimmed.starts_with("~/")) {
        let p = expand_tilde(trimmed);
        let full_str = p.to_string_lossy().into_owned();
        if p.is_dir() {
            let name = p
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or(trimmed);
            suggestions.push(ContextSuggestion {
                action_id: "ctx.open_path".to_string(),
                title: format!("Open {name} in File Manager"),
                icon: "folder-open",
                tag: "Folder".to_string(),
                payload: full_str,
            });
        } else if p.is_file() {
            let name = p
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or(trimmed);
            let lower_path = trimmed.to_lowercase();
            if lower_path.ends_with(".md") || lower_path.ends_with(".markdown") {
                suggestions.push(ContextSuggestion {
                    action_id: "ctx.convert_md_path".to_string(),
                    title: format!("Convert {name} to Confluence"),
                    icon: "clipboard-check",
                    tag: "Markdown File".to_string(),
                    payload: full_str.clone(),
                });
            } else if lower_path.ends_with(".pdf") {
                suggestions.push(ContextSuggestion {
                    action_id: "ctx.compress_pdf".to_string(),
                    title: format!("Compress {name} (PDF)"),
                    icon: "file-archive",
                    tag: "Compress PDF".to_string(),
                    payload: full_str.clone(),
                });
            } else if lower_path.ends_with(".png") {
                suggestions.push(ContextSuggestion {
                    action_id: "ctx.compress_png".to_string(),
                    title: format!("Compress {name} (PNG)"),
                    icon: "image",
                    tag: "Compress PNG".to_string(),
                    payload: full_str.clone(),
                });
            }
            suggestions.push(ContextSuggestion {
                action_id: "ctx.open_path".to_string(),
                title: format!("Open {name}"),
                icon: "file",
                tag: "File".to_string(),
                payload: full_str.clone(),
            });
            if let Some(parent) = p.parent() {
                suggestions.push(ContextSuggestion {
                    action_id: "ctx.open_path".to_string(),
                    title: format!("Reveal {name} in File Manager"),
                    icon: "eye",
                    tag: "File Manager".to_string(),
                    payload: parent.to_string_lossy().into_owned(),
                });
            }
        }
    }

    // 2. HTTP(S) URL or www. link
    if !trimmed.contains('\n')
        && !trimmed.contains(' ')
        && (trimmed.starts_with("https://")
            || trimmed.starts_with("http://")
            || trimmed.starts_with("www."))
    {
        let full_url = if trimmed.starts_with("www.") {
            format!("https://{trimmed}")
        } else {
            trimmed.to_string()
        };
        let host_preview = trimmed
            .trim_start_matches("https://")
            .trim_start_matches("http://")
            .chars()
            .take(38)
            .collect::<String>();
        suggestions.push(ContextSuggestion {
            action_id: "ctx.open_url".to_string(),
            title: format!("Open {host_preview} in Browser"),
            icon: "globe",
            tag: "URL".to_string(),
            payload: full_url,
        });
    }

    // 3. Email address
    if !trimmed.contains('\n')
        && !trimmed.contains(' ')
        && trimmed.contains('@')
        && trimmed.split('@').count() == 2
    {
        let parts: Vec<&str> = trimmed.split('@').collect();
        if !parts[0].is_empty() && parts[1].contains('.') && !parts[1].ends_with('.') {
            suggestions.push(ContextSuggestion {
                action_id: "ctx.open_url".to_string(),
                title: format!("Email {trimmed}"),
                icon: "mail",
                tag: "Email".to_string(),
                payload: format!("mailto:{trimmed}"),
            });
        }
    }

    // 4. Hex Color (#RRGGBB)
    if let Some((r, g, b)) = parse_hex_color(trimmed) {
        let rgb = format!("rgb({r}, {g}, {b})");
        suggestions.push(ContextSuggestion {
            action_id: "ctx.copy_text".to_string(),
            title: format!("Copy {trimmed} as {rgb}"),
            icon: "palette",
            tag: "Color".to_string(),
            payload: rgb,
        });
    }

    // 5. Valid JSON object or array
    if (trimmed.starts_with('{') && trimmed.ends_with('}'))
        || (trimmed.starts_with('[') && trimmed.ends_with(']'))
    {
        if serde_json::from_str::<serde_json::Value>(trimmed).is_ok() {
            suggestions.push(ContextSuggestion {
                action_id: "ctx.format_json".to_string(),
                title: "Format JSON".to_string(),
                icon: "braces",
                tag: "JSON".to_string(),
                payload: trimmed.to_string(),
            });
            suggestions.push(ContextSuggestion {
                action_id: "ctx.minify_json".to_string(),
                title: "Minify JSON".to_string(),
                icon: "minimize-2",
                tag: "JSON".to_string(),
                payload: trimmed.to_string(),
            });
        }
    }

    // 6. Unix timestamp (10-digit seconds or 13-digit milliseconds)
    if (trimmed.len() == 10 || trimmed.len() == 13) && trimmed.chars().all(|c| c.is_ascii_digit()) {
        if let Ok(raw) = trimmed.parse::<u64>() {
            let secs = if trimmed.len() == 13 { raw / 1000 } else { raw };
            if (946_684_800..=4_102_444_800).contains(&secs) {
                suggestions.push(ContextSuggestion {
                    action_id: "ctx.timestamp".to_string(),
                    title: format!("Convert Timestamp {trimmed}"),
                    icon: "clock",
                    tag: "Timestamp".to_string(),
                    payload: secs.to_string(),
                });
            }
        }
    }

    // 7. Base64 string decoding to clean UTF-8
    if suggestions.is_empty()
        && trimmed.len() >= 12
        && trimmed
            .chars()
            .any(|c| c.is_ascii_digit() || matches!(c, '+' | '/' | '='))
    {
        if let Some(decoded) = decode_base64_utf8(trimmed) {
            let preview: String = decoded.chars().take(32).collect();
            suggestions.push(ContextSuggestion {
                action_id: "ctx.copy_text".to_string(),
                title: format!("Decode Base64 → {preview}"),
                icon: "key-round",
                tag: "Base64".to_string(),
                payload: decoded,
            });
        }
    }

    // 8. Markdown syntax, long structured text, or rendered browser HTML -> Confluence
    let looks_like_md = trimmed.contains("**")
        || trimmed.contains("```")
        || trimmed.contains("$$")
        || trimmed.lines().any(|l| {
            let lt = l.trim_start();
            lt.starts_with("# ")
                || lt.starts_with("## ")
                || lt.starts_with("### ")
                || (lt.starts_with('|') && lt.ends_with('|'))
                || lt.starts_with("> ")
        });
    let has_rich_html = html_opt
        .map(|h| h.contains("<table") || h.contains("<h1") || h.contains("<h2"))
        .unwrap_or(false);

    if looks_like_md || has_rich_html {
        suggestions.push(ContextSuggestion {
            action_id: "ctx.convert_md_text".to_string(),
            title: "Convert to Confluence Rich Text".to_string(),
            icon: "clipboard-check",
            tag: "Confluence".to_string(),
            payload: trimmed.to_string(),
        });
    }

    suggestions
}

#[derive(Debug, Clone, Serialize)]
pub struct CompressionResult {
    pub output_path: String,
    pub before_bytes: u64,
    pub after_bytes: u64,
    pub tool_used: String,
}

fn build_compressed_output_path(input: &Path, ext: &str) -> PathBuf {
    let stem = input
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("output");
    let parent = input.parent().unwrap_or_else(|| Path::new("."));
    parent.join(format!("{stem}-compressed.{ext}"))
}

/// Compress a PDF file to an explicit output path using Ubuntu's Ghostscript (`gs`).
pub fn compress_pdf_to(input_path: &str, output_path: &Path) -> Result<CompressionResult, String> {
    let input = expand_tilde(input_path.trim());
    if !input.is_file() {
        return Err(format!("PDF file not found: {input_path}"));
    }
    let before_bytes = fs::metadata(&input).map(|m| m.len()).unwrap_or(0);

    let status = Command::new("gs")
        .args([
            "-sDEVICE=pdfwrite",
            "-dCompatibilityLevel=1.4",
            "-dPDFSETTINGS=/ebook",
            "-dNOPAUSE",
            "-dQUIET",
            "-dBATCH",
            &format!("-sOutputFile={}", output_path.display()),
        ])
        .arg(&input)
        .status()
        .map_err(|e| {
            format!("Ghostscript (gs) not available: {e}. Install via: sudo apt install ghostscript")
        })?;

    if !status.success() {
        return Err("Ghostscript failed to compress the PDF.".to_string());
    }

    let after_bytes = fs::metadata(output_path).map(|m| m.len()).unwrap_or(0);
    Ok(CompressionResult {
        output_path: output_path.to_string_lossy().into_owned(),
        before_bytes,
        after_bytes,
        tool_used: "ghostscript".to_string(),
    })
}

/// Compress a PDF file using Ubuntu's Ghostscript (`gs`) CLI (`/ebook` preset ~150 dpi).
pub fn compress_pdf_file(input_path: &str) -> Result<CompressionResult, String> {
    let input = expand_tilde(input_path.trim());
    let output = build_compressed_output_path(&input, "pdf");
    compress_pdf_to(input_path, &output)
}

/// Compress a PNG file to an explicit output path using `pngquant`, `optipng`, or Rust Best PNG.
pub fn compress_png_to(input_path: &str, output_path: &Path) -> Result<CompressionResult, String> {
    let input = expand_tilde(input_path.trim());
    if !input.is_file() {
        return Err(format!("PNG file not found: {input_path}"));
    }
    let before_bytes = fs::metadata(&input).map(|m| m.len()).unwrap_or(0);

    // 1. Try pngquant (60-80% smaller, high perceptual quality)
    if let Ok(status) = Command::new("pngquant")
        .args(["--quality=65-85", "--force", "--output"])
        .arg(output_path)
        .arg(&input)
        .status()
    {
        if status.success() && output_path.is_file() {
            let after_bytes = fs::metadata(output_path).map(|m| m.len()).unwrap_or(0);
            return Ok(CompressionResult {
                output_path: output_path.to_string_lossy().into_owned(),
                before_bytes,
                after_bytes,
                tool_used: "pngquant".to_string(),
            });
        }
    }

    // 2. Try optipng (lossless)
    if let Ok(status) = Command::new("optipng")
        .args(["-o2", "-clobber", "-out"])
        .arg(output_path)
        .arg(&input)
        .status()
    {
        if status.success() && output_path.is_file() {
            let after_bytes = fs::metadata(output_path).map(|m| m.len()).unwrap_or(0);
            return Ok(CompressionResult {
                output_path: output_path.to_string_lossy().into_owned(),
                before_bytes,
                after_bytes,
                tool_used: "optipng".to_string(),
            });
        }
    }

    // 3. Built-in Rust lossless Best-compression PNG re-encoder fallback
    let img = image::open(&input)
        .map_err(|e| format!("Failed to read PNG: {e}"))?
        .to_rgba8();
    let (w, h) = img.dimensions();
    let file =
        fs::File::create(output_path).map_err(|e| format!("Failed to create output PNG: {e}"))?;
    let encoder = image::codecs::png::PngEncoder::new_with_quality(
        file,
        image::codecs::png::CompressionType::Best,
        image::codecs::png::FilterType::Adaptive,
    );
    image::ImageEncoder::write_image(encoder, img.as_raw(), w, h, image::ExtendedColorType::Rgba8)
        .map_err(|e| format!("Failed to encode PNG: {e}"))?;

    let after_bytes = fs::metadata(output_path).map(|m| m.len()).unwrap_or(0);
    Ok(CompressionResult {
        output_path: output_path.to_string_lossy().into_owned(),
        before_bytes,
        after_bytes,
        tool_used: "rust-png-best".to_string(),
    })
}

/// Compress a PNG file using `pngquant` (preferred), `optipng`, or built-in Rust Best PNG encoder.
pub fn compress_png_file(input_path: &str) -> Result<CompressionResult, String> {
    let input = expand_tilde(input_path.trim());
    let output = build_compressed_output_path(&input, "png");
    compress_png_to(input_path, &output)
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct LocalFileMatch {
    pub name: String,
    pub path: String,
    pub short_parent: String,
    pub is_dir: bool,
    pub icon: &'static str,
}

const IGNORED_DIRS: &[&str] = &[
    "node_modules",
    "target",
    "build",
    "dist",
    "vendor",
    "__pycache__",
    ".git",
    ".venv",
    "venv",
];

fn pick_file_icon(path: &Path, is_dir: bool) -> &'static str {
    if is_dir {
        return "folder";
    }
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();
    match ext.as_str() {
        "md" | "markdown" | "txt" | "doc" | "docx" => "file-text",
        "png" | "jpg" | "jpeg" | "webp" | "svg" | "gif" => "image",
        "mp4" | "mov" | "mkv" | "webm" | "avi" | "m4v" => "film",
        "pdf" | "zip" | "tar" | "gz" => "file-archive",
        "rs" | "py" | "js" | "ts" | "json" | "toml" | "yaml" | "yml" | "html" | "css" => "file-code",
        _ => "file",
    }
}

/// Fast Spotlight-style local file search across standard user folders (bounded BFS, < 15ms).
pub fn search_local_files(query: &str, max_results: usize) -> Vec<LocalFileMatch> {
    let q = query.trim().to_lowercase();
    if q.len() < 2 {
        return Vec::new();
    }
    let Ok(home) = env::var("HOME") else {
        return Vec::new();
    };
    let home_path = PathBuf::from(&home);
    let terms: Vec<&str> = q.split_whitespace().collect();

    let mut roots: Vec<PathBuf> = [
        "Desktop",
        "Documents",
        "Downloads",
        "Pictures",
        "Projects",
        "Videos",
    ]
    .iter()
    .map(|sub| home_path.join(sub))
    .filter(|p| p.is_dir())
    .collect();

    if roots.is_empty() {
        roots.push(home_path.clone());
    }

    search_files_in_roots(&roots, &home, &terms, max_results)
}

pub fn search_files_in_roots(
    roots: &[PathBuf],
    home_prefix: &str,
    terms: &[&str],
    max_results: usize,
) -> Vec<LocalFileMatch> {
    let mut queue: VecDeque<(PathBuf, usize)> = VecDeque::new();
    for root in roots {
        queue.push_back((root.clone(), 0));
    }

    let mut matches = Vec::new();
    let mut visited = 0usize;
    const MAX_DEPTH: usize = 5;
    const MAX_VISITED: usize = 4500;

    while let Some((dir, depth)) = queue.pop_front() {
        if matches.len() >= max_results || visited >= MAX_VISITED {
            break;
        }
        let Ok(entries) = fs::read_dir(&dir) else {
            continue;
        };

        for entry in entries.flatten() {
            visited += 1;
            if visited >= MAX_VISITED {
                break;
            }
            let path = entry.path();
            let Some(name_str) = path.file_name().and_then(|s| s.to_str()) else {
                continue;
            };
            if name_str.starts_with('.') {
                continue;
            }

            let is_dir = entry.file_type().map(|t| t.is_dir()).unwrap_or(false);
            if is_dir && IGNORED_DIRS.contains(&name_str) {
                continue;
            }

            let name_l = name_str.to_lowercase();
            if terms.iter().all(|t| name_l.contains(t)) {
                let parent_str = path
                    .parent()
                    .map(|p| p.to_string_lossy().into_owned())
                    .unwrap_or_default();
                let short_parent = if !home_prefix.is_empty() && parent_str.starts_with(home_prefix) {
                    format!("~{}", &parent_str[home_prefix.len()..])
                } else {
                    parent_str
                };
                matches.push(LocalFileMatch {
                    name: name_str.to_string(),
                    path: path.to_string_lossy().into_owned(),
                    short_parent,
                    is_dir,
                    icon: pick_file_icon(&path, is_dir),
                });
                if matches.len() >= max_results {
                    break;
                }
            }

            if is_dir && depth < MAX_DEPTH {
                queue.push_back((path, depth + 1));
            }
        }
    }

    matches
}

pub fn format_json_pretty(raw: &str) -> Result<String, String> {
    let v: serde_json::Value =
        serde_json::from_str(raw.trim()).map_err(|e| format!("Invalid JSON: {e}"))?;
    serde_json::to_string_pretty(&v).map_err(|e| e.to_string())
}

pub fn minify_json(raw: &str) -> Result<String, String> {
    let v: serde_json::Value =
        serde_json::from_str(raw.trim()).map_err(|e| format!("Invalid JSON: {e}"))?;
    serde_json::to_string(&v).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn frecency_ranks_more_frequent_items_higher() {
        let tmp = env::temp_dir().join("md2conf_usage_unit_test.json");
        let _ = fs::remove_file(&tmp);

        let mut store = UsageStore::load_or_new(tmp.clone());
        store.record("app:code");
        store.record("app:code");
        store.record("app:chrome");

        assert!(store.score("app:code") > store.score("app:chrome"));
        let top = store.top_with_prefix("app:", 2);
        assert_eq!(top, vec!["code", "chrome"]);

        let _ = fs::remove_file(&tmp);
    }

    #[test]
    fn detects_json_url_timestamp_and_markdown_context() {
        let json_sug = detect_clipboard_suggestions(r#"{"a":1,"b":[2,3]}"#, None);
        assert!(json_sug.iter().any(|s| s.action_id == "ctx.format_json"));

        let url_sug = detect_clipboard_suggestions("https://confluence.example.com/wiki", None);
        assert!(url_sug.iter().any(|s| s.action_id == "ctx.open_url"));

        let ts_sug = detect_clipboard_suggestions("1796025336", None);
        assert!(ts_sug.iter().any(|s| s.action_id == "ctx.timestamp"));

        let md_sug = detect_clipboard_suggestions("# Spec\n| A | B |\n|---|---|\n| 1 | 2 |", None);
        assert!(md_sug.iter().any(|s| s.action_id == "ctx.convert_md_text"));

        let color_sug = detect_clipboard_suggestions("#FFF7E0", None);
        assert!(color_sug.iter().any(|s| s.payload == "rgb(255, 247, 224)"));

        let mail_sug = detect_clipboard_suggestions("dev@example.com", None);
        assert!(mail_sug.iter().any(|s| s.payload == "mailto:dev@example.com"));

        let b64_sug = detect_clipboard_suggestions("SGVsbG8gV29ybGQh", None);
        assert!(b64_sug.iter().any(|s| s.payload == "Hello World!"));
    }

    #[test]
    fn searches_local_files_and_skips_ignored_dirs() {
        let base = env::temp_dir().join("md2conf_spotlight_test");
        let _ = fs::remove_dir_all(&base);
        fs::create_dir_all(base.join("docs")).unwrap();
        fs::create_dir_all(base.join("node_modules")).unwrap();
        fs::write(base.join("docs/roadmap_2026.md"), "# Plan").unwrap();
        fs::write(base.join("node_modules/roadmap_2026.js"), "").unwrap();

        let res = search_files_in_roots(&[base.clone()], "", &["roadmap"], 8);
        assert_eq!(res.len(), 1);
        assert_eq!(res[0].name, "roadmap_2026.md");
        assert_eq!(res[0].icon, "file-text");

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn compresses_real_png_and_pdf_files() {
        let tmp = env::temp_dir().join("md2conf_compress_e2e");
        let _ = fs::remove_dir_all(&tmp);
        fs::create_dir_all(&tmp).unwrap();

        // 1. Create a real 64x64 RGBA PNG and compress it
        let in_png = tmp.join("sample.png");
        let out_png = tmp.join("sample-compressed.png");
        let img = image::RgbaImage::from_fn(64, 64, |x, y| image::Rgba([x as u8, y as u8, 128, 255]));
        img.save(&in_png).unwrap();
        let png_res = compress_png_to(&in_png.to_string_lossy(), &out_png).unwrap();
        assert!(out_png.is_file());
        assert!(png_res.after_bytes > 0);

        // 2. Create a minimal valid PDF and compress it with Ghostscript
        let in_pdf = tmp.join("sample.pdf");
        let out_pdf = tmp.join("sample-compressed.pdf");
        let minimal_pdf = b"%PDF-1.4\n1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>endobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \ntrailer<< /Size 4 /Root 1 0 R >>\nstartxref\n190\n%%EOF\n";
        fs::write(&in_pdf, minimal_pdf).unwrap();
        let pdf_res = compress_pdf_to(&in_pdf.to_string_lossy(), &out_pdf).unwrap();
        assert!(out_pdf.is_file());
        assert!(pdf_res.after_bytes > 0);
        assert_eq!(pdf_res.tool_used, "ghostscript");

        let _ = fs::remove_dir_all(&tmp);
    }
}
